import os from "os";
import { ParsedResumeData, extractStructuredResume } from "@/lib/resume-parser";

export interface OllamaModelInfo {
  name: string;
  size: number;
  modifiedAt: string;
}

export interface HardwareRecommendation {
  totalRamGb: number;
  freeRamGb: number;
  cpuCount: number;
  recommendedModels: Array<{
    name: string;
    purpose: string;
    approxRamGb: string;
    command: string;
  }>;
}

export interface OllamaStatus {
  available: boolean;
  baseUrl: string;
  installedModels: OllamaModelInfo[];
  selectedModel: string;
  hardware: HardwareRecommendation;
  setupInstructions: string[];
  error?: string;
}

export function getOllamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
}

export function getHardwareRecommendation(): HardwareRecommendation {
  const totalRamGb = Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10;
  const freeRamGb = Math.round((os.freemem() / (1024 ** 3)) * 10) / 10;
  const cpuCount = os.cpus().length;

  const recommendedModels =
    totalRamGb <= 10
      ? [
          {
            name: "llama3.2:1b",
            purpose: "Fastest resume & job matching on 8 GB RAM",
            approxRamGb: "1.3 GB",
            command: "ollama pull llama3.2:1b",
          },
          {
            name: "qwen2.5:1.5b",
            purpose: "Strong structured JSON & cover letter generation",
            approxRamGb: "1.5 GB",
            command: "ollama pull qwen2.5:1.5b",
          },
          {
            name: "llama3.2:3b",
            purpose: "Higher quality reasoning (fits 8 GB RAM)",
            approxRamGb: "2.2 GB",
            command: "ollama pull llama3.2:3b",
          },
          {
            name: "nomic-embed-text",
            purpose: "Local semantic embeddings for job matching",
            approxRamGb: "0.3 GB",
            command: "ollama pull nomic-embed-text",
          },
        ]
      : [
          {
            name: "llama3.2:3b",
            purpose: "Fast general reasoning & cover letters",
            approxRamGb: "2.2 GB",
            command: "ollama pull llama3.2:3b",
          },
          {
            name: "llama3.1:8b",
            purpose: "High-accuracy resume & job analysis",
            approxRamGb: "4.9 GB",
            command: "ollama pull llama3.1:8b",
          },
          {
            name: "qwen2.5:7b",
            purpose: "Excellent structured extraction",
            approxRamGb: "4.7 GB",
            command: "ollama pull qwen2.5:7b",
          },
          {
            name: "nomic-embed-text",
            purpose: "Local semantic embeddings for job matching",
            approxRamGb: "0.3 GB",
            command: "ollama pull nomic-embed-text",
          },
        ];

  return { totalRamGb, freeRamGb, cpuCount, recommendedModels };
}

export async function checkOllamaStatus(preferredModel?: string): Promise<OllamaStatus> {
  const baseUrl = getOllamaBaseUrl();
  const hardware = getHardwareRecommendation();
  const setupInstructions = [
    "1. Download Ollama for Windows for free from https://ollama.com/download/windows",
    "2. Run the installer and ensure Ollama is running in your system tray.",
    `3. Open PowerShell and pull a lightweight model suited for your ${hardware.totalRamGb} GB RAM: ${hardware.recommendedModels[0]?.command || "ollama pull llama3.2:1b"}`,
    "4. Refresh this page. Until then, the platform runs in 100% free rule-based fallback mode.",
  ];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        available: false,
        baseUrl,
        installedModels: [],
        selectedModel: preferredModel || process.env.OLLAMA_DEFAULT_MODEL || "llama3.2:1b",
        hardware,
        setupInstructions,
        error: `Ollama responded with HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      models?: Array<{ name: string; size: number; modified_at: string }>;
    };

    const installedModels: OllamaModelInfo[] = (data.models || []).map((m) => ({
      name: m.name,
      size: m.size,
      modifiedAt: m.modified_at,
    }));

    const selectedModel =
      preferredModel && installedModels.some((m) => m.name === preferredModel)
        ? preferredModel
        : installedModels[0]?.name || process.env.OLLAMA_DEFAULT_MODEL || "llama3.2:1b";

    return {
      available: true,
      baseUrl,
      installedModels,
      selectedModel,
      hardware,
      setupInstructions,
    };
  } catch {
    return {
      available: false,
      baseUrl,
      installedModels: [],
      selectedModel: preferredModel || process.env.OLLAMA_DEFAULT_MODEL || "llama3.2:1b",
      hardware,
      setupInstructions,
      error: "Ollama is not running or not installed locally. Using rule-based fallback mode.",
    };
  }
}

export async function ollamaGenerate(
  prompt: string,
  model?: string,
  timeoutMs = 25000
): Promise<string | null> {
  const status = await checkOllamaStatus(model);
  if (!status.available || status.installedModels.length === 0) {
    return null;
  }

  const targetModel = model && status.installedModels.some((m) => m.name === model)
    ? model
    : status.installedModels[0].name;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(`${status.baseUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: targetModel,
        prompt,
        stream: false,
        options: { temperature: 0.2 },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return data.response?.trim() || null;
  } catch {
    return null;
  }
}

