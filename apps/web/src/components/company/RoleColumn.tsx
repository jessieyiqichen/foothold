"use client";

import Link from "next/link";
import { useState } from "react";
import { OutLink } from "@/components/cards/CardParts";
import { Blurb } from "@/components/cards/Expandable";
import { Button, ButtonLink } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { roleTitle } from "@/lib/cards/copy";
import type { CardRole, CompanyCard } from "@/lib/cards/types";
import { askBullets } from "@/lib/company/asks";
import { factRows } from "@/lib/company/facts";
import type { GlanceCell } from "@/lib/company/glance";
import { aboutCompanyLine, applyOnLine, ROLE_PAGE_COPY } from "@/lib/company/pageCopy";
import { highlight } from "@/lib/company/posting";
import { roleChips, salaryHeadline, similarRolesHref } from "@/lib/company/roleHeader";
import { BackLink } from "./BackLink";
import { LineIcon } from "./Icons";
import type { PostingState } from "./usePosting";
import { Monogram } from "@/components/ui/Monogram";
import { LINK_SMALL, TAG_FACT } from "@/components/ui/styles";

/** The quiet tag on the Jobs rows: a wash tile, no edge. */
const CHIP = TAG_FACT;
const SECTION = "flex flex-col gap-3 border-t border-hairline pt-4";

/** The top of the left column (user, 2026-11-23): a small company line, the role's title, the pay in one line, then up
 *  to three quiet chips. With no open role, the company's name leads instead. */
export function RoleHeader({ card, role, location, titleId, back = true }: { card: CompanyCard; role: CardRole | null; location: string | null; titleId: string; back?: boolean }) {
  const pay = salaryHeadline(role?.signals);
  const chips = role ? roleChips(location, role.level) : [];
  return (
    <header className="flex flex-col gap-2">
      {back && <BackLink />}
      {/* The company's initial square (user, 2026-12-01): it keeps its size and the title wraps beside it */}
      <div className="flex min-w-0 items-start gap-4">
        <Monogram name={card.name} size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          {role && <p className="text-secondary font-bold text-ink">{card.name}</p>}
          <h1 id={titleId} className="text-title font-black tracking-[-0.03em] break-words text-ink">{role ? roleTitle(role) : card.name}</h1>
        </div>
      </div>
      {pay && <p className="text-item font-bold text-ink">{pay}</p>}
      {chips.length > 0 && <ul className="flex flex-wrap gap-1.5">{chips.map((chip) => <li key={chip} className={CHIP}>{chip}</li>)}</ul>}
      {/* Applying happens on the company's own site (user, 2026-11-30: "no place to click apply"); the name says where */}
      {role && <ButtonLink href={role.url} external variant="secondary" className="mt-1 self-start">{applyOnLine(card.name)}</ButtonLink>}
    </header>
  );
}

/** "At a glance": what the posting says (glanceCells), short words in two columns, no quotes. */
export function GlanceSection({ id, cells }: { id: string; cells: readonly GlanceCell[] }) {
  return (
    <section aria-labelledby={id} className={SECTION}>
      <SectionHeading id={id}>{ROLE_PAGE_COPY.atGlance}</SectionHeading>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
        {cells.map((cell) => <li key={cell.key} className="flex items-center gap-2 text-secondary text-ink"><LineIcon name={cell.key} />{cell.label}</li>)}
      </ul>
    </section>
  );
}

/** "What they ask for": up to three one-line asks from the posting's requirements; then the full posting in place
 *  (the warning's sentence marked) and the original. Without a requirements section, only the two links. */
export function AsksSection({ id, state, quote, onRetry }: { id: string; state: PostingState; quote: string | null; onRetry: () => void }) {
  const [open, setOpen] = useState(false);
  const text = state.kind === "ready" ? state.posting?.text.trim() ?? "" : "";
  const asks = askBullets(text);
  return (
    <section aria-labelledby={asks.length > 0 ? id : undefined} aria-label={asks.length > 0 ? undefined : ROLE_PAGE_COPY.readFull} className={SECTION}>
      {asks.length > 0 && <SectionHeading id={id}>{ROLE_PAGE_COPY.asksTitle}</SectionHeading>}
      {state.kind === "loading" && <p role="status" className="font-mono text-note text-muted">{ROLE_PAGE_COPY.postingLoading}</p>}
      {state.kind === "failed" && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-secondary font-bold text-danger">{state.message}</p>
          <Button variant="secondary" onClick={onRetry}>{ROLE_PAGE_COPY.tryAgain}</Button>
        </div>
      )}
      {asks.length > 0 && <ul className="flex list-disc flex-col gap-1 pl-5 text-body leading-6 text-ink marker:text-muted">{asks.map((ask) => <li key={ask}>{ask}</li>)}</ul>}
      {open && <FullText id={`${id}-full`} text={text} quote={quote} />}
      {/* The posting on the company's site is the Apply key under the title (user, 2026-11-30: an "Original posting"
          key here went to the same page) */}
      {text && <Button variant="secondary" className="self-start" aria-expanded={open} aria-controls={`${id}-full`} onClick={() => setOpen(!open)}>{open ? ROLE_PAGE_COPY.showLess : ROLE_PAGE_COPY.readFull}</Button>}
    </section>
  );
}

/** The posting's own text in a box that scrolls on its own past about 26 lines (user, 2026-11-30: some postings run
 *  for pages), so the page around it stays put. Focusable, so the keyboard can scroll it too. */
function FullText({ id, text, quote }: { id: string; text: string; quote: string | null }) {
  return (
    <p id={id} tabIndex={0} aria-label={ROLE_PAGE_COPY.readFull}
      className="max-h-[26rem] overflow-y-auto overscroll-contain border-2 border-hairline bg-page px-4 py-3 text-body leading-6 break-words whitespace-pre-line text-ink focus-visible:outline-3 focus-visible:outline-focus">
      {highlight(text, quote).map((piece, index) => (piece.marked
        ? <mark key={index} className="bg-danger-wash px-0.5 text-ink">{piece.text}</mark>
        : <span key={index}>{piece.text}</span>))}
    </p>
  );
}

/** "About {company}": its one line, then a label left and the value right, thin rows, only rows with data. */
export function FactsSection({ id, card }: { id: string; card: CompanyCard }) {
  const rows = factRows(card);
  return (
    <section aria-labelledby={id} className={SECTION}>
      <SectionHeading id={id}>{aboutCompanyLine(card.name)}</SectionHeading>
      {card.oneLiner && <Blurb text={card.oneLiner} className="text-body leading-6 text-ink" />}
      {rows.length === 0 ? <p className="font-mono text-note text-muted">{ROLE_PAGE_COPY.littleKnown}</p> : (
        <dl aria-label={ROLE_PAGE_COPY.facts} className="flex flex-col">
          {rows.map((row) => (
            <div key={row.key} className="flex items-baseline justify-between gap-4 border-b border-hairline py-1.5 last:border-b-0">
              <dt className="shrink-0 text-secondary text-muted">{row.label}</dt>
              <dd className="min-w-0 text-right text-secondary font-bold break-words text-ink">
                {row.href ? <OutLink href={row.href}>{row.value}</OutLink> : row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** Under the other roles: Jobs with this role's kind of work and level picked. */
export function SimilarLink({ role }: { role: CardRole }) {
  return <Link href={similarRolesHref(role)} className={LINK_SMALL}>{ROLE_PAGE_COPY.similar}</Link>;
}
