"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search, RefreshCw, ExternalLink, FileCheck2, Plus } from "lucide-react";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui/primitives";
import { PortalDirectoryCard } from "@/components/portal-directory-card";
import { formatDate, safeJsonParse } from "@/lib/utils";

interface MatchRow {
  id: string;
  totalScore: number;
  category: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    workMode: string;
    employmentType: string;
    salaryText: string | null;
    description: string;
    skillsJson: string;
    postedAt: string | null;
    applyUrl: string;
    source: { name: string; key: string };
  };
}

export default function FindJobsPage() {
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [query, setQuery] = useState("");
  const [keywords, setKeywords] = useState("");
  const [discovering, setDiscovering] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualCompany, setManualCompany] = useState("");
  const [manualLocation, setManualLocation] = useState("India");
  const [manualUrl, setManualUrl] = useState("");
  const [manualSource, setManualSource] = useState("linkedin");
  const [manualDesc, setManualDesc] = useState("");

  async function loadJobs(q = "") {
    setLoading(true);
    try {
      const res = await fetch(`/api/jobs?q=${encodeURIComponent(q)}&pageSize=30`);
      if (res.ok) {
        const data = await res.json();
        setMatches(data.matches || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/jobs?pageSize=30")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setMatches(data.matches || []);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleDiscover() {
    setDiscovering(true);
    try {
      const kwList = keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await fetch("/api/jobs/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keywords: kwList, limitPerSource: 15 }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Discovery failed");
      } else {
        const s = data.summary;
        toast.success(
          `Searched ${s.sourcesSearched} sources: ${s.jobsDiscovered} new jobs, ${s.duplicatesRemoved} duplicates skipped.`
        );
        await loadJobs(query);
      }
    } finally {
      setDiscovering(false);
    }
  }

  async function prepareApp(jobId: string) {
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to prepare application");
    } else if (data.duplicate) {
      toast.info("Application already prepared for this job.");
    } else {
      toast.success("Tailored resume & cover letter prepared in Approval Queue!");
    }
  }

  async function saveManualJob(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/jobs/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: manualTitle,
        company: manualCompany,
        location: manualLocation,
        applyUrl: manualUrl,
        sourceKey: manualSource,
        description: manualDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to save job");
    } else {
      toast.success(`Saved & scored (${data.match.totalScore}% ${data.match.category})!`);
      setManualTitle("");
      setManualCompany("");
      setManualUrl("");
      setManualDesc("");
      setShowImport(false);
      await loadJobs(query);
    }
  }

  const portalQuery = encodeURIComponent(keywords.trim() || "Software Developer");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Find Jobs</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Real job listings fetched from enabled free public APIs and ATS boards.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-56"
            placeholder="Keywords (e.g. React, Python)"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
          />
          <Button onClick={handleDiscover} disabled={discovering}>
            <RefreshCw className={`h-4 w-4 ${discovering ? "animate-spin" : ""}`} />
            {discovering ? "Searching..." : "Discover Live Jobs"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Filter discovered jobs by title, company, location..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadJobs(query)}
          />
        </div>
        <Button variant="secondary" onClick={() => loadJobs(query)}>
          Filter
        </Button>
        <Button variant="outline" onClick={() => setShowImport((v) => !v)}>
          <Plus className="h-4 w-4" /> Save Job from LinkedIn / Indeed
        </Button>
      </div>

      {/* Compliant India Portal Search Links */}
      <Card className="space-y-2">
        <div className="text-xs font-semibold">
          Direct India Portal Search (Opens Official Sites — No Scraping/Bypass)
        </div>
        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          LinkedIn India and Indeed India do not provide free public APIs and prohibit
          automated scraping. Use these pre-filled search links, then click{" "}
          <strong>Save Job from LinkedIn / Indeed</strong> to score &amp; tailor your
          resume here.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <a
            href={`https://in.linkedin.com/jobs/search/?keywords=${portalQuery}&location=India`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            LinkedIn India <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={`https://in.indeed.com/jobs?q=${portalQuery}&l=India`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Indeed India <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={`https://www.naukri.com/${(keywords.trim() || "software-developer").toLowerCase().replace(/\s+/g, "-")}-jobs`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Naukri.com <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://www.ncs.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            National Career Service (India) <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </Card>

      {showImport && (
        <Card>
          <form onSubmit={saveManualJob} className="space-y-3">
            <div className="text-sm font-semibold">
              Import Job from LinkedIn India / Indeed India / Naukri
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                required
                placeholder="Job Title"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
              />
              <Input
                required
                placeholder="Company"
                value={manualCompany}
                onChange={(e) => setManualCompany(e.target.value)}
              />
              <Input
                required
                placeholder="Location (e.g. Bengaluru, India)"
                value={manualLocation}
                onChange={(e) => setManualLocation(e.target.value)}
              />
              <select
                value={manualSource}
                onChange={(e) => setManualSource(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="linkedin">LinkedIn India</option>
                <option value="indeed">Indeed India</option>
                <option value="naukri">Naukri.com</option>
                <option value="india_ncs">National Career Service</option>
              </select>
            </div>
            <Input
              required
              type="url"
              placeholder="Job URL (https://in.linkedin.com/... or https://in.indeed.com/...)"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
            />
            <Textarea
              required
              rows={3}
              placeholder="Paste the job description here (used for 0-100 match scoring & resume tailoring)..."
              value={manualDesc}
              onChange={(e) => setManualDesc(e.target.value)}
            />
            <Button type="submit" size="sm">
              Save &amp; Score Match
            </Button>
          </form>
        </Card>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading jobs...</div>
      ) : matches.length === 0 ? (
        <Card className="py-12 text-center">
          <p className="text-sm text-slate-500">
            No jobs discovered yet. Click <strong>Discover Live Jobs</strong> to fetch real
            openings from Remotive, Arbeitnow, RemoteOK, and Greenhouse.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {matches.map((m) => {
            const jobSkills = safeJsonParse<string[]>(m.job.skillsJson, []);
            return (
              <Card key={m.id} className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-base">{m.job.title}</h3>
                      <Badge
                        tone={
                          m.totalScore >= 75
                            ? "success"
                            : m.totalScore >= 60
                              ? "info"
                              : "neutral"
                        }
                      >
                        {m.totalScore}% {m.category}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {m.job.company} • {m.job.location || "Remote"} • {m.job.workMode} •{" "}
                      {m.job.employmentType} • Source: {m.job.source.name} • Posted:{" "}
                      {formatDate(m.job.postedAt)}
                      {m.job.salaryText ? ` • ${m.job.salaryText}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" onClick={() => prepareApp(m.job.id)}>
                      <FileCheck2 className="h-3.5 w-3.5" /> Prepare Application
                    </Button>
                    <a
                      href={m.job.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      Original URL <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-3">
                  {m.job.description}
                </p>

                {jobSkills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {jobSkills.slice(0, 10).map((s) => (
                      <Badge key={s} tone="neutral">
                        {s}
                      </Badge>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <PortalDirectoryCard keyword={keywords.trim() || "Software Developer"} />
    </div>
  );
}
