"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useSessionDb } from "@/components/auth/useSessionDb";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS } from "@/components/ui/styles";
import { ALUMNI_FIRST_DAY } from "@/lib/alumni/copy";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { companyFromQuery } from "@/lib/connections/lists";
import { closeOne, isSearched, openForSearch, openOne, startSearch, tilesFromFound, tilesFromRows, togglePick, type Opened, type Tile } from "@/lib/connections/tiles";
import { CompanyTiles } from "./CompanyTiles";
import { ConnectionsSignedOut } from "./ConnectionsSignedOut";
import { OpenedCompany } from "./OpenedCompany";
import { PickBar } from "./PickBar";
import { useCompanyPages } from "./useCompanyPages";
import { useCompanySearch, type SearchState } from "./useCompanySearch";
import { useSearchesLeft, type Budget } from "./useSearchesLeft";
import { useTracked } from "./useTracked";

const FIELD = "min-h-11 w-full max-w-xl border-2 border-ink bg-surface px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-focus";

/** Connections (`/connections`, user 2026-12-01, layout A), signed in: many companies as tiles, the person's best fits
 *  first, or the ones a name search finds. The person presses tiles to pick them, as many as they have alumni searches
 *  left today, then Find alumni opens each above the tiles with its search running. A Tracker card's Find people
 *  (`?company=`) opens its company there too, with its contacts and the alumni search on a key, so nothing is spent
 *  until the person asks. The Tracker keeps the stages; a tile only names a tracked company's stage. */
export function ConnectionsScreen() {
  const { isLoaded, userId, withDb } = useSessionDb();
  const signedIn = isLoaded && userId !== null;
  const stages = useTracked(withDb, signedIn);
  const pages = useCompanyPages(withDb, signedIn);
  const search = useCompanySearch(withDb, signedIn);
  const { budget, spend } = useSearchesLeft(withDb, signedIn);
  const fromAddress = companyFromQuery(useSearchParams().get("company"));
  const [opened, setOpened] = useState<Opened[]>(() => (fromAddress === null ? [] : openOne([], fromAddress)));
  const [picked, setPicked] = useState<Tile[]>([]);
  const [full, setFull] = useState(false);
  const openedArea = useRef<HTMLElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);

  const room = roomFor(budget);
  const press = (tile: Tile) => {
    const next = togglePick(picked, tile, room);
    setPicked(next.picked);
    setFull(next.full);
  };
  const find = () => {
    setOpened((now) => openForSearch(now, picked));
    spend(picked.length);
    setPicked([]);
    setFull(false);
    // The cards open above the tiles: take the person there once they are drawn
    requestAnimationFrame(() => openedArea.current?.focus());
  };

  // The server saw a session the browser no longer has (signed out in another tab): say what the page is, as signed out
  if (isLoaded && userId === null) return <ConnectionsSignedOut />;
  const pickedIds = new Set(picked.map((p) => p.companyId));
  const searchedIds = new Set(opened.filter((o) => isSearched(opened, o.companyId)).map((o) => o.companyId));
  // A closed card takes its focused Close key with it: focus goes back to the search box, at the top of the page
  const close = (companyId: number) => {
    setOpened((now) => closeOne(now, companyId));
    searchBox.current?.focus();
  };
  const lookedFor = (companyId: number) => {
    setOpened((now) => startSearch(now, companyId));
    spend(1);
  };
  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader title={CONNECTIONS_COPY.title} intro={CONNECTIONS_COPY.intro} back={null} />
      <input ref={searchBox} type="search" value={search.typed} maxLength={100} aria-label={CONNECTIONS_COPY.searchLabel} placeholder={CONNECTIONS_COPY.searchPlaceholder}
        onChange={(e) => search.type(e.target.value)} className={FIELD} />
      {/* Opened only once the session is there: read before it, fh_company is asked as a signed-out visitor and refused */}
      {signedIn && opened.length > 0 && (
        <section ref={openedArea} tabIndex={-1} aria-labelledby="connections-opened" className={`flex scroll-mt-8 flex-col gap-3 ${FOCUS}`}>
          <SectionHeading id="connections-opened">{CONNECTIONS_COPY.openedTitle}</SectionHeading>
          <ul className="flex flex-col gap-4">
            {opened.map((o) => (
              <OpenedCompany key={o.companyId} withDb={withDb} companyId={o.companyId} searchNow={o.search}
                onSearch={() => lookedFor(o.companyId)} onClose={() => close(o.companyId)} />
            ))}
          </ul>
        </section>
      )}
      {search.search.kind !== "idle" ? (
        <Found state={search.search} stages={stages} pickedIds={pickedIds} searchedIds={searchedIds} onPress={press} onRetry={search.retry} />
      ) : pages.state.kind === "loading" ? <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.loading}</p>
        : pages.state.kind === "failed" ? <Problem message={pages.state.message} onRetry={pages.retry} />
        : (
          <CompanyTiles heading={CONNECTIONS_COPY.counted(CONNECTIONS_COPY.allTitle, pages.state.total)} tiles={tilesFromRows(pages.state.rows, stages)}
            pickedIds={pickedIds} searchedIds={searchedIds} onPress={press}
            more={pages.state.rows.length < pages.state.total ? { loading: pages.state.more === "loading", failed: pages.state.more === "failed", onPress: () => void pages.showMore() } : null} />
        )}
      <PickBar picked={picked.length} budgetLine={budgetLine(budget)} notice={notice(budget, full, room)} onFind={find} onClear={() => { setPicked([]); setFull(false); }} />
    </div>
  );
}

/** How many companies may be picked: none until the number is known (or with no resume, where the route refuses);
 *  when it could not be read, the smaller first-day allowance, so nobody is offered more than the route allows. */
function roomFor(budget: Budget): number {
  if (budget.kind === "known") return budget.left;
  return budget.kind === "failed" ? ALUMNI_FIRST_DAY : 0;
}

function budgetLine(budget: Budget): string {
  if (budget.kind === "known") return CONNECTIONS_COPY.left(budget.left);
  return budget.kind === "reading" ? CONNECTIONS_COPY.leftReading : CONNECTIONS_COPY.leftUnknown;
}

/** What the bar says under its line: no resume yet, always; a press past the limit, once it happens. */
function notice(budget: Budget, full: boolean, room: number): string | null {
  if (budget.kind === "no_profile") return CONNECTIONS_COPY.noProfile;
  if (!full) return null;
  return budget.kind === "reading" ? CONNECTIONS_COPY.leftReading : CONNECTIONS_COPY.full(room);
}

/** The tiles while a name is typed: what the search found, or where it is. */
function Found({ state, stages, pickedIds, searchedIds, onPress, onRetry }: {
  state: SearchState; stages: ReadonlyMap<number, string>; pickedIds: ReadonlySet<number>; searchedIds: ReadonlySet<number>; onPress: (tile: Tile) => void; onRetry: () => void;
}) {
  if (state.kind === "searching") return <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.searching}</p>;
  if (state.kind === "failed") return <Problem message={state.message} onRetry={onRetry} />;
  if (state.kind !== "ready") return null;
  if (state.rows.length === 0) return <p role="status" className="text-body text-ink">{CONNECTIONS_COPY.noMatch}</p>;
  return <CompanyTiles heading={CONNECTIONS_COPY.foundTitle} tiles={tilesFromFound(state.rows, stages)} pickedIds={pickedIds} searchedIds={searchedIds} onPress={onPress} more={null} />;
}

function Problem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-danger">{message}</p>
      <Button variant="secondary" onClick={onRetry}>{CONNECTIONS_COPY.tryAgain}</Button>
    </div>
  );
}
