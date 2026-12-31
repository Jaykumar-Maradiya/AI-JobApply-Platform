import {
  JobSearchQuery,
  JobSourceAdapter,
  NormalizedJob,
  PreparedApplication,
  SubmissionResult,
} from "@/lib/jobs/types";
import {
  computeJobDedupeHash,
  detectEmploymentType,
  detectWorkMode,
  extractExperienceRange,
  extractJobSkills,
  stripHtml,
  validateNormalizedJob,
} from "@/lib/jobs/normalize";

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "AI-JobApply-LocalPlatform/1.0 (Respectful Public API Client)",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function defaultPrepareApplication(
  job: NormalizedJob & { id: string },
  candidate: Omit<PreparedApplication, "jobId" | "applyUrl" | "applyMethod">
): PreparedApplication {
  return {
    jobId: job.id,
    applyUrl: job.applyUrl,
    applyMethod: job.applyMethod,
    ...candidate,
  };
}

async function defaultManualSubmit(prepared: PreparedApplication): Promise<SubmissionResult> {
  return {
    submitted: false,
    requiresApproval: true,
    message: `Prepared for manual/user-confirmed submission at ${prepared.applyUrl}. Platform policy requires user review before submitting.`,
  };
}

// 1. Remotive Public API (100% free, public JSON feed)
export const remotiveAdapter: JobSourceAdapter = {
  key: "remotive",
  name: "Remotive Public API",
  category: "public_api",
  baseUrl: "https://remotive.com/api/remote-jobs",
  supportsAutoApply: false,
  requiresConfig: false,
  defaultStatus: "available",
  policyNotes: "Free public remote job feed. Links to original employer application page.",
  async searchJobs(query: JobSearchQuery) {
    const searchTerm = encodeURIComponent(query.keywords[0] || "software");
    const limit = query.limit || 25;
    const data = (await fetchJsonWithTimeout(
      `https://remotive.com/api/remote-jobs?search=${searchTerm}&limit=${limit}`
    )) as { jobs?: unknown[] };
    return Array.isArray(data.jobs) ? data.jobs.slice(0, limit) : [];
  },
  async getJobDetails(externalId: string) {
    const data = (await fetchJsonWithTimeout(
      `https://remotive.com/api/remote-jobs?limit=50`
    )) as { jobs?: Array<{ id: number }> };
    return data.jobs?.find((j) => String(j.id) === externalId) || null;
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.id || !r.title || !r.url) return null;
    const title = String(r.title);
    const company = String(r.company_name || "Unknown Company");
    const location = String(r.candidate_required_location || "Remote");
    const description = stripHtml(String(r.description || ""));
    const applyUrl = String(r.url);
    const exp = extractExperienceRange(description);
    const tags = Array.isArray(r.tags) ? r.tags.map(String) : [];
    const skills = Array.from(new Set([...tags, ...extractJobSkills(description)])).slice(0, 25);

    return {
      externalId: String(r.id),
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: "remote",
      employmentType: detectEmploymentType(String(r.job_type || ""), title),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryText: r.salary ? String(r.salary) : null,
      description,
      requirements: [],
      skills,
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.publication_date ? new Date(String(r.publication_date)) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

// 2. Arbeitnow Public API (100% free, no auth required)
export const arbeitnowAdapter: JobSourceAdapter = {
  key: "arbeitnow",
  name: "Arbeitnow Public API",
  category: "public_api",
  baseUrl: "https://www.arbeitnow.com/api/job-board-api",
  supportsAutoApply: false,
  requiresConfig: false,
  defaultStatus: "available",
  policyNotes: "Free public job board API. Redirects to employer application URL.",
  async searchJobs(query: JobSearchQuery) {
    const data = (await fetchJsonWithTimeout(
      "https://www.arbeitnow.com/api/job-board-api"
    )) as { data?: Array<Record<string, unknown>> };
    const items = Array.isArray(data.data) ? data.data : [];
    const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
    const filtered =
      kw.length === 0
        ? items
        : items.filter((item) => {
            const hay = `${item.title || ""} ${item.description || ""} ${(Array.isArray(item.tags) ? item.tags.join(" ") : "")}`.toLowerCase();
            return kw.some((k) => hay.includes(k));
          });
    return (filtered.length > 0 ? filtered : items).slice(0, query.limit || 25);
  },
  async getJobDetails(externalId: string) {
    const data = (await fetchJsonWithTimeout(
      "https://www.arbeitnow.com/api/job-board-api"
    )) as { data?: Array<{ slug?: string }> };
    return data.data?.find((j) => j.slug === externalId) || null;
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.slug || !r.title || !r.url) return null;
    const title = String(r.title);
    const company = String(r.company_name || "Unknown Company");
    const location = String(r.location || (r.remote ? "Remote" : "Unspecified"));
    const description = stripHtml(String(r.description || ""));
    const applyUrl = String(r.url);
    const exp = extractExperienceRange(description);
    const tags = Array.isArray(r.tags) ? r.tags.map(String) : [];
    const skills = Array.from(new Set([...tags, ...extractJobSkills(description)])).slice(0, 25);

    return {
      externalId: String(r.slug),
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: r.remote ? "remote" : detectWorkMode(location, description),
      employmentType: detectEmploymentType(
        Array.isArray(r.job_types) ? r.job_types.join(" ") : "",
        title
      ),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryText: null,
      description,
      requirements: [],
      skills,
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.created_at ? new Date(Number(r.created_at) * 1000) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

// 3. RemoteOK Public API
export const remoteOkAdapter: JobSourceAdapter = {
  key: "remoteok",
  name: "RemoteOK Public API",
  category: "public_api",
  baseUrl: "https://remoteok.com/api",
  supportsAutoApply: false,
  requiresConfig: false,
  defaultStatus: "available",
  policyNotes: "Free public remote jobs JSON feed. Requires attribution link to original URL.",
  async searchJobs(query: JobSearchQuery) {
    const data = (await fetchJsonWithTimeout("https://remoteok.com/api")) as unknown[];
    if (!Array.isArray(data)) return [];
    // Index 0 is legal notice metadata in RemoteOK API
    const items = data.slice(1) as Array<Record<string, unknown>>;
    const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
    const filtered =
      kw.length === 0
        ? items
        : items.filter((item) => {
            const hay = `${item.position || ""} ${item.description || ""} ${(Array.isArray(item.tags) ? item.tags.join(" ") : "")}`.toLowerCase();
            return kw.some((k) => hay.includes(k));
          });
    return (filtered.length > 0 ? filtered : items).slice(0, query.limit || 25);
  },
  async getJobDetails(externalId: string) {
    const data = (await fetchJsonWithTimeout("https://remoteok.com/api")) as unknown[];
    const items = Array.isArray(data) ? (data.slice(1) as Array<{ id?: string | number }>) : [];
    return items.find((j) => String(j.id) === externalId) || null;
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.id || !r.position || !r.url) return null;
    const title = String(r.position);
    const company = String(r.company || "Unknown Company");
    const location = String(r.location || "Remote");
    const description = stripHtml(String(r.description || ""));
    const applyUrl = String(r.apply_url || r.url);
    const exp = extractExperienceRange(description);
    const tags = Array.isArray(r.tags) ? r.tags.map(String) : [];
    const skills = Array.from(new Set([...tags, ...extractJobSkills(description)])).slice(0, 25);
    const salaryMin = typeof r.salary_min === "number" && r.salary_min > 0 ? r.salary_min : null;
    const salaryMax = typeof r.salary_max === "number" && r.salary_max > 0 ? r.salary_max : null;

    return {
      externalId: String(r.id),
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: "remote",
      employmentType: detectEmploymentType("", title),
      salaryMin,
      salaryMax,
      salaryCurrency: salaryMin ? "USD" : null,
      salaryText: salaryMin && salaryMax ? `$${salaryMin.toLocaleString()} - $${salaryMax.toLocaleString()}` : null,
      description,
      requirements: [],
      skills,
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.date ? new Date(String(r.date)) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

// 4. Greenhouse Public Job Boards API
export const greenhouseAdapter: JobSourceAdapter = {
  key: "greenhouse",
  name: "Greenhouse Public Boards",
  category: "ats_board",
  baseUrl: "https://boards-api.greenhouse.io/v1/boards",
  supportsAutoApply: false,
  requiresConfig: true,
  defaultStatus: "connected",
  policyNotes:
    "Uses official public Greenhouse Job Board API for configured company tokens (e.g. vercel, figma, discord). Application submission goes to the company's official Greenhouse form.",
  async searchJobs(query: JobSearchQuery, config?: Record<string, unknown>) {
    const boards = Array.isArray(config?.boards) && config.boards.length > 0
      ? config.boards.map(String)
      : ["groww", "stripe", "rubrik", "databricks", "gitlab"];
    const results: unknown[] = [];

    for (const board of boards.slice(0, 6)) {
      try {
        const data = (await fetchJsonWithTimeout(
          `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`
        )) as { jobs?: Array<Record<string, unknown>> };
        if (Array.isArray(data.jobs)) {
          for (const j of data.jobs) {
            results.push({ ...j, _board: board });
          }
        }
      } catch {
        // Skip invalid/unavailable board token
      }
    }

    const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
    const locs = query.locations.map((l) => l.toLowerCase()).filter(Boolean);

    let filtered = results;
    if (locs.length > 0) {
      const locMatched = filtered.filter((item) => {
        const r = item as Record<string, unknown>;
        const locName = String((r.location as { name?: string } | undefined)?.name || "").toLowerCase();
        return locs.some((l) => locName.includes(l)) || locName.includes("india");
      });
      if (locMatched.length > 0) filtered = locMatched;
    }

    if (kw.length > 0) {
      const kwMatched = filtered.filter((item) => {
        const r = item as Record<string, unknown>;
        const hay = `${r.title || ""} ${r.content || ""}`.toLowerCase();
        return kw.some((k) => hay.includes(k));
      });
      if (kwMatched.length > 0) filtered = kwMatched;
    }

    return filtered.slice(0, query.limit || 25);
  },
  async getJobDetails(externalId: string, config?: Record<string, unknown>) {
    const board = String(config?.board || "vercel");
    return await fetchJsonWithTimeout(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(externalId)}`
    );
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.id || !r.title || !r.absolute_url) return null;
    const title = String(r.title);
    const company = String(r._board || "Greenhouse Employer").replace(/^\w/, (c) => c.toUpperCase());
    const locObj = r.location as { name?: string } | undefined;
    const location = locObj?.name || "Unspecified";
    const description = stripHtml(String(r.content || title));
    const applyUrl = String(r.absolute_url);
    const exp = extractExperienceRange(description);

    return {
      externalId: `${r._board || "gh"}_${r.id}`,
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: detectWorkMode(location, description),
      employmentType: detectEmploymentType("", title),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryText: null,
      description,
      requirements: [],
      skills: extractJobSkills(description),
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.updated_at ? new Date(String(r.updated_at)) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

// 5. Lever Public Job Postings API
export const leverAdapter: JobSourceAdapter = {
  key: "lever",
  name: "Lever Public Postings",
  category: "ats_board",
  baseUrl: "https://api.lever.co/v0/postings",
  supportsAutoApply: false,
  requiresConfig: true,
  defaultStatus: "connected",
  policyNotes:
    "Uses official public Lever Postings API for configured company handles (e.g. cred, meesho, zeta). Applications require user confirmation on the Lever form.",
  async searchJobs(query: JobSearchQuery, config?: Record<string, unknown>) {
    const companies =
      Array.isArray(config?.companies) && config.companies.length > 0
        ? config.companies.map(String)
        : ["cred", "meesho", "zeta"];
    const results: unknown[] = [];

    for (const company of companies.slice(0, 6)) {
      try {
        const data = await fetchJsonWithTimeout(
          `https://api.lever.co/v0/postings/${encodeURIComponent(company)}?mode=json`
        );
        if (Array.isArray(data)) {
          for (const item of data) {
            results.push({ ...(item as Record<string, unknown>), _company: company });
          }
        }
      } catch {
        // Skip unavailable company handle
      }
    }

    const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
    const locs = query.locations.map((l) => l.toLowerCase()).filter(Boolean);

    let filtered = results;
    if (locs.length > 0) {
      const locMatched = filtered.filter((item) => {
        const r = item as Record<string, unknown>;
        const cats = (r.categories || {}) as { location?: string };
        const locName = String(cats.location || "").toLowerCase();
        return locs.some((l) => locName.includes(l)) || locName.includes("india");
      });
      if (locMatched.length > 0) filtered = locMatched;
    }

    if (kw.length > 0) {
      const kwMatched = filtered.filter((item) => {
        const r = item as Record<string, unknown>;
        const hay = `${r.text || ""} ${r.descriptionPlain || ""}`.toLowerCase();
        return kw.some((k) => hay.includes(k));
      });
      if (kwMatched.length > 0) filtered = kwMatched;
    }

    return filtered.slice(0, query.limit || 25);
  },
  async getJobDetails() {
    return null;
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.id || !r.text || !r.hostedUrl) return null;
    const title = String(r.text);
    const company = String(r._company || "Lever Employer").replace(/^\w/, (c) => c.toUpperCase());
    const cats = (r.categories || {}) as { location?: string; commitment?: string };
    const location = cats.location || "Unspecified";
    const description = stripHtml(String(r.descriptionPlain || r.description || title));
    const applyUrl = String(r.applyUrl || r.hostedUrl);
    const exp = extractExperienceRange(description);

    return {
      externalId: `${r._company || "lever"}_${r.id}`,
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: detectWorkMode(location, description),
      employmentType: detectEmploymentType(cats.commitment, title),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryText: null,
      description,
      requirements: [],
      skills: extractJobSkills(description),
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.createdAt ? new Date(Number(r.createdAt)) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

// 6. Ashby Public Job Board API
export const ashbyAdapter: JobSourceAdapter = {
  key: "ashby",
  name: "Ashby Public Boards",
  category: "ats_board",
  baseUrl: "https://api.ashbyhq.com/posting-api/job-board",
  supportsAutoApply: false,
  requiresConfig: true,
  defaultStatus: "requires_configuration",
  policyNotes:
    "Uses official public Ashby Posting API for configured company boards.",
  async searchJobs(query: JobSearchQuery, config?: Record<string, unknown>) {
    const boards = Array.isArray(config?.boards) ? config.boards.map(String) : [];
    if (boards.length === 0) return [];
    const results: unknown[] = [];

    for (const board of boards.slice(0, 5)) {
      try {
        const data = (await fetchJsonWithTimeout(
          `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}`
        )) as { jobs?: Array<Record<string, unknown>> };
        if (Array.isArray(data.jobs)) {
          for (const j of data.jobs) {
            results.push({ ...j, _board: board });
          }
        }
      } catch {
        // Skip unavailable board
      }
    }
    return results.slice(0, query.limit || 25);
  },
  async getJobDetails() {
    return null;
  },
  normalizeJob(raw: unknown): NormalizedJob | null {
    const r = raw as Record<string, unknown>;
    if (!r || !r.id || !r.title || !r.jobUrl) return null;
    const title = String(r.title);
    const company = String(r._board || "Ashby Employer").replace(/^\w/, (c) => c.toUpperCase());
    const location = String(r.location || "Unspecified");
    const description = stripHtml(String(r.descriptionPlain || r.descriptionHtml || title));
    const applyUrl = String(r.applyUrl || r.jobUrl);
    const exp = extractExperienceRange(description);

    return {
      externalId: `${r._board || "ashby"}_${r.id}`,
      dedupeHash: computeJobDedupeHash(title, company, applyUrl),
      title,
      company,
      location,
      workMode: r.isRemote ? "remote" : detectWorkMode(location, description),
      employmentType: detectEmploymentType(String(r.employmentType || ""), title),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      salaryText: null,
      description,
      requirements: [],
      skills: extractJobSkills(description),
      experienceMin: exp.min,
      experienceMax: exp.max,
      educationReq: null,
      postedAt: r.publishedAt ? new Date(String(r.publishedAt)) : null,
      applyUrl,
      applyMethod: "external_link",
      rawJson: JSON.stringify(r),
    };
  },
  validateJob: validateNormalizedJob,
  checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
  prepareApplication: defaultPrepareApplication,
  submitApplication: defaultManualSubmit,
};

function createManualOnlyAdapter(params: {
  key: string;
  name: string;
  category: "manual_only" | "india_public";
  baseUrl: string;
  policyNotes: string;
}): JobSourceAdapter {
  return {
    key: params.key,
    name: params.name,
    category: params.category,
    baseUrl: params.baseUrl,
    supportsAutoApply: false,
    requiresConfig: false,
    defaultStatus: params.category === "india_public" ? "requires_configuration" : "unsupported",
    policyNotes: params.policyNotes,
    async searchJobs() {
      return [];
    },
    async getJobDetails() {
      return null;
    },
    normalizeJob() {
      return null;
    },
    validateJob() {
      return false;
    },
    checkDuplicate() {
      return false;
    },
    prepareApplication: defaultPrepareApplication,
    submitApplication: defaultManualSubmit,
  };
}

export const ALL_JOB_ADAPTERS: JobSourceAdapter[] = [
  remotiveAdapter,
  arbeitnowAdapter,
  remoteOkAdapter,
  {
    key: "himalayas",
    name: "Himalayas Public API",
    category: "public_api",
    baseUrl: "https://himalayas.app/jobs/api",
    supportsAutoApply: false,
    requiresConfig: false,
    defaultStatus: "available",
    policyNotes: "Free public remote jobs JSON API.",
    async searchJobs(query: JobSearchQuery) {
      const limit = Math.min(20, query.limit || 15);
      const data = (await fetchJsonWithTimeout(
        `https://himalayas.app/jobs/api?limit=${limit}`
      )) as { jobs?: Array<Record<string, unknown>> };
      const items = Array.isArray(data.jobs) ? data.jobs : [];
      const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
      const filtered =
        kw.length === 0
          ? items
          : items.filter((j) =>
              kw.some((k) =>
                `${j.title || ""} ${j.description || ""} ${j.excerpt || ""}`
                  .toLowerCase()
                  .includes(k)
              )
            );
      return (filtered.length > 0 ? filtered : items).slice(0, limit);
    },
    async getJobDetails() {
      return null;
    },
    normalizeJob(raw: unknown): NormalizedJob | null {
      const r = raw as Record<string, unknown>;
      if (!r || !r.title || !r.applicationLink) return null;
      const title = String(r.title);
      const company = String(r.companyName || "Unknown Company");
      const locs = Array.isArray(r.locationRestrictions)
        ? r.locationRestrictions.map(String)
        : [];
      const location = locs.length > 0 ? locs.join(", ") : "Remote / Worldwide";
      const description = stripHtml(String(r.description || r.excerpt || title));
      const applyUrl = String(r.applicationLink);
      const exp = extractExperienceRange(description);
      return {
        externalId: String(r.guid || applyUrl),
        dedupeHash: computeJobDedupeHash(title, company, applyUrl),
        title,
        company,
        location,
        workMode: "remote",
        employmentType: detectEmploymentType(String(r.employmentType || ""), title),
        salaryMin: typeof r.minSalary === "number" ? r.minSalary : null,
        salaryMax: typeof r.maxSalary === "number" ? r.maxSalary : null,
        salaryCurrency: r.currency ? String(r.currency) : null,
        salaryText: null,
        description,
        requirements: [],
        skills: extractJobSkills(description),
        experienceMin: exp.min,
        experienceMax: exp.max,
        educationReq: null,
        postedAt: r.pubDate ? new Date(Number(r.pubDate) * 1000) : null,
        applyUrl,
        applyMethod: "external_link",
        rawJson: JSON.stringify(r),
      };
    },
    validateJob: validateNormalizedJob,
    checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
    prepareApplication: defaultPrepareApplication,
    submitApplication: defaultManualSubmit,
  },
  {
    key: "weworkremotely",
    name: "We Work Remotely RSS",
    category: "public_api",
    baseUrl: "https://weworkremotely.com/remote-jobs.rss",
    supportsAutoApply: false,
    requiresConfig: false,
    defaultStatus: "available",
    policyNotes: "Free public RSS feed from We Work Remotely.",
    async searchJobs(query: JobSearchQuery) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch("https://weworkremotely.com/remote-jobs.rss", {
          signal: controller.signal,
          headers: { "User-Agent": "AI-JobApply-LocalPlatform/1.0" },
          cache: "no-store",
        });
        if (!res.ok) return [];
        const xml = await res.text();
        const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
          const block = m[1];
          const getTag = (tag: string) =>
            block
              .match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, "i"))?.[1]
              ?.trim() || "";
          return {
            title: getTag("title"),
            link: getTag("link"),
            description: getTag("description"),
            pubDate: getTag("pubDate"),
            region: getTag("region") || "Remote / Anywhere",
          };
        });
        const kw = query.keywords.map((k) => k.toLowerCase()).filter(Boolean);
        const filtered =
          kw.length === 0
            ? items
            : items.filter((i) =>
                kw.some((k) =>
                  `${i.title} ${i.description}`.toLowerCase().includes(k)
                )
              );
        return (filtered.length > 0 ? filtered : items).slice(0, query.limit || 15);
      } finally {
        clearTimeout(timer);
      }
    },
    async getJobDetails() {
      return null;
    },
    normalizeJob(raw: unknown): NormalizedJob | null {
      const r = raw as { title?: string; link?: string; description?: string; pubDate?: string; region?: string };
      if (!r.title || !r.link) return null;
      const parts = r.title.split(":");
      const company = parts.length > 1 ? parts[0].trim() : "Remote Employer";
      const title = parts.length > 1 ? parts.slice(1).join(":").trim() : r.title;
      const description = stripHtml(r.description || title);
      const applyUrl = r.link;
      const exp = extractExperienceRange(description);
      return {
        externalId: applyUrl,
        dedupeHash: computeJobDedupeHash(title, company, applyUrl),
        title,
        company,
        location: r.region || "Remote / Worldwide",
        workMode: "remote",
        employmentType: detectEmploymentType("", title),
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryText: null,
        description,
        requirements: [],
        skills: extractJobSkills(description),
        experienceMin: exp.min,
        experienceMax: exp.max,
        educationReq: null,
        postedAt: r.pubDate ? new Date(r.pubDate) : null,
        applyUrl,
        applyMethod: "external_link",
        rawJson: JSON.stringify(r),
      };
    },
    validateJob: validateNormalizedJob,
    checkDuplicate: (job, existing) => existing.has(job.dedupeHash),
    prepareApplication: defaultPrepareApplication,
    submitApplication: defaultManualSubmit,
  },
  greenhouseAdapter,
  leverAdapter,
  ashbyAdapter,
  createManualOnlyAdapter({
    key: "india_ncs",
    name: "National Career Service (India)",
    category: "india_public",
    baseUrl: "https://www.ncs.gov.in",
    policyNotes:
      "Official Government of India portal. No open unauthenticated JSON API; use direct official portal link & manual application workflow.",
  }),
  createManualOnlyAdapter({
    key: "linkedin",
    name: "LinkedIn India",
    category: "manual_only",
    baseUrl: "https://in.linkedin.com/jobs",
    policyNotes:
      "No free public job search API. Automated scraping and login/anti-bot bypass are prohibited. Use the pre-filled LinkedIn India search link and manual import workflow.",
  }),
  createManualOnlyAdapter({
    key: "indeed",
    name: "Indeed India",
    category: "manual_only",
    baseUrl: "https://in.indeed.com",
    policyNotes:
      "No free public unauthenticated API; anti-bot protection prohibits scraping. Use the pre-filled Indeed India search link and manual import workflow.",
  }),
  createManualOnlyAdapter({
    key: "naukri",
    name: "Naukri.com",
    category: "manual_only",
    baseUrl: "https://www.naukri.com",
    policyNotes:
      "No free public API. Automated scraping is prohibited. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "foundit",
    name: "Foundit (Monster India)",
    category: "manual_only",
    baseUrl: "https://www.foundit.in",
    policyNotes:
      "No free public API. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "glassdoor",
    name: "Glassdoor",
    category: "manual_only",
    baseUrl: "https://www.glassdoor.com",
    policyNotes:
      "No free public API. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "wellfound",
    name: "Wellfound",
    category: "manual_only",
    baseUrl: "https://wellfound.com",
    policyNotes:
      "No free public API. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "instahyre",
    name: "Instahyre",
    category: "manual_only",
    baseUrl: "https://www.instahyre.com",
    policyNotes:
      "No free public API. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "cutshort",
    name: "Cutshort",
    category: "manual_only",
    baseUrl: "https://cutshort.io",
    policyNotes:
      "No free public API. Use manual application link workflow.",
  }),
  createManualOnlyAdapter({
    key: "workday",
    name: "Workday Career Sites",
    category: "manual_only",
    baseUrl: "https://www.myworkdayjobs.com",
    policyNotes:
      "Employer-specific portals often requiring account login. Use manual application link workflow.",
  }),
];

export function getJobAdapter(key: string): JobSourceAdapter | undefined {
  return ALL_JOB_ADAPTERS.find((a) => a.key === key);
}
