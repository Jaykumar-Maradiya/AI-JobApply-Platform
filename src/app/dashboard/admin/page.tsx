"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldCheck, Save } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";

interface AdminData {
  users: Array<{
    id: string;
    email: string;
    name: string | null;
    role: string;
    createdAt: string;
    _count: { resumes: number; applications: number };
  }>;
  sources: Array<{
    id: string;
    name: string;
    status: string;
    isEnabled: boolean;
    _count: { jobs: number };
  }>;
  tasks: Array<{
    id: string;
    taskType: string;
    status: string;
    createdAt: string;
    user: { email: string };
  }>;
  logs: Array<{
    id: string;
    level: string;
    category: string;
    message: string;
    createdAt: string;
  }>;
  matchingWeights: Record<string, number>;
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin")
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json();
          setError(err.error || "Admin access required");
          return;
        }
        const json: AdminData = await res.json();
        setData(json);
        setWeights(json.matchingWeights);
      })
      .catch(() => setError("Failed to load admin data"));
  }, []);

  async function saveWeights() {
    const res = await fetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matchingWeights: weights }),
    });
    if (res.ok) toast.success("Matching score weights updated!");
    else toast.error("Failed to save weights");
  }

  if (error) {
    return (
      <Card className="p-8 text-center text-sm text-red-600">
        {error}
      </Card>
    );
  }

  if (!data) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading admin panel...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-indigo-600" />
        <div>
          <h1 className="text-xl font-bold">Administrator Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Monitor users, job sources, automation tasks, matching weights, and system logs.
          </p>
        </div>
      </div>

      {/* Matching Score Weights */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">Matching Score Weights (%)</h2>
          <Button size="sm" onClick={saveWeights}>
            <Save className="h-3.5 w-3.5" /> Save Weights
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {Object.entries(weights).map(([k, v]) => (
            <div key={k}>
              <label className="mb-1 block text-xs font-medium capitalize">{k}</label>
              <Input
                type="number"
                value={v}
                onChange={(e) =>
                  setWeights({ ...weights, [k]: parseInt(e.target.value, 10) || 0 })
                }
              />
            </div>
          ))}
        </div>
      </Card>

      {/* Users */}
      <Card>
        <h2 className="mb-3 font-semibold text-sm">Registered Users ({data.users.length})</h2>
        <div className="space-y-2 text-xs">
          {data.users.map((u) => (
            <div
              key={u.id}
              className="flex items-center justify-between rounded-lg border border-slate-100 p-2.5 dark:border-zinc-800"
            >
              <div>
                <span className="font-medium">{u.name || u.email}</span> ({u.email})
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-500">
                  {u._count.resumes} resumes • {u._count.applications} apps
                </span>
                <Badge tone={u.role === "ADMIN" ? "info" : "neutral"}>{u.role}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Logs */}
      <Card>
        <h2 className="mb-3 font-semibold text-sm">System Logs ({data.logs.length})</h2>
        <div className="max-h-64 overflow-y-auto space-y-1.5 text-xs">
          {data.logs.map((l) => (
            <div
              key={l.id}
              className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 dark:bg-zinc-950"
            >
              <div>
                <Badge tone={l.level === "error" ? "danger" : "neutral"}>{l.category}</Badge>{" "}
                <span className="ml-2">{l.message}</span>
              </div>
              <span className="text-slate-400">
                {new Date(l.createdAt).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
