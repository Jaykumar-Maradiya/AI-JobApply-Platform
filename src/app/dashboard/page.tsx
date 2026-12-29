"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Rocket, FileUp, Sparkles, CheckCircle2, Clock, Cpu, ArrowRight } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface DashboardData {
  stats: {
    totalJobsDiscovered: number;
    totalMatchingJobs: number;
    totalApplications: number;
    awaitingApproval: number;
    applied: number;
    interviews: number;
    rejections: number;
    offers: number;
    resumesCount: number;
  };
  chartData: Array<{ name: string; count: number }>;
  recentMatches: Array<{
    id: string;
    totalScore: number;
    category: string;
    job: {
      id: string;
      title: string;
      company: string;
      location: string | null;
      workMode: string;
      source: { name: string };
    };
  }>;
  recentTasks: Array<{
    id: string;
    taskType: string;
    status: string;
    createdAt: string;
    progressJson: string;
  }>;
  ollama: {
    available: boolean;
    selectedModel: string;
    totalRamGb: number;
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningApply, setRunningApply] = useState(false);

  async function loadDashboard() {
    try {
      const res = await fetch("/api/dashboard");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleOneClickApply() {
    setRunningApply(true);
    try {
      const res = await fetch("/api/one-click-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxPrepare: 5 }),
      });
      const result = await res.json();
      if (!res.ok) {
        toast.error(result.error || "Could not run workflow");
      } else {
        const p = result.progress;
        toast.success(
          `Searched ${p.sourcesSearched} sources, discovered ${p.jobsDiscovered} jobs, prepared ${p.applicationsPrepared} application(s)!`
        );
        await loadDashboard();
      }
    } catch {
      toast.error("Failed to run One-Click Apply workflow");
    } finally {
      setRunningApply(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading dashboard...</div>;
  }

  const s = data?.stats;

  return (
    <div className="space-y-6">
      {/* Hero Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-slate-50 p-6 dark:border-indigo-900/50 dark:from-indigo-950/40 dark:to-zinc-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">Job Search Command Center</h1>
            <Badge tone={data?.ollama.available ? "success" : "info"}>
              <Cpu className="mr-1 h-3 w-3" />
              {data?.ollama.available
                ? `Ollama: ${data.ollama.selectedModel}`
                : "Local Fallback AI Active"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Searches permitted free job sources, scores matches against your resume, and
            prepares tailored resumes &amp; cover letters.
          </p>
        </div>

        <Button
          size="lg"
          onClick={handleOneClickApply}
          disabled={runningApply}
          className="shrink-0"
        >
          <Rocket className="h-4 w-4" />
          {runningApply ? "Running Discovery & Prep..." : "FIND NEW JOBS & APPLY"}
        </Button>
      </div>

      {s && s.resumesCount === 0 && (
        <Card className="border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="font-semibold text-sm text-amber-900 dark:text-amber-200">
              Step 1: Upload your resume to unlock matching &amp; tailoring
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
              Supports PDF, DOCX, and DOC locally with zero external API costs.
            </p>
          </div>
          <Link href="/dashboard/resume">
            <Button size="sm">
              <FileUp className="h-4 w-4" />
              Upload Resume
            </Button>
          </Link>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs text-slate-500 dark:text-zinc-400">Jobs Discovered</div>
          <div className="mt-1 text-2xl font-bold">{s?.totalJobsDiscovered ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">From public job feeds</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500 dark:text-zinc-400">Matching Jobs (60%+)</div>
          <div className="mt-1 text-2xl font-bold text-indigo-600">{s?.totalMatchingJobs ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">Eligible &amp; scored</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500 dark:text-zinc-400">Awaiting Approval</div>
          <div className="mt-1 text-2xl font-bold text-amber-600">{s?.awaitingApproval ?? 0}</div>
          <div className="mt-1 text-xs text-slate-500">Ready for your confirmation</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500 dark:text-zinc-400">Applied / Interviews</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {s?.applied ?? 0} / {s?.interviews ?? 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Offers: {s?.offers ?? 0}</div>
        </Card>
      </div>

      {/* Chart + Recent Matches */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-sm">Pipeline Funnel (Real Database Counts)</h2>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.chartData || []}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Top Matched Jobs
            </h2>
            <Link
              href="/dashboard/matches"
              className="text-xs text-indigo-600 hover:underline flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {!data?.recentMatches.length ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No matched jobs yet. Click <strong>FIND NEW JOBS &amp; APPLY</strong> or visit Find Jobs.
            </div>
          ) : (
            <div className="space-y-3">
              {data.recentMatches.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 p-3 dark:border-zinc-800"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{m.job.title}</div>
                    <div className="truncate text-xs text-slate-500">
                      {m.job.company} • {m.job.location || m.job.workMode} • {m.job.source.name}
                    </div>
                  </div>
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
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Runs */}
      <Card>
        <h2 className="mb-3 font-semibold text-sm">Recent Automation Runs</h2>
        {!data?.recentTasks.length ? (
          <p className="text-xs text-slate-500">No workflow runs recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {data.recentTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-zinc-800"
              >
                <div className="flex items-center gap-2">
                  {t.status === "completed" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-600" />
                  )}
                  <span className="font-medium">{t.taskType}</span>
                  <span className="text-slate-500">
                    {new Date(t.createdAt).toLocaleString()}
                  </span>
                </div>
                <Badge tone={t.status === "completed" ? "success" : "warning"}>
                  {t.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
