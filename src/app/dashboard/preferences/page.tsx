"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save, Clock } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";
import { safeJsonParse } from "@/lib/utils";

export default function PreferencesPage() {
  const [jobTitles, setJobTitles] = useState("");
  const [industries, setIndustries] = useState("");
  const [locations, setLocations] = useState("");
  const [workModes, setWorkModes] = useState<string[]>(["remote", "hybrid", "onsite"]);
  const [employmentTypes, setEmploymentTypes] = useState<string[]>(["full-time"]);
  const [minExperience, setMinExperience] = useState(0);
  const [maxExperience, setMaxExperience] = useState(10);
  const [expectedSalaryMin, setExpectedSalaryMin] = useState("");
  const [expectedSalaryMax, setExpectedSalaryMax] = useState("");
  const [minMatchScore, setMinMatchScore] = useState(60);
  const [educationLevel, setEducationLevel] = useState("");
  const [skills, setSkills] = useState("");
  const [excludedCompanies, setExcludedCompanies] = useState("");
  const [preferredCompanies, setPreferredCompanies] = useState("");
  const [scheduleInterval, setScheduleInterval] = useState("manual");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const p = data?.preference;
        if (!p) return;
        setJobTitles(safeJsonParse<string[]>(p.jobTitlesJson, []).join(", "));
        setIndustries(safeJsonParse<string[]>(p.industriesJson, []).join(", "));
        setLocations(safeJsonParse<string[]>(p.locationsJson, []).join(", "));
        setWorkModes(safeJsonParse<string[]>(p.workModesJson, ["remote"]));
        setEmploymentTypes(safeJsonParse<string[]>(p.employmentTypesJson, ["full-time"]));
        setMinExperience(p.minExperience ?? 0);
        setMaxExperience(p.maxExperience ?? 10);
        setExpectedSalaryMin(p.expectedSalaryMin ? String(p.expectedSalaryMin) : "");
        setExpectedSalaryMax(p.expectedSalaryMax ? String(p.expectedSalaryMax) : "");
        setMinMatchScore(p.minMatchScore ?? 60);
        setEducationLevel(p.educationLevel || "");
        setSkills(safeJsonParse<string[]>(p.skillsJson, []).join(", "));
        setExcludedCompanies(
          safeJsonParse<string[]>(p.excludedCompaniesJson, []).join(", ")
        );
        setPreferredCompanies(
          safeJsonParse<string[]>(p.preferredCompaniesJson, []).join(", ")
        );
        setScheduleInterval(p.scheduleInterval || "manual");
      });
  }, []);

  const splitList = (val: string) =>
    val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  function toggleItem(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter((i) => i !== item) : [...list, item]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTitles: splitList(jobTitles),
          industries: splitList(industries),
          locations: splitList(locations),
          workModes,
          employmentTypes,
          minExperience,
          maxExperience,
          expectedSalaryMin: expectedSalaryMin ? parseInt(expectedSalaryMin, 10) : null,
          expectedSalaryMax: expectedSalaryMax ? parseInt(expectedSalaryMax, 10) : null,
          minMatchScore,
          educationLevel: educationLevel || null,
          skills: splitList(skills),
          excludedCompanies: splitList(excludedCompanies),
          preferredCompanies: splitList(preferredCompanies),
          scheduleInterval,
        }),
      });
      if (res.ok) toast.success("Preferences saved!");
      else toast.error("Failed to save preferences");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Job Preferences &amp; Local Scheduler</h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Configure matching criteria, salary expectations, and local discovery cadence.
          </p>
        </div>
        <Button type="submit" disabled={saving}>
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Preferences"}
        </Button>
      </div>

      <Card className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium">
            Target Job Titles (comma-separated)
          </label>
          <Input
            value={jobTitles}
            onChange={(e) => setJobTitles(e.target.value)}
            placeholder="Full Stack Developer, React Developer, Software Engineer"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Industries</label>
          <Input
            value={industries}
            onChange={(e) => setIndustries(e.target.value)}
            placeholder="SaaS, FinTech, AI"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Preferred Locations</label>
          <Input
            value={locations}
            onChange={(e) => setLocations(e.target.value)}
            placeholder="Remote, Bengaluru, Hyderabad, Pune"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Education Level</label>
          <Input
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value)}
            placeholder="B.Tech, Bachelor's, Master's"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Min Experience (Years)</label>
          <Input
            type="number"
            min="0"
            value={minExperience}
            onChange={(e) => setMinExperience(parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Max Experience (Years)</label>
          <Input
            type="number"
            min="0"
            value={maxExperience}
            onChange={(e) => setMaxExperience(parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Expected Salary Min</label>
          <Input
            type="number"
            value={expectedSalaryMin}
            onChange={(e) => setExpectedSalaryMin(e.target.value)}
            placeholder="e.g. 60000"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">
            Minimum Matching Score (0–100)
          </label>
          <Input
            type="number"
            min="0"
            max="100"
            value={minMatchScore}
            onChange={(e) => setMinMatchScore(parseInt(e.target.value, 10) || 60)}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium">Additional Skills</label>
          <Input
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="TypeScript, Next.js, Node.js, SQL"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Preferred Companies</label>
          <Input
            value={preferredCompanies}
            onChange={(e) => setPreferredCompanies(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium">Excluded Companies</label>
          <Input
            value={excludedCompanies}
            onChange={(e) => setExcludedCompanies(e.target.value)}
          />
        </div>
      </Card>

      <Card className="space-y-4">
        <div>
          <label className="mb-2 block text-xs font-medium">Work Mode</label>
          <div className="flex flex-wrap gap-2">
            {["remote", "hybrid", "onsite"].map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={workModes.includes(m) ? "primary" : "outline"}
                onClick={() => toggleItem(workModes, setWorkModes, m)}
              >
                {m}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <label className="mb-2 block text-xs font-medium">Employment Type</label>
          <div className="flex flex-wrap gap-2">
            {["full-time", "part-time", "contract", "internship"].map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={employmentTypes.includes(t) ? "primary" : "outline"}
                onClick={() => toggleItem(employmentTypes, setEmploymentTypes, t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="space-y-2">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Clock className="h-4 w-4 text-indigo-600" />
          Local Discovery Scheduler
        </div>
        <select
          value={scheduleInterval}
          onChange={(e) => setScheduleInterval(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        >
          <option value="manual">Manual search only</option>
          <option value="6h">Every 6 hours</option>
          <option value="12h">Every 12 hours</option>
          <option value="daily">Daily</option>
        </select>
        <p className="text-xs text-slate-500">
          Note: Scheduled tasks run locally inside Node.js while the app is running and
          stop when your Windows computer or server is shut down. Recurring runs only
          discover &amp; match jobs; they never auto-submit applications.
        </p>
      </Card>
    </form>
  );
}
