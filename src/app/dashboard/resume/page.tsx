"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileUp, Trash2, Star, Save, Plus, X, RefreshCw } from "lucide-react";
import { Badge, Button, Card, Input, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils";

interface ResumeItem {
  id: string;
  title: string;
  originalFileName: string;
  fileType: string;
  fileSize: number;
  isPrimary: boolean;
  createdAt: string;
  analyses: Array<{
    mode?: string;
    analysisMode: string;
    modelUsed: string;
    summary: string | null;
    strengthsJson: string;
    gapsJson: string;
  }>;
  versions: Array<{ id: string; versionNumber: number; label: string; createdAt: string }>;
}

interface ProfileData {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  totalExperienceYears: number;
  currentCompany: string;
  currentTitle: string;
  summary: string;
}

export default function ResumePage() {
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [profile, setProfile] = useState<ProfileData>({
    fullName: "",
    email: "",
    phone: "",
    location: "",
    linkedinUrl: "",
    githubUrl: "",
    portfolioUrl: "",
    totalExperienceYears: 0,
    currentCompany: "",
    currentTitle: "",
    summary: "",
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    const [rRes, pRes] = await Promise.all([
      fetch("/api/resumes"),
      fetch("/api/profile"),
    ]);
    if (rRes.ok) {
      const rData = await rRes.json();
      setResumes(rData.resumes || []);
    }
    if (pRes.ok) {
      const pData = await pRes.json();
      if (pData.profile) {
        setProfile({
          fullName: pData.profile.fullName || "",
          email: pData.profile.email || "",
          phone: pData.profile.phone || "",
          location: pData.profile.location || "",
          linkedinUrl: pData.profile.linkedinUrl || "",
          githubUrl: pData.profile.githubUrl || "",
          portfolioUrl: pData.profile.portfolioUrl || "",
          totalExperienceYears: pData.profile.totalExperienceYears || 0,
          currentCompany: pData.profile.currentCompany || "",
          currentTitle: pData.profile.currentTitle || "",
          summary: pData.profile.summary || "",
        });
      }
      setSkills((pData.skills || []).map((s: { name: string }) => s.name));
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/resumes").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/profile").then((r) => (r.ok ? r.json() : null)),
    ]).then(([rData, pData]) => {
      if (rData) setResumes(rData.resumes || []);
      if (pData) {
        if (pData.profile) {
          setProfile({
            fullName: pData.profile.fullName || "",
            email: pData.profile.email || "",
            phone: pData.profile.phone || "",
            location: pData.profile.location || "",
            linkedinUrl: pData.profile.linkedinUrl || "",
            githubUrl: pData.profile.githubUrl || "",
            portfolioUrl: pData.profile.portfolioUrl || "",
            totalExperienceYears: pData.profile.totalExperienceYears || 0,
            currentCompany: pData.profile.currentCompany || "",
            currentTitle: pData.profile.currentTitle || "",
            summary: pData.profile.summary || "",
          });
        }
        setSkills((pData.skills || []).map((s: { name: string }) => s.name));
      }
    });
  }, []);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/resumes", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to upload resume");
      } else {
        toast.success(`Resume parsed (${data.analysis?.mode || "local"})!`);
        await loadAll();
      }
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...profile, skills }),
      });
      if (res.ok) {
        toast.success("Profile & skills updated");
      } else {
        toast.error("Failed to save profile");
      }
    } finally {
      setSaving(false);
    }
  }

  async function setPrimary(id: string) {
    await fetch(`/api/resumes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPrimary: true }),
    });
    toast.success("Primary resume updated");
    loadAll();
  }

  async function deleteResume(id: string) {
    await fetch(`/api/resumes/${id}`, { method: "DELETE" });
    toast.success("Resume deleted");
    loadAll();
  }

  async function reparseResume(id: string) {
    const res = await fetch(`/api/resumes/${id}/reparse`, { method: "POST" });
    if (res.ok) {
      toast.success("Resume re-parsed with updated extractor!");
      await loadAll();
    } else {
      toast.error("Failed to re-parse resume");
    }
  }

  function addSkill() {
    const s = newSkill.trim();
    if (!s || skills.includes(s)) return;
    setSkills([...skills, s]);
    setNewSkill("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">My Resume &amp; Candidate Profile</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Upload PDF, DOCX, or DOC resumes. Parsed locally with zero external costs.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          <FileUp className="h-4 w-4" />
          {uploading ? "Parsing..." : "Upload Resume"}
          <input
            type="file"
            accept=".pdf,.docx,.doc"
            className="hidden"
            onChange={handleUpload}
            disabled={uploading}
          />
        </label>
      </div>

      {/* Uploaded Resumes List */}
      <Card>
        <h2 className="mb-3 font-semibold text-sm">Uploaded Resumes ({resumes.length})</h2>
        {resumes.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No resumes uploaded yet. Upload a PDF, DOCX, or DOC file above.
          </p>
        ) : (
          <div className="space-y-3">
            {resumes.map((r) => {
              const latestAnalysis = r.analyses[0];
              return (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-200 p-4 dark:border-zinc-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 font-medium text-sm">
                        {r.title}
                        {r.isPrimary && <Badge tone="success">Primary</Badge>}
                        <Badge tone="neutral">{r.fileType.toUpperCase()}</Badge>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Uploaded {formatDate(r.createdAt)} • {(r.fileSize / 1024).toFixed(1)} KB •{" "}
                        {r.versions.length} version(s)
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => reparseResume(r.id)}>
                        <RefreshCw className="h-3.5 w-3.5" /> Re-parse
                      </Button>
                      {!r.isPrimary && (
                        <Button size="sm" variant="outline" onClick={() => setPrimary(r.id)}>
                          <Star className="h-3.5 w-3.5" /> Set Primary
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => deleteResume(r.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                  </div>
                  {latestAnalysis?.summary && (
                    <div className="mt-3 rounded-md bg-slate-50 p-3 text-xs text-slate-700 dark:bg-zinc-950 dark:text-zinc-300">
                      <span className="font-semibold">
                        Analysis ({latestAnalysis.analysisMode} • {latestAnalysis.modelUsed}):
                      </span>{" "}
                      {latestAnalysis.summary}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Editable Candidate Profile & Skills */}
      <form onSubmit={handleSaveProfile}>
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm">Extracted &amp; Editable Profile</h2>
            <Button type="submit" size="sm" disabled={saving}>
              <Save className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name</label>
              <Input
                value={profile.fullName}
                onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <Input
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone</label>
              <Input
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Location</label>
              <Input
                value={profile.location}
                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Current Title</label>
              <Input
                value={profile.currentTitle}
                onChange={(e) => setProfile({ ...profile, currentTitle: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Current Company</label>
              <Input
                value={profile.currentCompany}
                onChange={(e) => setProfile({ ...profile, currentCompany: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Total Experience (Years)</label>
              <Input
                type="number"
                step="0.5"
                min="0"
                value={profile.totalExperienceYears}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    totalExperienceYears: parseFloat(e.target.value) || 0,
                  })
                }
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">LinkedIn URL</label>
              <Input
                value={profile.linkedinUrl}
                onChange={(e) => setProfile({ ...profile, linkedinUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">GitHub URL</label>
              <Input
                value={profile.githubUrl}
                onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Professional Summary</label>
            <Textarea
              rows={3}
              value={profile.summary}
              onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium">Verified Skills ({skills.length})</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {skills.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() => setSkills(skills.filter((item) => item !== s))}
                    className="hover:text-red-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 max-w-sm">
              <Input
                placeholder="Add a skill (e.g. TypeScript)"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSkill();
                  }
                }}
              />
              <Button type="button" variant="secondary" onClick={addSkill}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </div>
  );
}
