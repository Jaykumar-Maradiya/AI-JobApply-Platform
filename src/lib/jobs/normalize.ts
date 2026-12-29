import crypto from "crypto";
import { NormalizedJob } from "@/lib/jobs/types";

const JOB_SKILL_KEYWORDS = [
  "JavaScript", "TypeScript", "Python", "Java", "C#", "C++", "Go", "Rust", "PHP", "Ruby", "Swift", "Kotlin",
  "React", "Next.js", "Vue", "Angular", "Svelte", "Node.js", "Express", "NestJS", "Django", "Flask", "FastAPI",
  "Spring Boot", "HTML", "CSS", "Tailwind CSS", "Redux", "GraphQL", "REST", "SQL", "PostgreSQL", "MySQL",
  "SQLite", "MongoDB", "Redis", "Prisma", "Docker", "Kubernetes", "AWS", "Azure", "GCP", "Git", "CI/CD",
  "Linux", "Playwright", "Vitest", "Jest", "Machine Learning", "NLP", "LLM", "PyTorch", "TensorFlow",
  "Figma", "UI/UX", "Data Analysis", "Agile", "Scrum",
];

export function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}

export function extractJobSkills(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const skill of JOB_SKILL_KEYWORDS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9+#])${escaped.toLowerCase()}(?:$|[^a-z0-9+#])`, "i");
    if (regex.test(lower)) {
      found.add(skill);
    }
  }
  return Array.from(found);
}

export function extractExperienceRange(text: string): { min: number | null; max: number | null } {
  const rangeMatch = text.match(/(\d+)\s*[-–to]+\s*(\d+)\s*\+?\s*years?/i);
  if (rangeMatch) {
    return { min: parseInt(rangeMatch[1], 10), max: parseInt(rangeMatch[2], 10) };
  }
  const minMatch = text.match(/(\d+)\+?\s*years?\s+of\s+(?:experience|relevant)/i);
  if (minMatch) {
    return { min: parseInt(minMatch[1], 10), max: null };
  }
  return { min: null, max: null };
}

export function detectWorkMode(location: string, description: string): "remote" | "hybrid" | "onsite" {
  const combined = `${location} ${description}`.toLowerCase();
  if (/\bremote\b|\banywhere\b|\bwork from home\b/i.test(combined)) return "remote";
  if (/\bhybrid\b/i.test(combined)) return "hybrid";
  return "onsite";
}

export function detectEmploymentType(
  rawType: string | undefined,
  title: string
): "full-time" | "part-time" | "contract" | "internship" {
  const combined = `${rawType || ""} ${title}`.toLowerCase();
  if (/intern/i.test(combined)) return "internship";
  if (/contract|freelance|temporary/i.test(combined)) return "contract";
  if (/part[\s-]?time/i.test(combined)) return "part-time";
  return "full-time";
}

export function computeJobDedupeHash(title: string, company: string, applyUrl: string): string {
  const normalizedTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizedCompany = company.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normalizedUrl = applyUrl.split("?")[0].toLowerCase().trim();
  return crypto
    .createHash("sha256")
    .update(`${normalizedTitle}|${normalizedCompany}|${normalizedUrl}`)
    .digest("hex");
}

export function validateNormalizedJob(job: NormalizedJob): boolean {
  if (!job.title || job.title.length < 2) return false;
  if (!job.company || job.company.length < 1) return false;
  if (!job.applyUrl || !/^https?:\/\//i.test(job.applyUrl)) return false;
  if (!job.description || job.description.length < 20) return false;
  return true;
}
