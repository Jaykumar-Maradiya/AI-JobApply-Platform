"use client";

import React, { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { toast } from "sonner";
import { Cpu, Bell, Trash2, RefreshCw } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface OllamaStatusData {
  available: boolean;
  baseUrl: string;
  installedModels: Array<{ name: string; size: number }>;
  selectedModel: string;
  hardware: {
    totalRamGb: number;
    freeRamGb: number;
    cpuCount: number;
    recommendedModels: Array<{
      name: string;
      purpose: string;
      approxRamGb: string;
      command: string;
    }>;
  };
  setupInstructions: string[];
  error?: string;
}

export default function SettingsPage() {
  const [aiStatus, setAiStatus] = useState<OllamaStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  async function loadStatus() {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/status");
      if (res.ok) setAiStatus(await res.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setAiStatus(data);
      })
      .finally(() => setLoading(false));
  }, []);

  async function selectModel(model: string) {
    const res = await fetch("/api/ai/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selectedModel: model }),
    });
    if (res.ok) {
      setAiStatus(await res.json());
      toast.success(`Selected local model: ${model}`);
    }
  }

  async function enableBrowserNotifications() {
    if (!("Notification" in window)) {
      toast.error("Browser notifications are not supported in this browser.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      toast.success("Browser notifications enabled!");
      new Notification("JobApply Local AI", {
        body: "Local browser notifications are now active.",
      });
    } else {
      toast.info(`Notification permission: ${perm}`);
    }
  }

  async function handleDeleteAccount() {
    if (!confirm("Delete your account, resumes, and all local data permanently?")) {
      return;
    }
    setDeleting(true);
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) {
      toast.success("Account deleted.");
      await signOut({ callbackUrl: "/" });
    } else {
      toast.error("Failed to delete account");
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Settings &amp; Local AI Configuration</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Manage local Ollama AI, hardware recommendations, browser notifications, and
          account privacy.
        </p>
      </div>

      {/* Ollama Status */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-indigo-600" />
            <h2 className="font-semibold text-sm">Local Ollama AI Engine</h2>
            {aiStatus && (
              <Badge tone={aiStatus.available ? "success" : "warning"}>
                {aiStatus.available ? "Connected" : "Fallback Mode (Ollama Not Running)"}
              </Badge>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={loadStatus} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />{" "}
            Re-check Ollama
          </Button>
        </div>

        {aiStatus && (
          <>
            <div className="text-xs text-slate-600 dark:text-zinc-400">
              Detected System Hardware:{" "}
              <strong>{aiStatus.hardware.totalRamGb} GB RAM</strong> (
              {aiStatus.hardware.freeRamGb} GB free) • {aiStatus.hardware.cpuCount} CPU
              threads • Endpoint: <code>{aiStatus.baseUrl}</code>
            </div>

            {aiStatus.available && aiStatus.installedModels.length > 0 ? (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Select Installed Local Model
                </label>
                <select
                  value={aiStatus.selectedModel}
                  onChange={(e) => selectModel(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {aiStatus.installedModels.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} ({(m.size / 1e9).toFixed(2)} GB)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 p-4 text-xs space-y-2 dark:bg-zinc-950">
                <div className="font-semibold">Setup Instructions (100% Free &amp; Optional):</div>
                {aiStatus.setupInstructions.map((step) => (
                  <div key={step} className="text-slate-600 dark:text-zinc-400">
                    {step}
                  </div>
                ))}
              </div>
            )}

            <div>
              <div className="mb-2 text-xs font-semibold">
                Recommended Open-Source Models for Your Hardware ({aiStatus.hardware.totalRamGb} GB RAM)
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {aiStatus.hardware.recommendedModels.map((rm) => (
                  <div
                    key={rm.name}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-zinc-800"
                  >
                    <div className="font-semibold">
                      {rm.name} <span className="text-slate-500">({rm.approxRamGb})</span>
                    </div>
                    <div className="text-slate-500 mt-0.5">{rm.purpose}</div>
                    <code className="mt-1.5 inline-block rounded bg-slate-100 px-2 py-0.5 text-[11px] dark:bg-zinc-800">
                      {rm.command}
                    </code>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Browser Notifications */}
      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600" />
            Free Local Browser Notifications
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Receive desktop alerts for new job matches and approval requests with zero
            paid email services.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={enableBrowserNotifications}>
          Enable Browser Alerts
        </Button>
      </Card>

      {/* Danger Zone */}
      <Card className="border-red-200 dark:border-red-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-sm text-red-600">Delete Local Account</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Permanently deletes your user record, uploaded resumes, tailored documents,
            and application history from this machine.
          </p>
        </div>
        <Button variant="danger" size="sm" onClick={handleDeleteAccount} disabled={deleting}>
          <Trash2 className="h-3.5 w-3.5" />
          {deleting ? "Deleting..." : "Delete Account"}
        </Button>
      </Card>
    </div>
  );
}
