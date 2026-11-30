"use client";

import { useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { ProfilePicks, RoleFilters } from "@/lib/roles/filters";
import { LOOSEN_COPY, loosenReport, type LoosenRow, type Reason } from "@/lib/roles/loosen";
import { loadLoosen } from "@/lib/roles/remote";

interface WhyFewProps {
  filters: RoleFilters;
  profile: ProfilePicks;
  total: number;
  withDb: WithDb;
  onChange: (next: RoleFilters) => void;
}

type Counts = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; rows: LoosenRow[] };

/** When few roles fit (lib/roles/loosen, user 2026-11-29): how many each filter holds back, the person's and the
 *  companies', with the overlap said; then one filter to loosen at a time, biggest gain first. The counts are asked
 *  for only here, so they never slow the list. Mounted again (a new key) whenever the filters change. */
export function WhyFew({ filters, profile, total, withDb, onChange }: WhyFewProps) {
  const [counts, setCounts] = useState<Counts>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    withDb(LOOSEN_COPY.failed, (db) => loadLoosen(db, filters, profile.levels)).then((result) => {
      if (live) setCounts(result.ok ? { kind: "ready", rows: result.value } : { kind: "failed", message: result.message });
    });
    return () => {
      live = false;
    };
    // Mounted afresh for each set of filters (the caller's key), so it reads them once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const report = counts.kind === "ready" ? loosenReport(counts.rows, total, filters, profile) : null;
  return (
    <section aria-labelledby="why-few" className="flex flex-col gap-3 border-2 border-ink bg-surface p-4">
      <div className="flex flex-col gap-1">
        <h2 id="why-few" className="text-item font-bold text-ink">{LOOSEN_COPY.title(total)}</h2>
        <p className="font-mono text-note text-muted">{LOOSEN_COPY.line}</p>
      </div>
      {counts.kind === "failed" && <p role="alert" className="text-secondary font-bold text-danger">{counts.message}</p>}
      {report && (report.yours.length > 0 || report.company.length > 0) && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {report.yours.length > 0 && <ReasonList id="why-yours" title={LOOSEN_COPY.yours} reasons={report.yours} />}
            {report.company.length > 0 && <ReasonList id="why-company" title={LOOSEN_COPY.company} reasons={report.company} />}
          </div>
          <p className="font-mono text-note text-muted">{LOOSEN_COPY.overlap}</p>
        </>
      )}
      {report && report.gains.length > 0 && (
        <div className="flex flex-col gap-2">
          <SectionHeading id="why-loosen" level="h3">{LOOSEN_COPY.loosen}</SectionHeading>
          <div role="group" aria-labelledby="why-loosen" className="flex flex-wrap gap-x-2 gap-y-3">
            {report.gains.map((gain) => (
              <Button key={gain.filter} variant="secondary" onClick={() => onChange(gain.without)}>
                {gain.label} · <span className="tabular-nums">+{gain.gain.toLocaleString("en-US")}</span>
              </Button>
            ))}
          </div>
          <p className="font-mono text-note text-muted">{LOOSEN_COPY.profileStays}</p>
        </div>
      )}
    </section>
  );
}

function ReasonList({ id, title, reasons }: { id: string; title: string; reasons: readonly Reason[] }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 id={id} className="font-mono text-note tracking-[0.06em] uppercase text-ink">{title}</h3>
      <ul aria-labelledby={id} className="flex flex-col">
        {reasons.map((reason) => (
          <li key={reason.filter} className="flex items-baseline justify-between gap-3 border-b border-hairline py-1 text-secondary text-ink last:border-b-0">
            <span className="min-w-0 break-words">{reason.label}</span>
            <span className="shrink-0 font-mono text-note text-muted tabular-nums">{LOOSEN_COPY.heldBack(reason.heldBack)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