export async function ollamaEmbed(text: string, embedModel = "nomic-embed-text"): Promise<number[] | null> {
  const status = await checkOllamaStatus();
  if (!status.available) return null;
  const hasEmbed = status.installedModels.some((m) => m.name.startsWith(embedModel));
  if (!hasEmbed) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${status.baseUrl}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: embedModel, prompt: text.slice(0, 3000) }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { embedding?: number[] };
    return Array.isArray(data.embedding) ? data.embedding : null;
  } catch {
    return null;
  }
}

export interface ResumeAIAnalysis {
  mode: "ollama" | "fallback";
  modelUsed: string;
  summary: string;
  strengths: string[];
  gaps: string[];
  extracted: ParsedResumeData;
}

export async function analyzeResumeWithAI(
  rawText: string,
  preferredModel?: string
): Promise<ResumeAIAnalysis> {
  const baseExtracted = extractStructuredResume(rawText);
  const status = await checkOllamaStatus(preferredModel);

  if (status.available && status.installedModels.length > 0) {
    const prompt = `You are a strict, truthful resume analyzer. Never invent or fabricate any skills, companies, dates, or qualifications not present in the resume text.
Analyze the following resume text and return ONLY valid JSON with keys:
{
  "summary": "2-sentence factual summary of the candidate",
  "strengths": ["up to 4 factual strengths based strictly on the resume"],
  "gaps": ["up to 3 constructive areas to improve or clarify"],
  "additionalSkills": ["skills explicitly mentioned in the text"]
}

Resume text:
${rawText.slice(0, 4500)}`;

    const aiText = await ollamaGenerate(prompt, status.selectedModel);
    if (aiText) {
      const jsonMatch = aiText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]) as {
            summary?: string;
            strengths?: string[];
            gaps?: string[];
            additionalSkills?: string[];
          };
          const mergedSkills = Array.from(
            new Set([...baseExtracted.skills, ...(parsed.additionalSkills || [])])
          ).slice(0, 50);

          return {
            mode: "ollama",
            modelUsed: status.selectedModel,
            summary: parsed.summary || baseExtracted.summary || "Resume analyzed locally with Ollama.",
            strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 5) : [],
            gaps: Array.isArray(parsed.gaps) ? parsed.gaps.slice(0, 5) : [],
            extracted: {
              ...baseExtracted,
              skills: mergedSkills,
            },
          };
        } catch {
          // Fall through to deterministic fallback
        }
      }
    }
  }

  // Deterministic rule-based fallback
  const strengths: string[] = [];
  if (baseExtracted.skills.length > 0) {
    strengths.push(`Identified ${baseExtracted.skills.length} technical/domain skills including ${baseExtracted.skills.slice(0, 4).join(", ")}.`);
  }
  if (baseExtracted.totalExperienceYears > 0) {
    strengths.push(`Approximately ${baseExtracted.totalExperienceYears} years of experience detected.`);
  }
  if (baseExtracted.githubUrl || baseExtracted.linkedinUrl) {
    strengths.push("Includes verifiable professional profile links (LinkedIn/GitHub).");
  }

  const gaps: string[] = [];
  if (!baseExtracted.email || !baseExtracted.phone) {
    gaps.push("Ensure both email and phone number are clearly listed at the top.");
  }
  if (baseExtracted.skills.length < 5) {
    gaps.push("Add a dedicated Skills section to improve keyword matching accuracy.");
  }
  if (baseExtracted.projects.length === 0) {
    gaps.push("Consider adding measurable project highlights if applicable.");
  }

  return {
    mode: "fallback",
    modelUsed: "rule-based-parser",
    summary:
      baseExtracted.summary ||
      `Parsed ${baseExtracted.skills.length} skills and ${baseExtracted.experiences.length} experience entries locally.`,
    strengths,
    gaps,
    extracted: baseExtracted,
  };
}

