"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Rocket, ExternalLink, CheckCircle2, FileText } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { PortalDirectoryCard } from "@/components/portal-directory-card";
import { safeJsonParse } from "@/lib/utils";

interface TaskRun {
  id: string;
  status: string;
  createdAt: string;
  progressJson: string;
  error?: string | null;
}

interface ApprovalItem {
  id: string;
  status: string;
  job: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    applyUrl: string;
    source: { name: string };
  };
  match?: { totalScore: number } | null;
  documents: Array<{ id: string; docType: string; title: string }>;
}

export default function OneClickApplyPage() {
  const [tasks, setTasks] = useState<TaskRun[]>([]);
  const [approvalQueue, setApprovalQueue] = useState<ApprovalItem[]>([]);
  const [running, setRunning] = useState(false);

  async function loadData() {
    const [tRes, aRes] = await Promise.all([
      fetch("/api/one-click-apply"),
      fetch("/api/applications?status=Awaiting+Approval&pageSize=20"),
    ]);
    if (tRes.ok) {
      const tData = await tRes.json();
      setTasks(tData.tasks || []);
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      setApprovalQueue(aData.applications || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/one-click-apply").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/applications?status=Awaiting+Approval&pageSize=20").then((r) =>
        r.ok ? r.json() : null
      ),
    ]).then(([tData, aData]) => {
      if (tData) setTasks(tData.tasks || []);
      if (aData) setApprovalQueue(aData.applications || []);
    });
  }, []);

  async function runWorkflow() {
    setRunning(true);
    try {
      const res = await fetch("/api/one-click-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxPrepare: 8 }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Workflow failed");
      } else {
        toast.success("One-Click Apply workflow completed!");
        await loadData();
      }
    } finally {
      setRunning(false);
    }
  }

  async function markApplied(appId: string) {
    const res = await fetch(`/api/applications/${appId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Applied" }),
    });
    if (res.ok) {
      toast.success("Marked as Applied!");
      loadData();
    }
  }

  const latestProgress = tasks[0]
    ? safeJsonParse<Record<string, number>>(tasks[0].progressJson, {})
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-6 dark:border-indigo-900/50 dark:bg-indigo-950/30 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">One-Click Apply Workflow</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Searches jobs posted in the last 1 month (30 days) to today for your resume
            job role, removes duplicates, scores matches, prepares tailored resumes &amp;
            cover letters, and submits where permitted or routes to your Approval Queue.
          </p>
        </div>
        <Button size="lg" onClick={runWorkflow} disabled={running}>
          <Rocket className="h-4 w-4" />
          {running ? "Running Workflow..." : "FIND NEW JOBS & APPLY"}
        </Button>
      </div>

      {/* Actual Progress Metrics */}
      {latestProgress && (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-sm">Latest Run Progress (Actual Counts)</h2>
            <Badge tone={tasks[0]?.status === "completed" ? "success" : "warning"}>
              {tasks[0]?.status}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Sources Searched</div>
              <div className="text-xl font-bold">{latestProgress.sourcesSearched ?? 0}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Jobs Discovered</div>
              <div className="text-xl font-bold">{latestProgress.jobsDiscovered ?? 0}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Duplicates Removed</div>
              <div className="text-xl font-bold">{latestProgress.duplicatesRemoved ?? 0}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Relevant Jobs</div>
              <div className="text-xl font-bold text-indigo-600">
                {latestProgress.relevantJobs ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Prepared</div>
              <div className="text-xl font-bold">{latestProgress.applicationsPrepared ?? 0}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Awaiting Approval</div>
              <div className="text-xl font-bold text-amber-600">
                {latestProgress.applicationsAwaitingApproval ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Submitted</div>
              <div className="text-xl font-bold text-emerald-600">
                {latestProgress.submittedApplications ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-zinc-950">
              <div className="text-xs text-slate-500">Failed</div>
              <div className="text-xl font-bold text-red-600">
                {latestProgress.failedApplications ?? 0}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Approval Queue */}
      <Card>
        <h2 className="mb-3 font-semibold text-sm">
          Approval Queue ({approvalQueue.length})
        </h2>
        <p className="mb-4 text-xs text-slate-500">
          External portals requiring login, CAPTCHA, or final declaration pause here. Open
          the official link to submit, then confirm below.
        </p>
        {approvalQueue.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No applications awaiting approval.
          </p>
        ) : (
          <div className="space-y-3">
            {approvalQueue.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 font-medium text-sm">
                    {item.job.title}
                    {item.match && <Badge tone="info">{item.match.totalScore}% Match</Badge>}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {item.job.company} • {item.job.location || "Remote"} •{" "}
                    {item.job.source.name}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                    <FileText className="h-3.5 w-3.5" />
                    {item.documents.length} tailored document(s) ready
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={item.job.applyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-700"
                  >
                    Open Employer Form <ExternalLink className="h-3 w-3" />
                  </a>
                  <Button size="sm" onClick={() => markApplied(item.id)}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Applied
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <PortalDirectoryCard />
    </div>
  );
}
