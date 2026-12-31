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
  "React", "React Native", "Next.js", "Vue", "Angular", "Svelte", "Node.js", "Express", "Express.js", "NestJS",
  "Django", "Flask", "FastAPI", "Spring Boot", "ASP.NET", "HTML", "HTML5", "CSS", "CSS3", "Tailwind CSS",
  "Bootstrap", "Sass", "Redux", "Redux-Saga", "React Query", "GraphQL", "REST API", "REST APIs",
  "SQL", "PostgreSQL", "MySQL", "SQLite", "MongoDB", "RealmDB", "Firebase", "Redis", "Prisma", "Strapi CMS",
  "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Vercel", "Electron.js",
  "Git", "GitHub", "CI/CD", "Linux", "Playwright", "Vitest", "Jest", "Cypress", "Selenium",
  "Machine Learning", "Deep Learning", "NLP", "LLM", "Ollama", "OpenAI API", "PyTorch", "TensorFlow",
  "LangChain", "Tesseract OCR", "Prompt Engineering", "Agile", "Scrum", "Figma", "UI/UX",
  "Data Analysis", "Power BI", "Tableau", "Excel", "PayPal", "Google Pay", "Apple Pay",
];

const ROLE_TITLE_REGEX =
  /\b(?:Full[\s-]?Stack|MERN|MEAN|Frontend|Front[\s-]?End|Backend|Back[\s-]?End|Software|Web|Mobile|React|Next\.?js|Node\.?js|Python|Java|DevOps|Cloud|AI|ML|Machine Learning|Data|QA|Test|UI\/UX|Product|Project)\s+(?:Developer|Engineer|Architect|Designer|Scientist|Analyst|Manager|Lead|Intern|Consultant)(?:\s*\([^)]+\))?/i;

const INDIA_LOCATION_REGEX =
  /\b(Ahmedabad|Bengaluru|Bangalore|Mumbai|Pune|Hyderabad|Chennai|Kolkata|New Delhi|Delhi|Noida|Gurgaon|Gurugram|Surat|Vadodara|Rajkot|Jaipur|Indore|Kochi|Chandigarh|Lucknow|Bhopal|Nagpur|Coimbatore|Thiruvananthapuram)(?:\s*,\s*[A-Za-z\s]{2,25})?\b/i;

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

function extractSection(rawText: string, headings: string[], stopHeadings: string[]): string {
  const headingGroup = headings.join("|");
  const stopGroup = stopHeadings.join("|");
  const regex = new RegExp(
    `(?:^|\\n)\\s*(?:${headingGroup})\\s*[:\\n]+([\\s\\S]{0,2500}?)(?=\\n\\s*(?:${stopGroup})\\s*(?::|\\n|$)|$)`,
    "i"
  );
  return rawText.match(regex)?.[1]?.trim() || "";
}

