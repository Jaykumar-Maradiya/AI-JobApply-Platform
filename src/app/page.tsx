import Link from "next/link";
import { ArrowRight, CheckCircle2, Cpu, Shield, Sparkles } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold">
              JA
            </span>
            <span>JobApply Local AI</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
            ₹0 Forever • 100% Open-Source • Runs Locally on Windows
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
            AI-Powered Job Search & One-Click Application Platform
          </h1>
          <p className="mt-4 text-lg text-slate-600 dark:text-zinc-400">
            Upload your resume, analyze it locally with Ollama or built-in rule-based
            intelligence, discover real jobs from free public feeds, match with
            transparent 0–100 scoring, and prepare tailored resumes & cover letters
            without paying for any subscriptions or APIs.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Create Free Local Account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            >
              Sign in to Dashboard
            </Link>
          </div>
        </div>

        <div className="mt-16 grid gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <Cpu className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 font-semibold">Local AI + Fallback Mode</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
              Connects to your local Ollama instance or automatically falls back to
              fast keyword and rule-based matching so it always works offline.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 font-semibold">Permitted Free Job Sources</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
              Aggregates real listings from Remotive, Arbeitnow, RemoteOK, Greenhouse,
              Lever, and Ashby public APIs with strict policy compliance.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <Shield className="h-6 w-6 text-indigo-600" />
            <h2 className="mt-3 font-semibold">Zero Fabrications, Full Privacy</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
              Your resumes, SQLite database, and tailored documents stay on your
              Windows machine. Never invents skills or experience.
            </p>
          </div>
        </div>

        <div className="mt-12 rounded-xl border border-slate-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="font-semibold">Included End-to-End Workflows</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3 text-sm text-slate-600 dark:text-zinc-400">
            {[
              "PDF / DOCX / DOC Local Resume Parser",
              "0–100 Weighted Job Matching Engine",
              "FIND NEW JOBS & APPLY Workflow",
              "Truthful Tailored Resume & Cover Letter Builder",
              "Approval Queue & Idempotent Tracker",
              "CSV Export, Local Scheduler & Admin Panel",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
