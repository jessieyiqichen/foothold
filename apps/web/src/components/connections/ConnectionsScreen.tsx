"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useSessionDb } from "@/components/auth/useSessionDb";
import { useFillHeight } from "@/components/matches/useFillHeight";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { ALUMNI_FIRST_DAY } from "@/lib/alumni/copy";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { companyFromQuery } from "@/lib/connections/lists";
import { closeOne, openForSearch, pickedElsewhere, tileFromTracked, tilesFromFound, tilesFromRows, togglePick, type Tile } from "@/lib/connections/tiles";
import { CompanyTiles } from "./CompanyTiles";
import { ConnectionsSignedOut } from "./ConnectionsSignedOut";
import { OpenedCompany } from "./OpenedCompany";
import { PickBar } from "./PickBar";
import { useCompanyPages } from "./useCompanyPages";
import { useCompanySearch, type SearchState } from "./useCompanySearch";
import { useSearchesLeft, type Budget } from "./useSearchesLeft";
import { useTracked } from "./useTracked";
import { ResultsPane, ResultsSheet } from "./Results";
import { useDesktop } from "@/lib/useDesktop";

const FIELD = "min-h-11 w-full max-w-xl border-2 border-ink bg-surface px-3 text-body text-ink focus-visible:outline-3 focus-visible:outline-focus";

/** Connections (`/connections`, user 2026-12-01): many companies as poster cards on the left, the person's best fits
 *  first, or the ones a name search finds; the person picks cards, as many as they have alumni searches left today,
 *  and Find alumni shows who they could write to at each on the right (a sheet on a phone). That key is the only way a
 *  search starts (user: "两边都有find alumni，这不是有重复吗"). A Tracker card's Find people (`?company=`) arrives with
 *  that company already picked, on top of the list, and nothing is spent until the person presses Find alumni. */
