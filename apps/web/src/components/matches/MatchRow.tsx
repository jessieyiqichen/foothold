import Link from "next/link";
import { roleHref } from "@/lib/company/constants";
import { MATCHES_COPY, placesLine, postedLine } from "@/lib/matches/copy";
import type { Match } from "@/lib/matches/types";
import { SignalLine } from "@/components/roles/SignalLine";
import { LINK, PRESSABLE, PRESSABLE_KEYS, PRESSABLE_LINK } from "@/components/ui/styles";

const TITLE = `break-words ${PRESSABLE_LINK}`;

/** One role, straight and dense like a ranking row on Builder's Board: no tape, no tilt. The title, in the grotesk,
 *  opens the company's page with this role chosen (user, 2026-11-21); the posting itself is a quiet link in the meta line. One mono meta line. */
/** No labels beside the role any more (user, 2026-11-30, after the TA found them hard to read): first the shared skills
 *  ("Why this is here"), then the kind-of-work and level tiles. The Kind and Level filters still sort by them, and the
 *  role's page says why it fits. */
export function MatchRow({ match }: { match: Match }) {
  const details = [match.companyName, placesLine(match.locations), postedLine(match.postedAt)].filter(Boolean).join(" · ");
  return (
    <li className={`${PRESSABLE} flex min-w-0 flex-col gap-1.5 border-b border-hairline py-3.5 last:border-b-0`}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-item font-bold tracking-[-0.01em]">
          {match.companyId === null ? (
            // No company page to open (some Hacker News posts): the title opens the post itself
            <a href={match.url} target="_blank" rel="noopener noreferrer" data-whole className={TITLE}>
              {match.title}<span aria-hidden="true" className="font-normal text-muted"> ↗</span><span className="sr-only"> {MATCHES_COPY.newTab}</span>
            </a>
          ) : (
            <Link href={roleHref(match.id)} data-whole className={TITLE}>{match.title}</Link>
          )}
        </h3>
        <SignalLine signals={match.signals} />
        <p className="font-mono text-note break-words text-muted">
          {details}
          {details && " · "}
          <a href={match.url} target="_blank" rel="noopener noreferrer" className={`${PRESSABLE_KEYS} whitespace-nowrap ${LINK}`}>
            {MATCHES_COPY.posting} ↗<span className="sr-only"> {MATCHES_COPY.newTab}</span>
          </a>
      </p>
      </div>
    </li>
  );
}
