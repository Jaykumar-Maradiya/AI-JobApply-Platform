import { safeJsonParse } from "@/lib/utils";
import { ollamaEmbed } from "@/lib/ollama";

export interface MatchingWeights {
  skills: number;
  experience: number;
  responsibilities: number;
  education: number;
  location: number;
  salary: number;
  employmentType: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  skills: 30,
  experience: 25,
  responsibilities: 15,
  education: 10,
  location: 10,
  salary: 5,
  employmentType: 5,
};

const ROLE_SYNONYMS: Record<string, string[]> = {
  "full stack": ["mern", "mean", "react", "node.js", "software engineer", "web developer", "javascript developer"],
  "frontend": ["react", "next.js", "ui developer", "javascript developer", "web developer", "vue", "angular"],
  "backend": ["node.js", "python", "java", "api", "server", "software engineer", "microservices"],
  "software engineer": ["developer", "programmer", "full stack", "backend", "frontend", "sde"],
  "data": ["analytics", "machine learning", "python", "sql", "bi", "data scientist"],
  "devops": ["cloud", "sre", "docker", "kubernetes", "ci/cd", "aws"],
};

export interface CandidateMatchInput {
  skills: string[];
  experienceYears: number;
  currentTitle?: string | null;
  resumeText?: string | null;
  educationDegrees: string[];
  preferredTitles: string[];
  preferredLocations: string[];
  preferredWorkModes: string[];
  preferredEmploymentTypes: string[];
  expectedSalaryMin?: number | null;
  excludedCompanies: string[];
}

export interface JobMatchInput {
  id: string;
  title: string;
  company: string;
  location: string | null;
  workMode: string;
  employmentType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  description: string;
  skillsJson: string;
  experienceMin: number | null;
  experienceMax: number | null;
  educationReq: string | null;
}

export interface JobMatchResult {
  totalScore: number;
  category: "Excellent" | "Strong" | "Potential" | "Low match";
  skillsScore: number;
  experienceScore: number;
  responsibilitiesScore: number;
  educationScore: number;
  locationScore: number;
  salaryScore: number;
  employmentTypeScore: number;
  eligibilityPassed: boolean;
  eligibilityReasons: string[];
  matchingSkills: string[];
  missingSkills: string[];
  aiReasoning: string;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export function categorizeMatchScore(
  score: number
): "Excellent" | "Strong" | "Potential" | "Low match" {
  if (score >= 90) return "Excellent";
  if (score >= 75) return "Strong";
  if (score >= 60) return "Potential";
  return "Low match";
}

export function expandTitleKeywords(titles: string[], skills: string[]): string[] {
  const expanded = new Set<string>();
  for (const t of titles) {
    const lower = t.toLowerCase().trim();
    if (!lower) continue;
    expanded.add(lower);
    // Add individual meaningful role words (excluding generic seniority/title suffixes)
    for (const word of lower.split(/[\s,/|-]+/)) {
      if (
        word.length >= 3 &&
        ![
          "and", "the", "for", "with", "senior", "junior", "lead", "intern",
          "developer", "engineer", "manager", "analyst", "specialist", "associate",
        ].includes(word)
      ) {
        expanded.add(word);
      }
    }
    for (const [key, syns] of Object.entries(ROLE_SYNONYMS)) {
      if (lower.includes(key)) {
        syns.forEach((s) => expanded.add(s));
      }
    }
  }
  if (skills.some((s) => /react/i.test(s)) && skills.some((s) => /node/i.test(s))) {
    ["full stack", "mern", "react", "javascript"].forEach(
      (s) => expanded.add(s)
    );
  }
  return Array.from(expanded);
}

export function isJobMatchingResumeRole(
  jobTitle: string,
  candidateTitles: string[],
  candidateSkills: string[]
): boolean {
  const expanded = expandTitleKeywords(candidateTitles, candidateSkills);
  if (expanded.length === 0) return true;
  const titleLower = jobTitle.toLowerCase();
  return expanded.some((kw) => titleLower.includes(kw));
}

export async function scoreJobMatch(
  candidate: CandidateMatchInput,
  job: JobMatchInput,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
  useEmbeddings = false
): Promise<JobMatchResult> {
  const jobSkills = safeJsonParse<string[]>(job.skillsJson, []);
  const candSkillsLower = new Set(candidate.skills.map((s) => s.toLowerCase()));
  const descLower = job.description.toLowerCase();
  const titleLower = job.title.toLowerCase();

  // 1. Skills score (0-100)
  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];
  if (jobSkills.length > 0) {
    for (const js of jobSkills) {
      if (candSkillsLower.has(js.toLowerCase())) {
        matchingSkills.push(js);
      } else {
        missingSkills.push(js);
      }
    }
  } else {
    for (const cs of candidate.skills) {
      if (descLower.includes(cs.toLowerCase())) {
        matchingSkills.push(cs);
      }
    }
  }
  const skillsRatio =
    jobSkills.length > 0
      ? matchingSkills.length / jobSkills.length
      : Math.min(1, matchingSkills.length / 4);
  const skillsScore = Math.round(skillsRatio * 100);

