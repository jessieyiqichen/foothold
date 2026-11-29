"use client";

import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { requestAlumni } from "@/lib/alumni/client";
import { ALUMNI_COPY } from "@/lib/alumni/copy";
import type { AlumniFound } from "@/lib/alumni/handle";
import type { Person } from "@/lib/alumni/parse";
import { searchName } from "@/lib/alumni/query";
import { LINK_SMALL } from "@/components/ui/styles";

/** People a group shows before "Show N more" (user, 2026-11-29, option A) */
const SHOWN = 3;

type Answer = { kind: "failed"; message: string } | { kind: "ready"; found: AlumniFound };

interface WhoToWriteProps {
  companyId: number;
  companyName: string;
  family: string | null;
  /** 0 until the person starts their first message; then the search runs (once per company while the tab is open) */
  ask: number;
  /** Told whether anyone was found, so the card does not also say "none found" below (user, 2026-11-29) */
  onFound?: (found: boolean) => void;
}

/** "Who to write to" beside the draft (user, 2026-11-29, option C): searched when the person starts their first
 *  message, once per company while the tab is open. Alumni from their schools first; when there are none, people on
 *  the role's team, said to be not alumni. Every name is a web search result, said to be unchecked. */
export function WhoToWrite({ companyId, companyName, family, ask, onFound }: WhoToWriteProps) {
  const [retry, setRetry] = useState(0);
  const [answer, setAnswer] = useState<{ key: string; value: Answer } | null>(null);
  const key = `${companyId}:${ask}:${retry}`;

  useEffect(() => {
    if (ask === 0) return;
    let live = true;
    requestAlumni(companyId, family).then((result) => {
      if (!live) return;
      setAnswer({ key, value: result.ok ? { kind: "ready", found: result.value } : { kind: "failed", message: result.message } });
      onFound?.(result.ok && result.value.alumni.length + result.value.team.length > 0);
    });
    return () => {
      live = false;
    };
  }, [ask, companyId, family, key, onFound]);

  if (ask === 0) return null;
  const current = answer?.key === key ? answer.value : null;
  return (
    <section aria-label={ALUMNI_COPY.title} className="flex flex-col gap-2 border-t border-hairline pt-3">
      <p className="font-mono text-note text-muted">{ALUMNI_COPY.title}</p>
      {!current && <p role="status" className="font-mono text-note text-muted">{ALUMNI_COPY.searching}</p>}
      {current?.kind === "failed" && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-secondary font-bold text-danger">{current.message}</p>
          <Button variant="secondary" onClick={() => setRetry((n) => n + 1)}>{ALUMNI_COPY.tryAgain}</Button>
        </div>
      )}
      {current?.kind === "ready" && <Found found={current.found} companyName={companyName} />}
    </section>
  );
}

function Found({ found, companyName }: { found: AlumniFound; companyName: string }) {
  const { alumni, team, schools } = found;
  return (
    <>
      {schools.length === 0 && <p className="text-note text-muted">{ALUMNI_COPY.noSchoolsYet}</p>}
      {schools.length > 0 && alumni.length === 0 && <p className="text-secondary text-muted">{ALUMNI_COPY.noAlumni}</p>}
      {alumni.length > 0 && <People title={ALUMNI_COPY.alumniAt(companyName)} people={alumni} />}
      {team.length > 0 && <People title={ALUMNI_COPY.teamAt(companyName)} people={team} />}
      {alumni.length === 0 && team.length === 0 && <p className="text-secondary text-muted">{ALUMNI_COPY.nobody}</p>}
      {(alumni.length > 0 || team.length > 0) && <p className="font-mono text-[11px] leading-4 text-muted">{ALUMNI_COPY.found}</p>}
    </>
  );
}

/** Up to SHOWN people a group, the rest behind "Show N more" (user, 2026-11-29, option A). One row a person: who they
 *  are on the left, a key to their profile on the right; the link itself never shows ("link不要外露，改成一个按钮"). */
function People({ title, people }: { title: string; people: readonly Person[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? people : people.slice(0, SHOWN);
  const hidden = people.length - shown.length;
  return (
    <div className="flex flex-col">
      <p className="text-note font-bold tracking-wide text-ink uppercase">{title}</p>
      <ul className="flex flex-col">
        {shown.map((p) => (
          <li key={p.url} className="flex items-center justify-between gap-3 border-t border-hairline py-2 text-secondary leading-snug text-ink first:border-t-0">
            <span className="min-w-0">
              <span className="font-bold">{p.name}</span>
              {p.headline && <span className="text-muted"> · {p.headline}</span>}
              {p.school && <span className="text-muted"> · {searchName(p.school)}</span>}
            </span>
            <ButtonLink href={p.url} external variant="secondary" className="shrink-0">
              {ALUMNI_COPY.profile}<span className="sr-only"> {p.name}</span>
            </ButtonLink>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" onClick={() => setOpen(true)} className={LINK_SMALL}>
          {ALUMNI_COPY.showMore(hidden)}
        </button>
      )}
    </div>
  );
}
