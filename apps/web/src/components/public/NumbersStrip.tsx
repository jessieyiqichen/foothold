"use client";

import { useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { PUBLIC_COPY } from "@/lib/public/copy";
import { loadStats, type Stats } from "@/lib/public/remote";
import { consumeServed } from "@/lib/public/snapshot";

/** The live numbers on the signed-out Jobs page (borrowed from fastaijobs, user 2026-11-21): open roles, added this
 *  week, companies hiring. If they don't load, a quiet line says so and the list below still shows. */
export function NumbersStrip({ withDb, initial = null }: { withDb: WithDb; initial?: Stats | null }) {
  const [stats, setStats] = useState<Stats | "failed" | null>(initial);
  // The server's cached numbers (lib/public/cached.ts) count only when the strip first shows; a later page with a filter
  // brings none, and must not make the strip read them again (review, 2026-11-30)
  const served = useRef(initial !== null);
  useEffect(() => {
    if (consumeServed(served)) return;
    let live = true;
    withDb(PUBLIC_COPY.statsFailed, loadStats).then((r) => {
      if (live) setStats(r.ok ? r.value : "failed");
    });
    return () => {
      live = false;
    };
  }, [withDb]);

  if (stats === "failed") return <p className="font-mono text-note text-muted">{PUBLIC_COPY.statsFailed}</p>;
  const cells: [number | null, string, string][] = [
    [stats?.openRoles ?? null, PUBLIC_COPY.openRoles, "bg-surface"],
    [stats?.addedWeek ?? null, PUBLIC_COPY.addedWeek, "bg-tile-mustard"],
    [stats?.hiringCompanies ?? null, PUBLIC_COPY.hiringCompanies, "bg-wash"],
  ];
  return (
    <div role="group" aria-label="Live numbers" className="grid grid-cols-3 border-2 border-ink">
      {cells.map(([n, label, tone], i) => (
        <div key={label} className={`flex flex-col gap-1 px-3 py-3 sm:px-5 ${tone} ${i > 0 ? "border-l-2 border-ink" : ""}`}>
          <p className="text-title leading-none font-black tracking-[-0.03em] text-ink tabular-nums">{n === null ? "–" : n.toLocaleString("en-US")}</p>
          <p className="font-mono text-note leading-4 text-ink">{label}</p>
        </div>
      ))}
    </div>
  );
}
