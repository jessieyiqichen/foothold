"use client";

import { useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS } from "@/components/ui/styles";
import type { CompanyRow } from "@/lib/companies/types";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { ConnectionCard } from "./ConnectionCard";
import { useCompanySearch } from "./useCompanySearch";

const FIELD = "min-h-11 w-full border-2 border-ink bg-surface px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-focus";

/** At the top of Connections (user, 2026-12-01): any company by name. The names show as rows under the box; picking
 *  one closes the rows and shows its card, with the same contacts as the cards below. Typing again opens the rows. */
export function CompanySearch({ withDb, enabled }: { withDb: WithDb; enabled: boolean }) {
  const { typed, setTyped, search, pick, choose } = useCompanySearch(withDb, enabled);
  const [listOpen, setListOpen] = useState(true);
  const picked = useRef<HTMLDivElement>(null);
  // Focus follows the pick to its card, as the rows it came from close
  useEffect(() => {
    if (pick.kind === "ready" || pick.kind === "failed") picked.current?.focus();
  }, [pick]);
  const onPick = (row: CompanyRow) => {
    setListOpen(false);
    void choose(row);
  };
  return (
    <section aria-labelledby="connections-search" className="flex flex-col gap-3">
      <SectionHeading id="connections-search">{CONNECTIONS_COPY.searchTitle}</SectionHeading>
      <input type="search" value={typed} maxLength={100} aria-label={CONNECTIONS_COPY.searchLabel} placeholder={CONNECTIONS_COPY.searchPlaceholder}
        onChange={(e) => { setTyped(e.target.value); setListOpen(true); }} className={`${FIELD} max-w-xl`} />
      {listOpen && <Results state={search} onPick={onPick} />}
      <div ref={picked} tabIndex={-1} className={`flex flex-col gap-2 ${FOCUS}`}>
        {pick.kind === "opening" && <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.opening}</p>}
        {pick.kind === "failed" && <p role="alert" className="font-bold text-danger">{pick.message}</p>}
        {pick.kind === "ready" && <ul><ConnectionCard key={pick.company.card.companyId} company={pick.company} /></ul>}
      </div>
    </section>
  );
}

function Results({ state, onPick }: { state: ReturnType<typeof useCompanySearch>["search"]; onPick: (row: CompanyRow) => void }) {
  if (state.kind === "idle") return null;
  if (state.kind === "searching") return <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.searching}</p>;
  if (state.kind === "failed") return <p role="alert" className="font-bold text-danger">{state.message}</p>;
  if (state.rows.length === 0) return <p role="status" className="text-body text-ink">{CONNECTIONS_COPY.noMatch}</p>;
  return (
    <ul aria-label={CONNECTIONS_COPY.searchTitle} className="flex max-w-xl flex-col border-2 border-ink bg-surface">
      {state.rows.map((row) => (
        <li key={row.companyId} className="border-t border-hairline first:border-t-0">
          <button type="button" onClick={() => onPick(row)} className={`flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-wash ${FOCUS}`}>
            <span className="text-body font-bold text-ink">{row.name}</span>
            {row.oneLiner && <span className="line-clamp-1 text-secondary text-muted">{row.oneLiner}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
