import { describe, expect, it } from "vitest";
import {
  computeJobDedupeHash,
  extractJobSkills,
  stripHtml,
  validateNormalizedJob,
} from "@/lib/jobs/normalize";

describe("job normalization and deduplication", () => {
  it("strips HTML and extracts known skills", () => {
    const clean = stripHtml("<p>We need <strong>React</strong> and <em>TypeScript</em>.</p>");
    expect(clean).toBe("We need React and TypeScript.");
    expect(extractJobSkills(clean)).toEqual(expect.arrayContaining(["React", "TypeScript"]));
  });

  it("computes deterministic dedupe hashes", () => {
    const h1 = computeJobDedupeHash("Full Stack Developer", "Acme", "https://acme.com/jobs/1?ref=a");
    const h2 = computeJobDedupeHash("Full Stack Developer", "Acme", "https://acme.com/jobs/1?ref=b");
    expect(h1).toBe(h2);
  });

  it("validates normalized jobs strictly", () => {
    expect(
      validateNormalizedJob({
        externalId: "1",
        dedupeHash: "abc",
        title: "React Developer",
        company: "Acme",
        location: "Remote",
        workMode: "remote",
        employmentType: "full-time",
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryText: null,
        description: "Build modern React and TypeScript interfaces for our SaaS product.",
        requirements: [],
        skills: ["React"],
        experienceMin: 2,
        experienceMax: 5,
        educationReq: null,
        postedAt: null,
        applyUrl: "https://acme.com/apply/1",
        applyMethod: "external_link",
        rawJson: "{}",
      })
    ).toBe(true);

    expect(
      validateNormalizedJob({
        externalId: "2",
        dedupeHash: "def",
        title: "X",
        company: "",
        location: "Remote",
        workMode: "remote",
        employmentType: "full-time",
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: null,
        salaryText: null,
        description: "Short",
        requirements: [],
        skills: [],
        experienceMin: null,
        experienceMax: null,
        educationReq: null,
        postedAt: null,
        applyUrl: "not-a-url",
        applyMethod: "external_link",
        rawJson: "{}",
      })
    ).toBe(false);
  });
});
