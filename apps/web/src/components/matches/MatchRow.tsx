import Link from "next/link";
import type { MouseEvent } from "react";
import { roleHref } from "@/lib/company/constants";
import { cardLines } from "@/lib/matches/card";
import { MATCHES_COPY } from "@/lib/matches/copy";
import type { Match } from "@/lib/matches/types";
import { PRESSABLE, PRESSABLE_LINK } from "@/components/ui/styles";

const TITLE = `break-words ${PRESSABLE_LINK}`;
const META = "font-mono text-note break-words text-muted";

/** One role in the Jobs list as four short lines: title, company, place and kind of work, pay and age (user,
 *  2026-11-30, a list beside the chosen role, after Simplify). The whole card opens the role: on a phone its own page;
 *  on a wide screen `onSelect` shows it beside the list instead, keeping the address so a new tab still works. A Hacker
 *  News post with no company opens the post itself. */
export function MatchRow({ match, selected = false, onSelect }: { match: Match; selected?: boolean; onSelect?: (id: string) => void }) {
  const lines = cardLines(match);
  const choose = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onSelect(match.id);
  };
  return (
    <li className={`${PRESSABLE} flex min-w-0 flex-col gap-0.5 border-b border-l-4 border-b-hairline px-3 py-3 ${selected ? "border-l-ink bg-wash" : "border-l-transparent hover:bg-wash"}`}>
      <h3 className="text-item font-bold tracking-[-0.01em]">
        {match.companyId === null ? (
          <a href={match.url} target="_blank" rel="noopener noreferrer" data-whole className={TITLE}>
            {match.title}<span aria-hidden="true" className="font-normal text-muted"> ↗</span><span className="sr-only"> {MATCHES_COPY.newTab}</span>
          </a>
        ) : (
          <Link href={roleHref(match.id)} onClick={choose} aria-current={selected ? "true" : undefined} data-whole className={TITLE}>{match.title}</Link>
        )}
      </h3>
      {lines.company && <p className="text-secondary break-words text-ink">{lines.company}</p>}
      <p className={META}>{lines.where}</p>
      {lines.pay && <p className={META}>{lines.pay}</p>}
    </li>
  );
}