  // 2. Experience score (0-100)
  let experienceScore = 80;
  if (job.experienceMin !== null) {
    if (candidate.experienceYears >= job.experienceMin) {
      experienceScore = 100;
    } else {
      const gap = job.experienceMin - candidate.experienceYears;
      experienceScore = Math.max(15, Math.round(100 - gap * 22));
    }
  }

  // 3. Responsibilities / Title & semantic alignment (0-100)
  const expandedTitles = expandTitleKeywords(
    [...candidate.preferredTitles, ...(candidate.currentTitle ? [candidate.currentTitle] : [])],
    candidate.skills
  );
  let responsibilitiesScore = 50;
  const titleHits = expandedTitles.filter((t) => titleLower.includes(t) || descLower.includes(t));
  if (titleHits.length > 0) {
    responsibilitiesScore = Math.min(100, 65 + titleHits.length * 12);
  }
  if (useEmbeddings && candidate.resumeText) {
    const [embA, embB] = await Promise.all([
      ollamaEmbed(candidate.resumeText.slice(0, 1500)),
      ollamaEmbed(`${job.title}\n${job.description.slice(0, 1500)}`),
    ]);
    if (embA && embB) {
      const sim = Math.max(0, Math.min(1, cosineSimilarity(embA, embB)));
      responsibilitiesScore = Math.round(responsibilitiesScore * 0.4 + sim * 100 * 0.6);
    }
  }

  // 4. Education score (0-100)
  let educationScore = 85;
  if (job.educationReq) {
    const reqLower = job.educationReq.toLowerCase();
    const hasMatch = candidate.educationDegrees.some((d) =>
      reqLower.includes(d.toLowerCase()) || d.toLowerCase().includes(reqLower)
    );
    educationScore = hasMatch ? 100 : 55;
  }

  // 5. Location & Work mode score (0-100)
  const INDIA_CITIES = [
    "india", "bengaluru", "bangalore", "mumbai", "hyderabad", "pune",
    "delhi", "ncr", "gurgaon", "gurugram", "noida", "chennai", "kolkata",
    "ahmedabad", "jaipur", "kochi", "chandigarh", "indore",
  ];
  let locationScore = 60;
  const workModeOk =
    candidate.preferredWorkModes.length === 0 ||
    candidate.preferredWorkModes.includes(job.workMode);
  const locLower = (job.location || "").toLowerCase();
  const prefersIndia = candidate.preferredLocations.some((l) =>
    INDIA_CITIES.some((c) => l.toLowerCase().includes(c))
  );
  const jobIsIndia = INDIA_CITIES.some((c) => locLower.includes(c));
  const locOk =
    (job.workMode === "remote" && (locLower.includes("worldwide") || locLower.includes("anywhere") || jobIsIndia || !prefersIndia)) ||
    candidate.preferredLocations.length === 0 ||
    (prefersIndia && jobIsIndia) ||
    candidate.preferredLocations.some((l) => locLower.includes(l.toLowerCase()));
  if (workModeOk && locOk) locationScore = 100;
  else if (workModeOk || locOk) locationScore = 70;
  else locationScore = 30;

  // 6. Salary score (0-100)
  let salaryScore = 80;
  if (candidate.expectedSalaryMin && job.salaryMax) {
    salaryScore = job.salaryMax >= candidate.expectedSalaryMin ? 100 : 40;
  }

  // 7. Employment type score (0-100)
  const employmentTypeScore =
    candidate.preferredEmploymentTypes.length === 0 ||
    candidate.preferredEmploymentTypes.includes(job.employmentType)
      ? 100
      : 45;

  const weightSum =
    weights.skills +
    weights.experience +
    weights.responsibilities +
    weights.education +
    weights.location +
    weights.salary +
    weights.employmentType;

  const weighted =
    (skillsScore * weights.skills +
      experienceScore * weights.experience +
      responsibilitiesScore * weights.responsibilities +
      educationScore * weights.education +
      locationScore * weights.location +
      salaryScore * weights.salary +
      employmentTypeScore * weights.employmentType) /
    (weightSum || 100);

  const totalScore = Math.max(0, Math.min(100, Math.round(weighted)));

  // Separate mandatory eligibility checks
  const eligibilityReasons: string[] = [];
  let eligibilityPassed = true;

  if (
    candidate.excludedCompanies.some(
      (c) => c.toLowerCase() === job.company.toLowerCase()
    )
  ) {
    eligibilityPassed = false;
    eligibilityReasons.push(`Company "${job.company}" is in your excluded companies list.`);
  }
  if (job.experienceMin !== null && candidate.experienceYears + 3 < job.experienceMin) {
    eligibilityPassed = false;
    eligibilityReasons.push(
      `Requires ${job.experienceMin}+ years experience (candidate has ${candidate.experienceYears} years).`
    );
  }

  const aiReasoning = `Matched ${matchingSkills.length} skill(s) (${skillsScore}% skill alignment), experience compatibility ${experienceScore}%, work mode "${job.workMode}" (${locationScore}%).`;

  return {
    totalScore,
    category: categorizeMatchScore(totalScore),
    skillsScore,
    experienceScore,
    responsibilitiesScore,
    educationScore,
    locationScore,
    salaryScore,
    employmentTypeScore,
    eligibilityPassed,
    eligibilityReasons,
    matchingSkills,
    missingSkills,
    aiReasoning,
  };
}
