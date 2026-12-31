"use client";

import React, { useState } from "react";
import { ExternalLink, Globe } from "lucide-react";
import { PORTAL_DIRECTORY, PortalDirectoryEntry } from "@/lib/jobs/directory";
import { Button, Card, Input } from "@/components/ui/primitives";

const CATEGORIES: Array<PortalDirectoryEntry["category"]> = [
  "India Job Portals",
  "India Govt & PSU",
  "Top Tech & IT Companies",
  "Startups, Remote & Niche",
];

export function PortalDirectoryCard({ keyword = "Software Developer" }: { keyword?: string }) {
  const [activeCat, setActiveCat] = useState<PortalDirectoryEntry["category"]>(
    "India Job Portals"
  );
  const [filter, setFilter] = useState("");

  const items = PORTAL_DIRECTORY.filter(
    (p) =>
      p.category === activeCat &&
      (!filter.trim() ||
        p.name.toLowerCase().includes(filter.toLowerCase()) ||
        p.description.toLowerCase().includes(filter.toLowerCase()))
  );

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Globe className="h-4 w-4 text-indigo-600" />
            All Connected India, Govt, Company &amp; Niche Portals ({PORTAL_DIRECTORY.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Live public APIs (Remotive, Arbeitnow, RemoteOK, Himalayas, We Work Remotely,
            Greenhouse, Lever) are searched automatically. Portals without free public APIs
            open directly below for compliant manual discovery &amp; import.
          </p>
        </div>
        <Input
          className="sm:w-56"
          placeholder="Search portals..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <Button
            key={cat}
            size="sm"
            variant={activeCat === cat ? "primary" : "outline"}
            onClick={() => setActiveCat(cat)}
          >
            {cat}
          </Button>
        ))}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((p) => {
          const href = p.buildSearchUrl ? p.buildSearchUrl(keyword) : p.url;
          return (
            <a
              key={p.key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs hover:border-indigo-300 hover:bg-slate-50/70 dark:border-zinc-800 dark:hover:bg-zinc-900"
            >
              <div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  {p.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  {p.description}
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
            </a>
          );
        })}
      </div>
    </Card>
  );
}
