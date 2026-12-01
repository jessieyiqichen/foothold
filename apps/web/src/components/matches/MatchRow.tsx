import Link from "next/link";
import type { MouseEvent } from "react";
import { roleHref } from "@/lib/company/constants";
import { cardLines } from "@/lib/matches/card";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { saveLabel, type SaveState } from "@/lib/matches/save";
import type { Match } from "@/lib/matches/types";
import { Button } from "@/components/ui/Button";
import { PRESSABLE, PRESSABLE_KEYS, PRESSABLE_LINK } from "@/components/ui/styles";

const TITLE = `break-words ${PRESSABLE_LINK}`;
const META = "font-mono text-note break-words text-muted";

/** One role in the Jobs list as four short lines: title, company, place and kind of work, pay and age (user,
 *  2026-11-30, a list beside the chosen role, after Simplify). The whole card opens the role: on a phone its own page;
 *  on a wide screen `onSelect` shows it beside the list instead, keeping the address so a new tab still works. A Hacker
 *  News post with no company opens the post itself. Signed in, a Save key sits beside the title (user, 2026-12-01: "job的卡片
 *  没有可以save的"): it puts the role's company in the Tracker, and says Saved once it is there. */
export function MatchRow({ match, selected = false, onSelect, save }: {
  match: Match; selected?: boolean; onSelect?: (id: string) => void; save?: { state: SaveState; onSave: () => void };
}) {
  const lines = cardLines(match);
  const choose = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onSelect(match.id);
  };
  return (
    <li className={`${PRESSABLE} flex min-w-0 flex-col gap-0.5 border-b border-l-8 border-b-hairline py-3 pr-3 pl-2 ${selected ? "border-l-primary bg-wash" : "border-l-transparent hover:bg-wash"}`}>
      <div className="flex items-start justify-between gap-2">
      <h3 className="min-w-0 text-item font-bold tracking-[-0.01em]">
        {match.companyId === null ? (
          <a href={match.url} target="_blank" rel="noopener noreferrer" data-whole className={TITLE}>
            {match.title}<span aria-hidden="true" className="font-normal text-muted"> ↗</span><span className="sr-only"> {MATCHES_COPY.newTab}</span>
          </a>
        ) : (
          <Link href={roleHref(match.id)} onClick={choose} aria-current={selected ? "true" : undefined} data-whole className={TITLE}>{match.title}</Link>
        )}
      </h3>
      {save && match.companyId !== null && save.state !== "none" && (
        <Button
          variant={save.state === "saved" ? "chosen" : "secondary"}
          className={`${PRESSABLE_KEYS} min-h-8 shrink-0 px-2 text-note`}
          // Not disabled while saving or saved, so keyboard focus stays on the key; a second press does nothing
          onClick={() => { if (save.state === "save" || save.state === "failed") save.onSave(); }}
          aria-disabled={save.state === "saving" || save.state === "saved"}
          aria-pressed={save.state === "saved"}
        >
          <span aria-live="polite">{saveLabel(save.state)}</span><span className="sr-only"> {match.title}</span>
        </Button>
      )}
      </div>
      {lines.company && <p className="text-secondary break-words text-ink">{lines.company}</p>}
      <p className={META}>{lines.where}</p>
      {lines.pay && <p className={META}>{lines.pay}</p>}
    </li>
  );
}