export function extractStructuredResume(rawText: string): ParsedResumeData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(?:\+\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{4,5}/);

  const linkedinMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);

  const linkedinUrl = linkedinMatch
    ? linkedinMatch[0].startsWith("http")
      ? linkedinMatch[0]
      : `https://${linkedinMatch[0]}`
    : null;
  const githubUrl = githubMatch
    ? githubMatch[0].startsWith("http")
      ? githubMatch[0]
      : `https://${githubMatch[0]}`
    : null;

  const allUrls = rawText.match(/https?:\/\/[^\s,)]+/gi) || [];
  const portfolioUrl =
    allUrls.find((u) => !/linkedin\.com|github\.com|mailto:|schemas\./i.test(u)) || null;

  // Full name: first non-contact line in top 5 lines
  let fullName: string | null = null;
  for (const line of lines.slice(0, 5)) {
    if (
      !line.includes("@") &&
      !line.includes("http") &&
      !/\d{4,}/.test(line) &&
      !ROLE_TITLE_REGEX.test(line) &&
      line.split(/\s+/).length >= 2 &&
      line.split(/\s+/).length <= 5 &&
      line.length <= 60
    ) {
      fullName = line;
      break;
    }
  }

  // Location: explicit "Location:" at line start OR Indian city/state in top 8 header lines
  let location: string | null = null;
  const explicitLoc = rawText.match(/(?:^|\n)\s*(?:Location|Address)\s*[:\-]\s*([^\n\r]{2,60})/i);
  if (explicitLoc?.[1]) {
    location = explicitLoc[1].trim();
  } else {
    const headerBlock = lines.slice(0, 8).join(" ");
    const cityMatch = headerBlock.match(INDIA_LOCATION_REGEX);
    if (cityMatch?.[0]) {
      location = cityMatch[0].replace(/\s*\|.*$/, "").trim();
    }
  }

  // Skills extraction
  const skillsSet = new Set<string>();
  const lowerText = rawText.toLowerCase();
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#])${escaped.toLowerCase()}(?:$|[^a-z0-9+#])`, "i");
    if (regex.test(lowerText)) {
      skillsSet.add(skill);
    }
  }

  const skillsSection = extractSection(
    rawText,
    ["TECHNICAL\\s+SKILLS", "SKILLS", "CORE\\s+COMPETENCIES", "TECH\\s+STACK"],
    ["EXPERIENCE", "WORK\\s+EXPERIENCE", "EMPLOYMENT", "EDUCATION", "PROJECTS", "CERTIFICATIONS"]
  );
  if (skillsSection) {
    const tokens = skillsSection
      .split(/[,|•·/\n]+/)
      .map((t) => t.replace(/^[-*:\s]+/, "").trim())
      .filter((t) => t.length >= 2 && t.length <= 40 && !t.includes(":"));
    for (const token of tokens.slice(0, 35)) {
      skillsSet.add(token);
    }
  }

  // Experience years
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

  // Extract Experience ONLY from experience section (never from contact header!)
  const expSection = extractSection(
    rawText,
    ["WORK\\s+EXPERIENCE", "PROFESSIONAL\\s+EXPERIENCE", "EXPERIENCE", "EMPLOYMENT\\s+HISTORY"],
    ["EDUCATION", "PROJECTS", "KEY\\s+PROJECTS", "SKILLS", "TECHNICAL\\s+SKILLS", "CERTIFICATIONS"]
  );

  const experiences: ParsedExperience[] = [];
  if (expSection) {
    const expLines = expSection.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dateRangeRegex =
      /((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{2}\/\d{4}|\b(?:19|20)\d{2}\b)\s*(?:-|–|to)\s*(Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{2}\/\d{4}|\b(?:19|20)\d{2}\b)/i;

    for (let i = 0; i < expLines.length && experiences.length < 6; i++) {
      const line = expLines[i];
      if (line.includes("@") || /\+\d{2}\s*\d{6,}/.test(line)) continue;
      const dMatch = line.match(dateRangeRegex);
      if (dMatch) {
        const beforeDate = line.slice(0, dMatch.index).replace(/[|(,-]+$/, "").trim();
        const parts = beforeDate.split(/\s*(?:\||—|–|-|at|@)\s*/).filter(Boolean);
        let title = parts[0] || "";
        let company = parts[1] || "";

        // If date was on its own line, look at the previous line for Title / Company
        if (!title && i > 0) {
          const prevParts = expLines[i - 1].split(/\s*(?:\||—|–|-|at|@|,)\s*/).filter(Boolean);
          title = prevParts[0] || "";
          company = prevParts[1] || "";
        }

        if (title && !INDIA_LOCATION_REGEX.test(title)) {
          experiences.push({
            title: title.slice(0, 80),
            company: (company || "Employer").slice(0, 80),
            startDate: dMatch[1],
            endDate: dMatch[2],
            isCurrent: /present|current/i.test(dMatch[2]),
            highlights: [],
          });
        }
      }
    }
  }

  // Current Title: prefer explicit role title from header lines or first experience
  let currentTitle: string | null = experiences[0]?.title || null;
  for (const line of lines.slice(0, 6)) {
    const roleMatch = line.match(ROLE_TITLE_REGEX);
    if (roleMatch?.[0]) {
      currentTitle = roleMatch[0].trim();
      break;
    }
  }

  const currentCompany = experiences[0]?.company || null;

  // Summary: extract from SUMMARY / PROFILE section first, else first descriptive non-contact lines
  const summarySection = extractSection(
    rawText,
    ["PROFESSIONAL\\s+SUMMARY", "SUMMARY", "PROFILE", "ABOUT\\s+ME", "CAREER\\s+OBJECTIVE", "OBJECTIVE"],
    ["EXPERIENCE", "WORK\\s+EXPERIENCE", "TECHNICAL\\s+SKILLS", "SKILLS", "EDUCATION", "PROJECTS"]
  );
  const cleanSummary =
    summarySection ||
    lines
      .filter(
        (l) =>
          l !== fullName &&
          !l.includes("@") &&
          !/\+\d{2}\s*\d{6,}/.test(l) &&
          l.length > 35
      )
      .slice(0, 2)
      .join(" ");

  // Education
  const educations: ParsedEducation[] = [];
  const eduRegex = /(B\.?Tech|M\.?Tech|B\.?E\.?|B\.?C\.?A\.?|M\.?C\.?A\.?|B\.?Sc|M\.?Sc|B\.?A\.?|M\.?A\.?|MBA|Ph\.?D|Bachelor|Master|Diploma)[^\n]*/gi;
  const eduMatches = rawText.match(eduRegex) || [];
  for (const match of eduMatches.slice(0, 4)) {
    educations.push({
      institution: match.trim(),
      degree: match.split(/in|at|,|-/i)[0]?.trim(),
    });
  }

  // Certifications
  const certSection = extractSection(
    rawText,
    ["CERTIFICATIONS", "LICENSES"],
    ["EDUCATION", "SKILLS", "EXPERIENCE", "PROJECTS"]
  );
  const certifications = certSection
    ? certSection
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-•*\s]+/, "").trim())
        .filter((l) => l.length > 3 && l.length < 120)
        .slice(0, 8)
    : [];

  // Projects
  const projSection = extractSection(
    rawText,
    ["PROJECTS", "KEY\\s+PROJECTS", "PERSONAL\\s+PROJECTS"],
    ["EDUCATION", "SKILLS", "CERTIFICATIONS", "EXPERIENCE"]
  );
  const projects = projSection
    ? projSection
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-•*\s]+/, "").trim())
        .filter((l) => l.length > 5 && l.length < 160)
        .slice(0, 8)
    : [];

  return {
    fullName,
    email: emailMatch?.[0] || null,
    phone: phoneMatch?.[0]?.trim() || null,
    location,
    linkedinUrl,
    githubUrl,
    portfolioUrl,
    totalExperienceYears,
    currentCompany,
    currentTitle,
    summary: cleanSummary ? cleanSummary.slice(0, 450) : null,
    skills: Array.from(skillsSet),
    experiences,
    educations,
    certifications,
    projects,
  };
}
