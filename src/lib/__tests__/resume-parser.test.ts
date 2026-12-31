import { describe, expect, it } from "vitest";
import { extractStructuredResume } from "@/lib/resume-parser";

describe("extractStructuredResume", () => {
  it("extracts personal info, skills, and experience without fabricating", () => {
    const sample = `
Priya Sharma
priya.sharma@example.com | +91 9876543210
https://www.linkedin.com/in/priyasharma
https://github.com/priyasharma
Location: Bengaluru, India

SUMMARY
Full Stack Developer with 4 years of experience building web applications.

TECHNICAL SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, Docker

EXPERIENCE
Software Engineer | FinTech Labs | Jan 2022 - Present

EDUCATION
B.Tech in Computer Science, NIT Surathkal
`;

    const parsed = extractStructuredResume(sample);
    expect(parsed.fullName).toBe("Priya Sharma");
    expect(parsed.email).toBe("priya.sharma@example.com");
    expect(parsed.linkedinUrl).toContain("linkedin.com/in/priyasharma");
    expect(parsed.githubUrl).toContain("github.com/priyasharma");
    expect(parsed.location).toContain("Bengaluru");
    expect(parsed.totalExperienceYears).toBe(4);
    expect(parsed.skills).toEqual(
      expect.arrayContaining(["TypeScript", "React", "Next.js", "Node.js", "Docker"])
    );
    expect(parsed.skills).not.toContain("Kubernetes");
    expect(parsed.educations.length).toBeGreaterThan(0);
  });

  it("handles Indian header format without confusing phone/location-based text as company or location", () => {
    const sample = `
JAY MARADIYA
Full Stack Developer (MERN)
Ahmedabad, Gujarat | +91 8758919095 | jaymaradiya3225@gmail.com
linkedin.com/in/jaymaradiya | github.com/jaymaradiya

PROFESSIONAL SUMMARY
Experienced MERN Stack developer building scalable web applications and location-based turf search and push notifications to the user app.

WORK EXPERIENCE
Full Stack Developer | Advait Business Solutions | Jan 2023 - Present

TECHNICAL SKILLS
React, Next.js, Node.js, MongoDB, TypeScript, Express.js
`;
    const parsed = extractStructuredResume(sample);
    expect(parsed.fullName).toBe("JAY MARADIYA");
    expect(parsed.currentTitle).toBe("Full Stack Developer (MERN)");
    expect(parsed.location).toBe("Ahmedabad, Gujarat");
    expect(parsed.currentCompany).toBe("Advait Business Solutions");
    expect(parsed.linkedinUrl).toBe("https://linkedin.com/in/jaymaradiya");
    expect(parsed.githubUrl).toBe("https://github.com/jaymaradiya");
    expect(parsed.summary).toContain("Experienced MERN Stack developer");
  });
});
