import Link from "next/link";
import type { ReactNode } from "react";
import { roleHref } from "@/lib/company/constants";
import { ageLine } from "@/lib/cards/age";
import { familyLabel, JOBS_COLUMNS, MATCHES_COPY, placesLine } from "@/lib/matches/copy";
import type { Match } from "@/lib/matches/types";
import type { Signals } from "@/lib/signals/types";
import { SignalLine } from "@/components/roles/SignalLine";
import { buttonClass } from "@/components/ui/Button";
import { PRESSABLE, PRESSABLE_KEYS, PRESSABLE_LINK } from "@/components/ui/styles";

const TITLE = `break-words ${PRESSABLE_LINK}`;
const COLUMNS = JOBS_COLUMNS;

/** The Jobs table's columns (user, 2026-11-30, from a reference table, after the TA found unlabelled tiles hard to
 *  read): Role, Kind of work, Location, Pay, then the posting key. Shared by the header and every row so they line up.
 *  From md up it is a grid; on a phone each row stacks and every value carries its column's name. */
export const JOBS_GRID =
  "md:grid md:grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] md:items-center md:gap-x-4";

/** The column names over the rows. Hidden from screen readers: each cell already says its own column. */
export function JobsHeader() {
  return (
    <div aria-hidden="true" className={`hidden border-b border-hairline px-2 py-2 font-mono text-note uppercase text-muted ${JOBS_GRID}`}>
      <span>{COLUMNS.role}</span>
      <span>{COLUMNS.kind}</span>
      <span>{COLUMNS.location}</span>
      <span>{COLUMNS.pay}</span>
      <span className="sr-only">{MATCHES_COPY.posting}</span>
    </div>
  );
}

/** One value under its column: on a phone the column's name sits in front in small mono; from md up the header says
 *  it, and the name stays for screen readers only. */
function Cell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 md:block">
      <span className="w-24 shrink-0 whitespace-nowrap font-mono text-note uppercase text-muted md:sr-only">{name}</span>
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

const QUIET = "font-mono text-note text-muted";

/** Pay with the sentence it was read from (a key, as everywhere a judgment is shown); "Not stated" for a read posting
 *  that gives none; "Not read yet" for a posting Foothold has not read, so an empty cell never looks broken (user,
 *  2026-11-30). */
function payCell(signals: Signals | undefined): ReactNode {
  if (!signals || Object.keys(signals).length === 0) return <span className={QUIET}>{MATCHES_COPY.payNotRead}</span>;
  if (!signals.salary) return <span className={QUIET}>{MATCHES_COPY.payNotStated}</span>;
  return <div className={PRESSABLE_KEYS}><SignalLine signals={{ salary: signals.salary }} /></div>;
}

/** One role as a table row. The title opens the role's page in Foothold (or, for a Hacker News post with no company,
 *  the post itself); the company and the posting's age sit under it; the posting on the company's own site is the key
 *  at the end. Years, visa and the other facts are on the role's page. */
export function MatchRow({ match }: { match: Match }) {
  const sub = [match.companyName, ageLine(match.postedAt)].filter(Boolean).join(" · ");
  const pay = payCell(match.signals);
  return (
    <li className={`${PRESSABLE} flex min-w-0 flex-col gap-1.5 border-b border-hairline px-2 py-3 md:even:bg-surface ${JOBS_GRID}`}>
      <div className="min-w-0">
        <h3 className="text-item font-bold tracking-[-0.01em]">
          {match.companyId === null ? (
            <a href={match.url} target="_blank" rel="noopener noreferrer" data-whole className={TITLE}>
              {match.title}<span aria-hidden="true" className="font-normal text-muted"> ↗</span><span className="sr-only"> {MATCHES_COPY.newTab}</span>
            </a>
          ) : (
            <Link href={roleHref(match.id)} data-whole className={TITLE}>{match.title}</Link>
          )}
        </h3>
        {sub && <p className="font-mono text-note break-words text-muted">{sub}</p>}
      </div>
      <Cell name={COLUMNS.kind}><span className="font-mono text-note text-ink">{familyLabel(match.family)}</span></Cell>
      <Cell name={COLUMNS.location}><span className="text-secondary text-ink">{placesLine(match.locations)}</span></Cell>
      <Cell name={COLUMNS.pay}>{pay}</Cell>
      <a href={match.url} target="_blank" rel="noopener noreferrer"
        className={buttonClass({ variant: "secondary", className: `${PRESSABLE_KEYS} self-start whitespace-nowrap md:self-center` })}>
        {MATCHES_COPY.posting} ↗<span className="sr-only"> {MATCHES_COPY.newTab}</span>
      </a>
    </li>
  );
}