export function ConnectionsScreen() {
  const { isLoaded, userId, withDb } = useSessionDb();
  const signedIn = isLoaded && userId !== null;
  const tracked = useTracked(withDb, signedIn);
  const stages = tracked.stages;
  const pages = useCompanyPages(withDb, signedIn);
  const search = useCompanySearch(withDb, signedIn);
  const { budget, spend } = useSearchesLeft(withDb, signedIn);
  const fromAddress = companyFromQuery(useSearchParams().get("company"));
  const [opened, setOpened] = useState<number[]>([]);
  const [picked, setPicked] = useState<Tile[]>([]);
  // The company Find people brought is picked until the person unpicks it, clears, or searches it
  const [addressOff, setAddressOff] = useState(false);
  const [full, setFull] = useState(false);
  const resultsPane = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  // Split view from `lg`, as Jobs: the companies on the left and the results on the right, each scrolling on its own
  // in a frame that fills the window; on a phone the results open in a sheet
  const desktop = useDesktop();
  const height = useFillHeight(frame, desktop);
  const [sheetOpen, setSheetOpen] = useState(false);

  const room = roomFor(budget);
  const addressCard = fromAddress === null ? undefined : tracked.saved?.find((card) => card.companyId === fromAddress);
  const addressTile = addressCard ? tileFromTracked(addressCard, stages.get(addressCard.companyId) ?? null) : null;
  const addressPicked = addressTile !== null && !addressOff && !opened.includes(addressTile.companyId)
    && !picked.some((p) => p.companyId === addressTile.companyId) && (budget.kind === "reading" || room > picked.length);
  const allPicked = addressPicked && addressTile ? [addressTile, ...picked] : picked;

  const press = (tile: Tile) => {
    if (addressPicked && tile.companyId === addressTile?.companyId) {
      setAddressOff(true);
      setFull(false);
      return;
    }
    const next = togglePick(picked, tile, room - (addressPicked ? 1 : 0));
    setPicked(next.picked);
    setFull(next.full);
  };
  const clear = () => {
    setPicked([]);
    setAddressOff(true);
    setFull(false);
  };
  const find = () => {
    setOpened((now) => openForSearch(now, allPicked));
    spend(allPicked.length);
    clear();
    // Take the person to the results: the right-hand column, or the sheet on a phone
    if (desktop) requestAnimationFrame(() => resultsPane.current?.focus());
    else setSheetOpen(true);
  };

  // The server saw a session the browser no longer has (signed out in another tab): say what the page is, as signed out
  if (isLoaded && userId === null) return <ConnectionsSignedOut />;
  const pickedIds = new Set(allPicked.map((p) => p.companyId));
  const searchedIds = new Set(opened);
  // A closed card takes its focused Close key with it: focus goes to the results' column (the sheet keeps its own)
  const close = (companyId: number) => {
    setOpened((now) => closeOne(now, companyId));
    if (desktop) resultsPane.current?.focus();
  };

  // Opened only once the session is there: read before it, fh_company is asked as a signed-out visitor and refused
  const results = signedIn && opened.length > 0 && (
    <ul className="flex flex-col gap-4">
      {opened.map((id) => <OpenedCompany key={id} withDb={withDb} companyId={id} onClose={() => close(id)} />)}
    </ul>
  );
  const shownTiles = search.search.kind === "ready" ? tilesFromFound(search.search.rows, stages)
    : search.search.kind === "idle" && pages.state.kind === "ready" ? tilesFromRows(pages.state.rows, stages) : [];
  const pinned = pickedElsewhere(allPicked, shownTiles);
  const picker = (
    <div className="flex flex-col gap-5">
      <input type="search" value={search.typed} maxLength={100} aria-label={CONNECTIONS_COPY.searchLabel} placeholder={CONNECTIONS_COPY.searchPlaceholder}
        onChange={(e) => search.type(e.target.value)} className={FIELD} />
      {pinned.length > 0 && <CompanyTiles heading={CONNECTIONS_COPY.pickedTitle} tiles={pinned} pickedIds={pickedIds} searchedIds={searchedIds} onPress={press} more={null} />}
      {search.search.kind !== "idle" ? (
        <Found state={search.search} stages={stages} pickedIds={pickedIds} searchedIds={searchedIds} onPress={press} onRetry={search.retry} />
      ) : pages.state.kind === "loading" ? <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.loading}</p>
        : pages.state.kind === "failed" ? <Problem message={pages.state.message} onRetry={pages.retry} />
        : (
          <CompanyTiles heading={CONNECTIONS_COPY.counted(CONNECTIONS_COPY.allTitle, pages.state.total)} tiles={shownTiles}
            pickedIds={pickedIds} searchedIds={searchedIds} onPress={press}
            more={pages.state.rows.length < pages.state.total ? { loading: pages.state.more === "loading", failed: pages.state.more === "failed", onPress: () => void pages.showMore() } : null} />
        )}
    </div>
  );
  const bar = (phone: boolean) => (
    <PickBar picked={allPicked.length} budgetLine={budgetLine(budget)} notice={notice(budget, full, room)} onFind={find}
      onClear={clear} phone={phone ? { results: opened.length, onOpen: () => setSheetOpen(true) } : null} />
  );

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader title={CONNECTIONS_COPY.title} intro={CONNECTIONS_COPY.intro} back={null} shape="half" tile="green" />
      {desktop ? (
        <div ref={frame} style={height ? { height } : undefined} className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-6">
          <div className="flex min-h-0 min-w-0 flex-col border-2 border-ink bg-page">
            {/* Room on every side for a card's lift and hard shadow inside the scrolling column */}
            <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pr-4">{picker}</div>
            {bar(false)}
          </div>
          <ResultsPane ref={resultsPane} count={opened.length}>{results}</ResultsPane>
        </div>
      ) : (
        <>
          {picker}
          {bar(true)}
          <ResultsSheet open={sheetOpen && opened.length > 0} count={opened.length} onClose={() => setSheetOpen(false)}>{results}</ResultsSheet>
        </>
      )}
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
