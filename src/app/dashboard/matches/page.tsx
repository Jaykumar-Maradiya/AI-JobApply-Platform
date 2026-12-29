"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, FileCheck2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { safeJsonParse } from "@/lib/utils";

interface DetailedMatch {
  id: string;
  totalScore: number;
  category: string;
  skillsScore: number;
  experienceScore: number;
  responsibilitiesScore: number;
  educationScore: number;
  locationScore: number;
  salaryScore: number;
  employmentTypeScore: number;
  eligibilityPassed: boolean;
  eligibilityReasonsJson: string;
  matchingSkillsJson: string;
  missingSkillsJson: string;
  aiReasoning: string | null;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    workMode: string;
    applyUrl: string;
    source: { name: string };
  };
}

export default function MatchedJobsPage() {
  const [matches, setMatches] = useState<DetailedMatch[]>([]);
  const [minScore, setMinScore] = useState(60);
  const [loading, setLoading] = useState(true);

  async function loadMatches(score = minScore) {
    setLoading(true);
    try {
      const res = await fetch(`/api/jobs?minScore=${score}&pageSize=40`);
      if (res.ok) {
        const data = await res.json();
        setMatches(data.matches || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/jobs?minScore=60&pageSize=40")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMatches(data.matches || []);
      })
      .finally(() => setLoading(false));
  }, []);

  async function prepareApp(jobId: string) {
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    const data = await res.json();
    if (!res.ok) toast.error(data.error || "Failed");
    else if (data.duplicate) toast.info("Already prepared");
    else toast.success("Prepared for approval!");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Matched Jobs (0–100 Scoring)</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Transparent weighted scoring with separate mandatory eligibility checks.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span>Min Score:</span>
          {[0, 60, 75, 90].map((v) => (
            <Button
              key={v}
              size="sm"
              variant={minScore === v ? "primary" : "outline"}
              onClick={() => {
                setMinScore(v);
                loadMatches(v);
              }}
            >
              {v === 0 ? "All" : `${v}%+`}
            </Button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading matches...</div>
      ) : matches.length === 0 ? (
        <Card className="py-12 text-center text-sm text-slate-500">
          No jobs match this threshold yet. Discover jobs first or lower the minimum score.
        </Card>
      ) : (
        <div className="space-y-4">
          {matches.map((m) => {
            const matchingSkills = safeJsonParse<string[]>(m.matchingSkillsJson, []);
            const missingSkills = safeJsonParse<string[]>(m.missingSkillsJson, []);
            const eligReasons = safeJsonParse<string[]>(m.eligibilityReasonsJson, []);
            return (
              <Card key={m.id} className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-base">{m.job.title}</h3>
                      <Badge
                        tone={
                          m.totalScore >= 90
                            ? "success"
                            : m.totalScore >= 75
                              ? "info"
                              : m.totalScore >= 60
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {m.totalScore}% • {m.category}
                      </Badge>
                      {m.eligibilityPassed ? (
                        <Badge tone="success">
                          <ShieldCheck className="mr-1 h-3 w-3" /> Eligible
                        </Badge>
                      ) : (
                        <Badge tone="danger">
                          <ShieldAlert className="mr-1 h-3 w-3" /> Ineligible
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {m.job.company} • {m.job.location || m.job.workMode} • {m.job.source.name}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => prepareApp(m.job.id)}>
                      <FileCheck2 className="h-3.5 w-3.5" /> Prepare
                    </Button>
                    <a
                      href={m.job.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
                    >
                      Apply Link <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {/* Score breakdown */}
                <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4 lg:grid-cols-7">
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Skills (30%): <strong>{m.skillsScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Exp (25%): <strong>{m.experienceScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Role (15%): <strong>{m.responsibilitiesScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Edu (10%): <strong>{m.educationScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Loc (10%): <strong>{m.locationScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Salary (5%): <strong>{m.salaryScore}%</strong></div>
                  <div className="rounded bg-slate-50 p-2 dark:bg-zinc-950">Type (5%): <strong>{m.employmentTypeScore}%</strong></div>
                </div>

                {eligReasons.length > 0 && (
                  <div className="text-xs text-red-600">
                    Eligibility notes: {eligReasons.join(" ")}
                  </div>
                )}

                <div className="flex flex-wrap gap-4 text-xs">
                  <div>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                      Matching skills:
                    </span>{" "}
                    {matchingSkills.length > 0 ? matchingSkills.join(", ") : "None detected"}
                  </div>
                  <div>
                    <span className="font-medium text-amber-700 dark:text-amber-400">
                      Missing skills:
                    </span>{" "}
                    {missingSkills.length > 0 ? missingSkills.join(", ") : "None"}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
