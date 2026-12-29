export type SourceStatus =
  | "connected"
  | "available"
  | "requires_configuration"
  | "unsupported"
  | "temporarily_unavailable";

export type ApplyMethod =
  | "greenhouse_api"
  | "lever_api"
  | "external_link"
  | "manual_only";

export interface JobSearchQuery {
  keywords: string[];
  locations: string[];
  limit?: number;
}

export interface NormalizedJob {
  externalId: string;
  dedupeHash: string;
  title: string;
  company: string;
  location: string;
  workMode: "remote" | "hybrid" | "onsite";
  employmentType: "full-time" | "part-time" | "contract" | "internship";
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryText: string | null;
  description: string;
  requirements: string[];
  skills: string[];
  experienceMin: number | null;
  experienceMax: number | null;
  educationReq: string | null;
  postedAt: Date | null;
  applyUrl: string;
  applyMethod: ApplyMethod;
  rawJson: string;
}

export interface PreparedApplication {
  jobId: string;
  applyUrl: string;
  applyMethod: ApplyMethod;
  candidateName: string;
  candidateEmail: string;
  coverLetter: string;
  tailoredResume: string;
  answers: Array<{ question: string; answer: string }>;
}

export interface SubmissionResult {
  submitted: boolean;
  requiresApproval: boolean;
  externalRef?: string;
  message: string;
}

export interface JobSourceAdapter {
  key: string;
  name: string;
  category: "public_api" | "ats_board" | "manual_only" | "india_public";
  baseUrl: string;
  supportsAutoApply: boolean;
  requiresConfig: boolean;
  defaultStatus: SourceStatus;
  policyNotes: string;
  searchJobs(query: JobSearchQuery, config?: Record<string, unknown>): Promise<unknown[]>;
  getJobDetails(externalId: string, config?: Record<string, unknown>): Promise<unknown | null>;
  normalizeJob(raw: unknown): NormalizedJob | null;
  validateJob(job: NormalizedJob): boolean;
  checkDuplicate(job: NormalizedJob, existingHashes: Set<string>): boolean;
  prepareApplication(
    job: NormalizedJob & { id: string },
    candidate: Omit<PreparedApplication, "jobId" | "applyUrl" | "applyMethod">
  ): PreparedApplication;
  submitApplication(prepared: PreparedApplication): Promise<SubmissionResult>;
}
