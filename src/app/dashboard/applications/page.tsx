"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, ExternalLink, Search, Archive, Eye } from "lucide-react";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

const STATUSES = [
  "Discovered",
  "Matched",
  "Ready",
  "Awaiting Approval",
  "Applied",
  "Failed",
  "Interview",
  "Rejected",
  "Shortlisted",
  "Offer Received",
];

interface AppRow {
  id: string;
  status: string;
  appliedAt: string | null;
  notes: string | null;
  updatedAt: string;
  job: {
    title: string;
    company: string;
    location: string | null;
    salaryText: string | null;
    applyUrl: string;
    source: { name: string };
  };
  match?: { totalScore: number } | null;
}

interface AppDetail {
  id: string;
  notes: string | null;
  job: { title: string; company: string; applyUrl: string };
  documents: Array<{ id: string; docType: string; title: string; content: string }>;
  answers: Array<{ id: string; question: string; answer: string }>;
}

export default function ApplicationsPage() {
  const [apps, setApps] = useState<AppRow[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AppDetail | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadApps(nextPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        status: statusFilter,
        page: String(nextPage),
        pageSize: "15",
      });
      const res = await fetch(`/api/applications?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setApps(data.applications || []);
        setTotal(data.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams({
      q,
      status: statusFilter,
      page: "1",
      pageSize: "15",
    });
    fetch(`/api/applications?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setApps(data.applications || []);
          setTotal(data.total || 0);
        }
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast.success(`Updated status to ${status}`);
      loadApps();
    }
  }

  async function archiveApp(id: string) {
    const res = await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: true }),
    });
    if (res.ok) {
      toast.success("Application archived");
      loadApps();
    }
  }

  async function openDetail(id: string) {
    const res = await fetch(`/api/applications/${id}`);
    if (res.ok) {
      const data = await res.json();
      setSelected(data.application);
    }
  }

  async function saveNotes() {
    if (!selected) return;
    const res = await fetch(`/api/applications/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: selected.notes || "" }),
    });
    if (res.ok) {
      toast.success("Notes saved");
      loadApps();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Application Tracker ({total})</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Track every prepared, awaiting approval, and submitted application.
          </p>
        </div>
        <a
          href="/api/applications?format=csv"
          download="applications-export.csv"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <Download className="h-4 w-4" /> Export CSV
        </a>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search company or role..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadApps(1)}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <Button variant="secondary" onClick={() => loadApps(1)}>
          Search
        </Button>
      </div>

      <Card className="overflow-x-auto p-0">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading applications...</div>
        ) : apps.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No applications found. Run <strong>FIND NEW JOBS &amp; APPLY</strong> or prepare an
            application from Find Jobs.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Company</th>
                <th className="px-4 py-3 font-semibold">Job Title</th>
                <th className="px-4 py-3 font-semibold">Match</th>
                <th className="px-4 py-3 font-semibold">Location</th>
                <th className="px-4 py-3 font-semibold">Source</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {apps.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/50">
                  <td className="px-4 py-3 font-medium">{a.job.company}</td>
                  <td className="px-4 py-3">{a.job.title}</td>
                  <td className="px-4 py-3">
                    {a.match ? <Badge tone="info">{a.match.totalScore}%</Badge> : "—"}
                  </td>
                  <td className="px-4 py-3">{a.job.location || "Remote"}</td>
                  <td className="px-4 py-3">{a.job.source.name}</td>
                  <td className="px-4 py-3">{formatDate(a.appliedAt || a.updatedAt)}</td>
                  <td className="px-4 py-3">
                    <select
                      value={a.status}
                      onChange={(e) => updateStatus(a.id, e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => openDetail(a.id)}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      <a
                        href={a.job.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-slate-500 hover:text-indigo-600"
                        title="Original URL"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <Button size="sm" variant="ghost" onClick={() => archiveApp(a.id)}>
                        <Archive className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {/* Pagination */}
      {total > 15 && (
        <div className="flex items-center justify-between text-xs">
          <span>
            Page {page} of {Math.ceil(total / 15)}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
                loadApps(page - 1);
              }}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page * 15 >= total}
              onClick={() => {
                setPage(page + 1);
                loadApps(page + 1);
              }}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Detail Drawer/Card */}
      {selected && (
        <Card className="space-y-4 border-indigo-200 dark:border-indigo-900">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">
              {selected.job.title} @ {selected.job.company}
            </h3>
            <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Application Notes</label>
            <Textarea
              rows={2}
              value={selected.notes || ""}
              onChange={(e) => setSelected({ ...selected, notes: e.target.value })}
            />
            <Button size="sm" className="mt-2" onClick={saveNotes}>
              Save Notes
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {selected.documents.map((doc) => (
              <div key={doc.id} className="rounded-lg border border-slate-200 p-3 dark:border-zinc-800">
                <div className="font-medium text-xs mb-2">{doc.title}</div>
                <pre className="max-h-60 overflow-y-auto whitespace-pre-wrap text-xs text-slate-600 dark:text-zinc-300 font-sans">
                  {doc.content}
                </pre>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
