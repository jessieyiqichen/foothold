"use client";

import { useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS } from "@/components/ui/styles";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import type { FoundCompany } from "@/lib/connections/search";
import { ConnectionCard } from "./ConnectionCard";
import { useCompanySearch, type SearchState } from "./useCompanySearch";

const FIELD = "min-h-11 w-full max-w-xl border-2 border-ink bg-surface px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-focus";

/** At the top of Connections (user, 2026-12-01): any company by name. The names show as rows under the box; picking
 *  one closes the rows and shows its card, with the same contacts as the cards below. Typing again opens the rows. */
export function CompanySearch({ withDb, enabled }: { withDb: WithDb; enabled: boolean }) {
  const { typed, type, search, retrySearch, pick, choose } = useCompanySearch(withDb, enabled);
  const [listOpen, setListOpen] = useState(true);
  const picked = useRef<HTMLDivElement>(null);
  // The pressed row goes away with the list, so focus moves to where its card is coming, at once and only then: an
  // answer that lands later never takes focus from the box (review, 2026-12-01)
  const onPick = (row: FoundCompany) => {
    setListOpen(false);
    picked.current?.focus();
    void choose(row);
  };
  // The key goes away while the company opens, so focus stays on the area it is in (review, 2026-12-01)
  const onRetryPick = (row: FoundCompany | null) => {
    if (!row) return;
    picked.current?.focus();
    void choose(row);
  };
  return (
    <section aria-labelledby="connections-search" className="flex flex-col gap-3">
      <SectionHeading id="connections-search">{CONNECTIONS_COPY.searchTitle}</SectionHeading>
      <input type="search" value={typed} maxLength={100} aria-label={CONNECTIONS_COPY.searchLabel} placeholder={CONNECTIONS_COPY.searchPlaceholder}
        onChange={(e) => { type(e.target.value); setListOpen(true); }} className={FIELD} />
      {listOpen && <Results state={search} onPick={onPick} onRetry={retrySearch} />}
      <div ref={picked} tabIndex={-1} aria-label={pick.kind === "ready" ? pick.company.card.name : undefined} className={`flex flex-col gap-2 ${FOCUS}`}>
        {pick.kind === "opening" && <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.opening}</p>}
        {pick.kind === "failed" && (
          <div className="flex flex-col items-start gap-3">
            <p role="alert" className="font-bold text-danger">{pick.message}</p>
            {pick.row && <Button variant="secondary" onClick={() => onRetryPick(pick.row)}>{CONNECTIONS_COPY.tryAgain}</Button>}
          </div>
        )}
        {pick.kind === "ready" && <ul><ConnectionCard key={pick.company.card.companyId} company={pick.company} /></ul>}
      </div>
    </section>
  );
}

/** The names found, as rows with a hairline between them (docs/design-system.md §4); a row's name is ink and turns
 *  cobalt under the pointer (§2). How many were found is said to a screen reader as they arrive. */
function Results({ state, onPick, onRetry }: { state: SearchState; onPick: (row: FoundCompany) => void; onRetry: () => void }) {
  if (state.kind === "idle") return null;
  if (state.kind === "searching") return <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.searching}</p>;
  if (state.kind === "failed") return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-danger">{state.message}</p>
      <Button variant="secondary" onClick={onRetry}>{CONNECTIONS_COPY.tryAgain}</Button>
    </div>
  );
  if (state.rows.length === 0) return <p role="status" className="text-body text-ink">{CONNECTIONS_COPY.noMatch}</p>;
  return (
    <>
      <p role="status" className="sr-only">{CONNECTIONS_COPY.found(state.rows.length)}</p>
      <ul aria-label={CONNECTIONS_COPY.searchTitle} className="flex max-w-xl flex-col">
        {state.rows.map((row) => (
          <li key={row.companyId} className="border-b border-hairline">
            <button type="button" onClick={() => onPick(row)} className={`group flex w-full flex-col items-start gap-0.5 py-2.5 text-left ${FOCUS}`}>
              <span className="text-item font-bold text-ink group-hover:text-link">{row.name}</span>
              {row.oneLiner && <span className="line-clamp-1 text-secondary text-muted">{row.oneLiner}</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
