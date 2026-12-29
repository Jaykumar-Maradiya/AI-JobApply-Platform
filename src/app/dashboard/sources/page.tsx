"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Save } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { safeJsonParse } from "@/lib/utils";

interface SourceItem {
  id: string;
  key: string;
  name: string;
  category: string;
  baseUrl: string | null;
  status: string;
  isEnabled: boolean;
  requiresConfig: boolean;
  policyNotes: string | null;
  configJson: string;
  _count: { jobs: number };
}

export default function JobSourcesPage() {
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [boardEdits, setBoardEdits] = useState<Record<string, string>>({});

  async function loadSources() {
    const res = await fetch("/api/sources");
    if (res.ok) {
      const data = await res.json();
      const list: SourceItem[] = data.sources || [];
      setSources(list);
      const edits: Record<string, string> = {};
      for (const s of list) {
        const cfg = safeJsonParse<{ boards?: string[]; companies?: string[] }>(s.configJson, {});
        edits[s.id] = (cfg.boards || cfg.companies || []).join(", ");
      }
      setBoardEdits(edits);
    }
  }

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const list: SourceItem[] = data.sources || [];
        setSources(list);
        const edits: Record<string, string> = {};
        for (const s of list) {
          const cfg = safeJsonParse<{ boards?: string[]; companies?: string[] }>(s.configJson, {});
          edits[s.id] = (cfg.boards || cfg.companies || []).join(", ");
        }
        setBoardEdits(edits);
      });
  }, []);

  async function toggleSource(s: SourceItem) {
    const res = await fetch("/api/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, isEnabled: !s.isEnabled }),
    });
    if (res.ok) {
      toast.success(`${s.name} ${!s.isEnabled ? "enabled" : "disabled"}`);
      loadSources();
    }
  }

  async function saveConfig(s: SourceItem) {
    const tokens = (boardEdits[s.id] || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const config = s.key === "lever" ? { companies: tokens } : { boards: tokens };
    const res = await fetch("/api/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, config }),
    });
    if (res.ok) {
      toast.success(`Saved board tokens for ${s.name}`);
      loadSources();
    }
  }

  function statusTone(status: string) {
    if (status === "connected" || status === "available") return "success";
    if (status === "requires_configuration") return "warning";
    if (status === "temporarily_unavailable") return "danger";
    return "neutral";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Job Sources &amp; Integrations</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          100% free public APIs and ATS boards are enabled. Restricted platforms provide
          compliant manual application workflows.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sources.map((s) => (
          <Card key={s.id} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-sm">{s.name}</h3>
                  <Badge tone={statusTone(s.status)}>{s.status.replace(/_/g, " ")}</Badge>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Category: {s.category} • {s._count.jobs} jobs stored
                </div>
              </div>
              {s.category !== "manual_only" && s.category !== "india_public" ? (
                <Button
                  size="sm"
                  variant={s.isEnabled ? "primary" : "outline"}
                  onClick={() => toggleSource(s)}
                >
                  {s.isEnabled ? "Enabled" : "Disabled"}
                </Button>
              ) : (
                s.baseUrl && (
                  <a
                    href={s.baseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-zinc-700"
                  >
                    Open Portal <ExternalLink className="h-3 w-3" />
                  </a>
                )
              )}
            </div>

            {s.policyNotes && (
              <p className="text-xs text-slate-600 dark:text-zinc-400">{s.policyNotes}</p>
            )}

            {s.requiresConfig && (
              <div className="flex gap-2 pt-1">
                <Input
                  placeholder="Company board tokens (comma-separated, e.g. vercel, figma)"
                  value={boardEdits[s.id] || ""}
                  onChange={(e) =>
                    setBoardEdits({ ...boardEdits, [s.id]: e.target.value })
                  }
                />
                <Button size="sm" variant="secondary" onClick={() => saveConfig(s)}>
                  <Save className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
