"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Wand2 } from "lucide-react";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui/primitives";

interface JobOption {
  job: { id: string; title: string; company: string };
}

export default function BuilderPage() {
  const [jobs, setJobs] = useState<JobOption[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [customCompany, setCustomCompany] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [tailoredResume, setTailoredResume] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [modeBadge, setModeBadge] = useState("");
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    fetch("/api/jobs?pageSize=30")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setJobs(d?.matches || []));
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: selectedJobId || undefined,
          customJobTitle: customTitle || undefined,
          customCompany: customCompany || undefined,
          customJobDescription: customDescription || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Generation failed");
      } else {
        setTailoredResume(data.tailoredResume.content);
        setCoverLetter(data.coverLetter.content);
        setModeBadge(`${data.coverLetter.mode} • ${data.coverLetter.modelUsed}`);
        toast.success("Tailored resume & cover letter generated locally!");
      }
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">AI Resume &amp; Cover Letter Builder</h1>
        <p className="text-sm text-slate-500 dark:text-zinc-400">
          Tailors your existing resume and writes a truthful cover letter without ever
          fabricating experience or qualifications.
        </p>
      </div>

      <Card>
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Select Discovered Job (Optional)
              </label>
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="">-- Or enter custom job below --</option>
                {jobs.map((j) => (
                  <option key={j.job.id} value={j.job.id}>
                    {j.job.title} @ {j.job.company}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Custom Job Title</label>
              <Input
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g. Full Stack Engineer"
                disabled={Boolean(selectedJobId)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Custom Company</label>
              <Input
                value={customCompany}
                onChange={(e) => setCustomCompany(e.target.value)}
                placeholder="e.g. Acme Corp"
                disabled={Boolean(selectedJobId)}
              />
            </div>
          </div>

          {!selectedJobId && (
            <div>
              <label className="mb-1 block text-xs font-medium">
                Paste Job Description
              </label>
              <Textarea
                rows={4}
                value={customDescription}
                onChange={(e) => setCustomDescription(e.target.value)}
                placeholder="Paste the job requirements and responsibilities..."
              />
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={generating}>
              <Wand2 className="h-4 w-4" />
              {generating ? "Generating..." : "Generate Tailored Documents"}
            </Button>
            {modeBadge && <Badge tone="info">{modeBadge}</Badge>}
          </div>
        </form>
      </Card>

      {(tailoredResume || coverLetter) && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-2">
            <h2 className="font-semibold text-sm">Tailored Resume (Editable)</h2>
            <Textarea
              rows={16}
              value={tailoredResume}
              onChange={(e) => setTailoredResume(e.target.value)}
              className="font-mono text-xs"
            />
          </Card>
          <Card className="space-y-2">
            <h2 className="font-semibold text-sm">Cover Letter (Editable)</h2>
            <Textarea
              rows={16}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              className="text-xs"
            />
          </Card>
        </div>
      )}
    </div>
  );
}
