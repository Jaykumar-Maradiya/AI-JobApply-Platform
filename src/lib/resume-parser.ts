import mammoth from "mammoth";
import WordExtractor from "word-extractor";

export interface ParsedExperience {
  company: string;
  title: string;
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent: boolean;
  description?: string;
  highlights: string[];
}

export interface ParsedEducation {
  institution: string;
  degree?: string;
  fieldOfStudy?: string;
  startDate?: string;
  endDate?: string;
  grade?: string;
}

export interface ParsedResumeData {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  totalExperienceYears: number;
  currentCompany: string | null;
  currentTitle: string | null;
  summary: string | null;
  skills: string[];
  experiences: ParsedExperience[];
  educations: ParsedEducation[];
  certifications: string[];
  projects: string[];
}

const KNOWN_SKILLS = [
  "JavaScript", "TypeScript", "Python", "Java", "C#", "C++", "Go", "Rust", "PHP", "Ruby", "Swift", "Kotlin",
  "React", "Next.js", "Vue", "Angular", "Svelte", "Node.js", "Express", "NestJS", "Django", "Flask", "FastAPI",
  "Spring Boot", "ASP.NET", "HTML", "CSS", "Tailwind CSS", "Redux", "GraphQL", "REST API", "SQL", "PostgreSQL",
  "MySQL", "SQLite", "MongoDB", "Redis", "Prisma", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Vercel",
  "Git", "GitHub", "CI/CD", "Linux", "Playwright", "Vitest", "Jest", "Cypress", "Selenium",
  "Machine Learning", "Deep Learning", "NLP", "LLM", "Ollama", "PyTorch", "TensorFlow", "LangChain",
  "Agile", "Scrum", "Figma", "UI/UX", "Data Analysis", "Power BI", "Tableau", "Excel",
];

export async function extractTextFromBuffer(
  buffer: Buffer,
  fileType: "pdf" | "docx" | "doc"
): Promise<string> {
  if (fileType === "pdf") {
    const pdfParseModule = (await import("pdf-parse")) as unknown as {
      default?: (buf: Buffer) => Promise<{ text: string }>;
      PDFParse?: {
        new (opts: { data: Buffer }): { getText(): Promise<{ text: string }> };
        setWorker?: (workerSrc?: string) => string;
      };
    };
    if (typeof pdfParseModule.default === "function") {
      const result = await pdfParseModule.default(buffer);
      return (result.text || "").trim();
    }
    if (typeof pdfParseModule.PDFParse === "function") {
      if (typeof pdfParseModule.PDFParse.setWorker === "function") {
        const path = await import("path");
        const { pathToFileURL } = await import("url");
        const workerPath = path.resolve(
          process.cwd(),
          "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
        );
        pdfParseModule.PDFParse.setWorker(pathToFileURL(workerPath).href);
      }
      const parser = new pdfParseModule.PDFParse({ data: buffer });
      const result = await parser.getText();
      return (result.text || "").trim();
    }
    throw new Error("PDF parser module unavailable");
  }

  if (fileType === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    return (result.value || "").trim();
  }

  if (fileType === "doc") {
    const extractor = new WordExtractor();
    const doc = await extractor.extract(buffer);
    return (doc.getBody() || "").trim();
  }

  throw new Error(`Unsupported file type: ${fileType}`);
}

