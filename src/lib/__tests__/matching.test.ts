import { describe, expect, it } from "vitest";
import { isJobMatchingResumeRole, scoreJobMatch } from "@/lib/jobs/matching";

describe("scoreJobMatch", () => {
  it("filters strictly to resume job role and excludes unrelated roles", () => {
    expect(
      isJobMatchingResumeRole("Senior React Developer", ["React Developer"], ["React"])
    ).toBe(true);
    expect(
      isJobMatchingResumeRole("Full Stack Engineer", ["React Developer"], ["React", "Node.js"])
    ).toBe(true);
    expect(
      isJobMatchingResumeRole("HR Recruiter", ["React Developer"], ["React"])
    ).toBe(false);
    expect(
      isJobMatchingResumeRole("Accountant", ["Python Backend Developer"], ["Python"])
    ).toBe(false);
  });

  it("scores strong matching candidates high and separates excluded companies", async () => {
    const candidate = {
      skills: ["React", "TypeScript", "Node.js", "PostgreSQL"],
      experienceYears: 4,
      currentTitle: "Full Stack Developer",
      educationDegrees: ["B.Tech Computer Science"],
      preferredTitles: ["Full Stack Developer", "React Developer"],
      preferredLocations: ["Remote"],
      preferredWorkModes: ["remote"],
      preferredEmploymentTypes: ["full-time"],
      expectedSalaryMin: 80000,
      excludedCompanies: ["BlockedCorp"],
    };

    const goodJob = {
      id: "j1",
      title: "Senior Full Stack Developer",
      company: "OpenTech",
      location: "Remote",
      workMode: "remote",
      employmentType: "full-time",
      salaryMin: 90000,
      salaryMax: 120000,
      description: "Looking for React, TypeScript, and Node.js experience.",
      skillsJson: JSON.stringify(["React", "TypeScript", "Node.js"]),
      experienceMin: 3,
      experienceMax: 6,
      educationReq: "B.Tech",
    };

    const res = await scoreJobMatch(candidate, goodJob);
    expect(res.totalScore).toBeGreaterThanOrEqual(85);
    expect(res.eligibilityPassed).toBe(true);
    expect(res.matchingSkills).toEqual(
      expect.arrayContaining(["React", "TypeScript", "Node.js"])
    );

    const blockedRes = await scoreJobMatch(candidate, {
      ...goodJob,
      company: "BlockedCorp",
    });
    expect(blockedRes.eligibilityPassed).toBe(false);
    expect(blockedRes.eligibilityReasons.length).toBeGreaterThan(0);
  });
});
