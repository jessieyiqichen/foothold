"use client";

import { useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { OutLink } from "@/components/cards/CardParts";
import { DraftPanel, type DraftHandle } from "@/components/cards/DraftPanel";
import { SignInKey } from "@/components/public/SignInPrompt";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { contactWays } from "@/lib/cards/contact";
import { personName, roleTitle } from "@/lib/cards/copy";
import type { CardRole, CompanyCard } from "@/lib/cards/types";
import { aboutLine, COMPANY_COPY } from "@/lib/company/copy";
import type { FitWarning } from "@/lib/company/fit";
import type { MustHaveRow } from "@/lib/company/mustHaves";
import { reachOutLine, ROLE_PAGE_COPY } from "@/lib/company/pageCopy";
import { asksSent } from "@/lib/tracker/sent";
import type { CompanyPage } from "@/lib/company/types";
import { CompanyActions } from "./CompanyActions";
import { FitSummary } from "./FitSummary";
import { WhoToWrite } from "./WhoToWrite";

/** The action card: a sheet with an ink frame, no shadow (docs/design-system.md: at rest only keys carry one), sticky
 *  beside the content from `lg`, scrolling inside itself when taller than the window. */
const CARD = "flex flex-col gap-4 border-2 border-ink bg-surface p-5 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto";
const RULE = "flex flex-col gap-2 border-t border-hairline pt-3";

interface ActionCardProps {
  page: CompanyPage;
  role: CardRole | null;
  warnings: readonly FitWarning[];
  /** A line in green when nothing is wrong and the role's graduation window fits the person (2026-11-29) */
  fitsNote?: string | null;
  /** The person's must-haves against this role, shown as "How it fits you" (user, 2026-11-29, option A) */
  checks?: readonly MustHaveRow[];
  busy: boolean;
  error: string | null;
  onDecide: Parameters<typeof CompanyActions>[0]["onDecide"];
  userId: string | null;
  withDb: WithDb;
}

/** "Reach out to {company}", as the mockup (user, 2026-11-23): why it fits in a line, one primary key, how it works
 *  (user, 2026-11-30: no small print, so no How it works and no similar-roles line). The key opens the first message,
 *  who to contact and the decision keys in a box over the page (user, 2026-11-30), a box of one size whose parts keep
 *  their places while the draft and the alumni arrive (user, 2026-12-01); the letter never shows until asked for. The draft panel is mounted from the start, hidden, so the
 *  key can say "Open your draft" when one is saved (drafts are kept one per company). */
export function ActionCard({ page, role, warnings, fitsNote = null, checks = [], busy, error, onDecide, userId, withDb }: ActionCardProps) {
  const { card } = page;
  const id = `company-${card.companyId}-card`;
  const [drafting, setDrafting] = useState(false);
  const [saved, setSaved] = useState(false);
  const openKey = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const draft = useRef<DraftHandle>(null);
  // The alumni search starts the first time the person opens their first message (option C), not on page load
  const [alumniAsk, setAlumniAsk] = useState(0);
  const [peopleFound, setPeopleFound] = useState(false);
  useEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (drafting && !box.open) box.showModal();
    if (!drafting && box.open) box.close();
  }, [drafting]);
  const open = () => {
    setDrafting(true);
    setAlumniAsk((n) => (n === 0 ? 1 : n));
    // The box opens here, not after the render: the first time, starting the draft opens the "agree" box, and a box
    // opened before its parent ends up under it, unseen, with every later press of Write a draft doing nothing
    // (user, 2026-12-01: "write draft点了之后没有反应")
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    // The key says "Write my first message", so the writing starts with it (it asks to agree first, the first time)
    draft.current?.startIfEmpty();
  };
  // The browser's dialog sends focus back to the key that opened it when it closes
  const close = () => setDrafting(false);
  return (
    <aside aria-labelledby={`${id}-title`} className={CARD}>
      <SectionHeading id={`${id}-title`}>{reachOutLine(card.name)}</SectionHeading>
      <div className="flex flex-col gap-4">
        <FitSummary role={role} companyShared={card.shared} warnings={warnings} fitsNote={fitsNote} checks={checks} />
        <Button ref={openKey} size="lg" className="w-full" aria-haspopup="dialog" onClick={open}>{saved ? ROLE_PAGE_COPY.openDraft : ROLE_PAGE_COPY.writeFirst}</Button>
      </div>
      {/* The first message in its own box over the page (user, 2026-11-30), so it has room beside the Jobs list too.
          Its contents stay mounted while it is closed, so a saved draft is kept and the key can say Open your draft. */}
      <dialog ref={dialog} onClose={close} aria-labelledby={`${id}-draft-title`}
        className="m-auto h-[min(90dvh,52rem)] w-[min(94vw,46rem)] overflow-y-auto border-2 border-ink bg-surface p-0 text-ink shadow-[-14px_22px_30px_-12px_rgb(10_10_40/0.6)] backdrop:bg-ink/60">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b-2 border-ink bg-surface px-6 py-4">
          <h2 id={`${id}-draft-title`} className="text-section font-extrabold tracking-[-0.02em]">{reachOutLine(card.name)}</h2>
          <Button variant="secondary" onClick={close}>{ROLE_PAGE_COPY.closeDraft}</Button>
        </div>
        <div className="flex flex-col gap-3 px-6 py-5">
          <DraftPanel
            companyId={card.companyId} userId={userId} withDb={withDb} roleId={role ? Number(role.id) : null} onDraft={setSaved} handle={draft}
            onSent={asksSent(page.decision) ? () => onDecide("reached_out") : undefined}
            note={role ? aboutLine(roleTitle(role)) : COMPANY_COPY.noRoleChosen}
          />
          {/* The decision keys sit under the draft and the people come last: that block grows when the search
              answers, and nothing is under it to be pushed (user, 2026-12-01) */}
          <CompanyActions decision={page.decision} busy={busy} error={error} onDecide={onDecide} quiet />
          <WhoToWrite companyId={card.companyId} companyName={card.name} family={role?.family ?? null} ask={alumniAsk} onFound={setPeopleFound} steady />
          <ContactRow card={card} peopleFound={peopleFound} />
        </div>
      </dialog>
    </aside>
  );
}