export function extractStructuredResume(rawText: string): ParsedResumeData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4,5}/);
  const linkedinMatch = rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = rawText.match(/https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);

  // Find portfolio URL that is not LinkedIn or GitHub
  const allUrls = rawText.match(/https?:\/\/[^\s,)]+/gi) || [];
  const portfolioUrl =
    allUrls.find(
      (u) => !/linkedin\.com|github\.com|mailto:|schemas\./i.test(u)
    ) || null;

  // Heuristic for full name: first non-empty line without email/phone/URLs, 2-4 words
  let fullName: string | null = null;
  for (const line of lines.slice(0, 6)) {
    if (
      !line.includes("@") &&
      !line.includes("http") &&
      !/\d{4,}/.test(line) &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 5 &&
      line.length <= 60
    ) {
      fullName = line;
      break;
    }
  }

  // Location heuristic (City, State / Country or India cities)
  const locationMatch = rawText.match(
    /(?:Location|Address)\s*[:\-]\s*([^\n\r]+)/i
  );

  // Skills extraction: match known skills case-insensitively with word boundaries
  const skillsSet = new Set<string>();
  const lowerText = rawText.toLowerCase();
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#])${escaped.toLowerCase()}(?:$|[^a-z0-9+#])`, "i");
    if (regex.test(lowerText)) {
      skillsSet.add(skill);
    }
  }

  // Also parse explicit "Skills:" section lines
  const skillsSectionMatch = rawText.match(
    /(?:TECHNICAL\s+SKILLS|SKILLS|CORE\s+COMPETENCIES)\s*[:\n]+([\s\S]{0,600}?)(?=\n(?:EXPERIENCE|WORK\s+EXPERIENCE|EDUCATION|PROJECTS|CERTIFICATIONS|$))/i
  );
  if (skillsSectionMatch?.[1]) {
    const tokens = skillsSectionMatch[1]
      .split(/[,|•·/\n]+/)
      .map((t) => t.replace(/^[-*:\s]+/, "").trim())
      .filter((t) => t.length >= 2 && t.length <= 40 && !t.includes(":"));
    for (const token of tokens.slice(0, 30)) {
      skillsSet.add(token);
    }
  }

  // Estimate years of experience from explicit mention or date ranges
  let totalExperienceYears = 0;
  const expYearsMatch = rawText.match(/(\d+(?:\.\d+)?)\+?\s+years?\s+of\s+(?:experience|work)/i);
  if (expYearsMatch) {
    totalExperienceYears = parseFloat(expYearsMatch[1]);
  } else {
    const yearMatches = [...rawText.matchAll(/\b(20\d{2}|199\d)\b/g)].map((m) =>
      parseInt(m[1], 10)
    );
    if (yearMatches.length >= 2) {
      const minYear = Math.min(...yearMatches);
      const maxYear = /present|current/i.test(rawText)
        ? new Date().getFullYear()
        : Math.max(...yearMatches);
      const diff = maxYear - minYear;
      if (diff > 0 && diff <= 45) {
        totalExperienceYears = diff;
      }
    }
  }

  // Extract education entries heuristically
  const educations: ParsedEducation[] = [];
  const eduRegex = /(B\.?Tech|M\.?Tech|B\.?E\.?|B\.?Sc|M\.?Sc|B\.?A\.?|M\.?A\.?|MBA|Ph\.?D|Bachelor|Master|Diploma)[^\n]*/gi;
  const eduMatches = rawText.match(eduRegex) || [];
  for (const match of eduMatches.slice(0, 4)) {
    educations.push({
      institution: match.trim(),
      degree: match.split(/in|at|,|-/i)[0]?.trim(),
    });
  }

  // Extract certifications
  const certifications: string[] = [];
  const certSection = rawText.match(
    /(?:CERTIFICATIONS|LICENSES)\s*[:\n]+([\s\S]{0,400}?)(?=\n[A-Z\s]{4,}:|\n\n|$)/i
  );
  if (certSection?.[1]) {
    for (const line of certSection[1].split(/\r?\n/)) {
      const cleaned = line.replace(/^[-•*\s]+/, "").trim();
      if (cleaned.length > 3 && cleaned.length < 120) {
        certifications.push(cleaned);
      }
    }
  }

  // Extract projects
  const projects: string[] = [];
  const projSection = rawText.match(
    /(?:PROJECTS|KEY\s+PROJECTS)\s*[:\n]+([\s\S]{0,600}?)(?=\n(?:EDUCATION|SKILLS|CERTIFICATIONS|EXPERIENCE|$))/i
  );
  if (projSection?.[1]) {
    for (const line of projSection[1].split(/\r?\n/)) {
      const cleaned = line.replace(/^[-•*\s]+/, "").trim();
      if (cleaned.length > 5 && cleaned.length < 160) {
        projects.push(cleaned);
      }
    }
  }

  // Extract experiences heuristically from lines with date ranges
  const experiences: ParsedExperience[] = [];
  const expRegex = /(.{3,80}?)\s*(?:\||-|at|@)\s*(.{2,60}?)\s*\(?((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})[^\n]{0,30}(?:Present|Current|\d{4}))\)?/gi;
  let expMatch: RegExpExecArray | null;
  while ((expMatch = expRegex.exec(rawText)) !== null && experiences.length < 6) {
    const title = expMatch[1].trim();
    const company = expMatch[2].trim();
    const dates = expMatch[3].trim();
    if (title.length > 2 && company.length > 1) {
      experiences.push({
        title,
        company,
        startDate: dates,
        isCurrent: /present|current/i.test(dates),
        highlights: [],
      });
    }
  }

  return {
    fullName,
    email: emailMatch?.[0] || null,
    phone: phoneMatch?.[0]?.trim() || null,
    location: locationMatch?.[1]?.trim() || null,
    linkedinUrl: linkedinMatch?.[0] || null,
    githubUrl: githubMatch?.[0] || null,
    portfolioUrl,
    totalExperienceYears,
    currentCompany: experiences[0]?.company || null,
    currentTitle: experiences[0]?.title || null,
    summary: lines.slice(1, 4).join(" ").slice(0, 350) || null,
    skills: Array.from(skillsSet),
    experiences,
    educations,
    certifications: certifications.slice(0, 8),
    projects: projects.slice(0, 8),
  };
}