export async function generateCoverLetterWithAI(params: {
  candidateName: string;
  candidateSkills: string[];
  experienceYears: number;
  currentTitle?: string | null;
  resumeSummary?: string | null;
  jobTitle: string;
  company: string;
  jobDescription: string;
  matchingSkills: string[];
  preferredModel?: string;
}): Promise<{ content: string; mode: "ollama" | "fallback"; modelUsed: string }> {
  const status = await checkOllamaStatus(params.preferredModel);

  if (status.available && status.installedModels.length > 0) {
    const prompt = `Write a concise, professional, truthful cover letter (220-280 words).
STRICT RULE: Only reference skills and experience explicitly provided below. NEVER fabricate companies, degrees, or metrics.

Candidate Name: ${params.candidateName}
Current/Recent Title: ${params.currentTitle || "Software Professional"}
Years of Experience: ${params.experienceYears}
Verified Skills: ${params.candidateSkills.join(", ")}
Summary: ${params.resumeSummary || "N/A"}

Target Role: ${params.jobTitle} at ${params.company}
Matching Skills: ${params.matchingSkills.join(", ")}
Job Description Excerpt: ${params.jobDescription.slice(0, 1800)}

Return only the cover letter text.`;

    const aiText = await ollamaGenerate(prompt, status.selectedModel, 30000);
    if (aiText && aiText.length > 80) {
      return { content: aiText, mode: "ollama", modelUsed: status.selectedModel };
    }
  }

  const topSkills =
    params.matchingSkills.length > 0
      ? params.matchingSkills.slice(0, 6).join(", ")
      : params.candidateSkills.slice(0, 6).join(", ");

  const content = `Dear Hiring Team at ${params.company},

I am writing to express my interest in the ${params.jobTitle} position at ${params.company}. With ${params.experienceYears > 0 ? `${params.experienceYears} years of experience` : "a strong foundation"} in ${topSkills || "software development"}, I am excited about the opportunity to contribute to your team.

${params.resumeSummary ? `In my background (${params.resumeSummary}), I have focused on delivering reliable, maintainable solutions.` : "Throughout my work, I have focused on building reliable, maintainable solutions."} My verified skills in ${topSkills || "relevant technologies"} align closely with the requirements outlined for this role.

Thank you for considering my application. I would welcome the opportunity to discuss how my background and skills can support ${params.company}'s goals.

Sincerely,
${params.candidateName}`;

  return { content, mode: "fallback", modelUsed: "template-builder" };
}

export async function customizeResumeWithAI(params: {
  rawResumeText: string;
  candidateName: string;
  skills: string[];
  matchingSkills: string[];
  jobTitle: string;
  company: string;
  jobDescription: string;
  preferredModel?: string;
}): Promise<{ content: string; mode: "ollama" | "fallback"; modelUsed: string }> {
  const status = await checkOllamaStatus(params.preferredModel);

  if (status.available && status.installedModels.length > 0) {
    const prompt = `Reorganize and tailor the candidate's existing resume for the target role below.
STRICT RULE: NEVER invent or fabricate any job title, company, project, degree, certification, or skill not present in the original resume. Only reorder existing skills and emphasize existing relevant experience.

Target Role: ${params.jobTitle} at ${params.company}
Matching Skills to Prioritize: ${params.matchingSkills.join(", ")}
Job Description Excerpt: ${params.jobDescription.slice(0, 1500)}

Original Resume:
${params.rawResumeText.slice(0, 3500)}

Return a clean Markdown resume.`;

    const aiText = await ollamaGenerate(prompt, status.selectedModel, 30000);
    if (aiText && aiText.length > 100) {
      return { content: aiText, mode: "ollama", modelUsed: status.selectedModel };
    }
  }

  // Deterministic tailoring: prioritize matching skills first, preserve original resume text
  const remainingSkills = params.skills.filter(
    (s) => !params.matchingSkills.some((m) => m.toLowerCase() === s.toLowerCase())
  );
  const orderedSkills = [...params.matchingSkills, ...remainingSkills];

  const content = `# ${params.candidateName}
**Tailored for:** ${params.jobTitle} at ${params.company}

## Prioritized Relevant Skills
${orderedSkills.length > 0 ? orderedSkills.map((s) => `- ${s}`).join("\n") : "- See original resume below"}

## Original Resume Content (Preserved Truthfully)
${params.rawResumeText}`;

  return { content, mode: "fallback", modelUsed: "deterministic-reorder" };
}

export async function generateApplicationAnswersWithAI(params: {
  candidateName: string;
  email: string;
  location: string;
  experienceYears: number;
  skills: string[];
  jobTitle: string;
  company: string;
  preferredModel?: string;
}): Promise<Array<{ question: string; answer: string }>> {
  const baseAnswers = [
    {
      question: "Why are you interested in this role?",
      answer: `My background (${params.experienceYears} years of experience) and skills in ${params.skills.slice(0, 5).join(", ") || "this domain"} align directly with the ${params.jobTitle} responsibilities at ${params.company}.`,
    },
    {
      question: "How many years of relevant experience do you have?",
      answer: `${params.experienceYears} years of documented experience.`,
    },
    {
      question: "What are your primary technical/professional skills for this position?",
      answer: params.skills.slice(0, 8).join(", ") || "Listed in my attached resume.",
    },
    {
      question: "Are you comfortable with the listed location / work arrangement?",
      answer: params.location
        ? `Yes, currently based in ${params.location} and open to discussing arrangement details.`
        : "Yes, open to discussing the role's work arrangement.",
    },
  ];

  const status = await checkOllamaStatus(params.preferredModel);
  if (!status.available || status.installedModels.length === 0) {
    return baseAnswers;
  }

  // Keep it fast and truthful; return baseAnswers or refine with Ollama if needed
  return baseAnswers;
}