/** The same card for a signed-out visitor: the reason area asks them to sign in, the key is Clerk's sign-in (back to
 *  this page after). */
export function LockedActionCard({ card }: { card: CompanyCard }) {
  const id = `company-${card.companyId}-card`;
  return (
    <aside aria-labelledby={`${id}-title`} className={CARD}>
      <SectionHeading id={`${id}-title`}>{reachOutLine(card.name)}</SectionHeading>
      <p className="text-body leading-snug text-ink">{ROLE_PAGE_COPY.signInWhy}</p>
      <SignInKey label={ROLE_PAGE_COPY.signInWrite} />
    </aside>
  );
}

/** Who to contact in a line, with where they were found; the company's website or founders' page beside. When the
 *  alumni search above found people, an empty line here would contradict it, so only the links stay (2026-11-29). */
function ContactRow({ card, peopleFound }: { card: CompanyCard; peopleFound: boolean }) {
  const { person } = card;
  const ways = contactWays(card);
  return (
    <div className={RULE}>
      {(person || !peopleFound) && <p className="text-secondary leading-snug break-words text-ink">
        <span className="font-mono text-note text-muted">{ROLE_PAGE_COPY.whoToContact}</span>{" "}
        {person ? (
          <>
            <span className="font-bold">{personName(person)}</span>{person.role && <span className="text-muted"> · {person.role}</span>}
            {" · "}<OutLink href={person.href}>{person.contact}</OutLink>
          </>
        ) : ROLE_PAGE_COPY.noneFound}
      </p>}
      <p className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-note">
        {ways.founders && <OutLink href={ways.founders}>{ROLE_PAGE_COPY.foundersYc} ↗</OutLink>}
        {card.website && <OutLink href={card.website}>{ROLE_PAGE_COPY.website} ↗</OutLink>}
      </p>
    </div>
  );
}


