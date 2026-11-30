"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptySheet } from "@/components/ui/EmptySheet";
import { useProfile } from "@/components/profile/useProfile";
import { useFirstVisitGate } from "@/components/start/useFirstVisitGate";
import { ShortCard } from "@/components/company/ShortCard";
import { CARDS_COPY } from "@/lib/cards/copy";
import { COMPANY_COPY } from "@/lib/company/copy";
import { MATCHES_PATH } from "@/lib/matches/constants";
import { UndoBar } from "./UndoBar";
import { useTodayList } from "./useTodayList";
import { LINK, TAG_STATUS } from "@/components/ui/styles";
import Link from "next/link";
import { TRACKER_PATH } from "@/lib/cards/constants";

// A text action on its own: cobalt, underline under the pointer (docs/design-system.md)
const QUIET = `text-secondary ${LINK} disabled:opacity-50`;

/** Today (`/today`), the front door after the first visit: the best five companies as short cards on one page (user,
 *  2026-11-21). Each opens its company page, where the roles and the message are; Save keeps it in place with a Saved tag
 *  (user, 2026-11-30), "Not for me" takes it off the list and Undo brings it back. */
export function TodayScreen() {
  const profile = useProfile();
  const firstVisit = useFirstVisitGate(profile.state, profile.userId);
  const ready = profile.state.kind === "ready" && !firstVisit;
  // The cards are asked for as soon as Clerk knows who is signed in, alongside the profile, not after it: fh_today reads
  // the caller's profile itself. They show only once the profile is in and the first visit is done, as before; a first
  // visit then throws one answer away (speed work, 2026-11-29: this took one round trip off the page)
  const { state, shown, keptIds, busy, error, retry, choose, unsave, undoLast, undoMessage, dismissUndo, fiveMore, canShowMore } = useTodayList(profile.withDb, profile.userId !== null);

  if (profile.state.kind === "failed") return <Failed message={profile.state.message} onRetry={profile.retry} />;
  if (!ready || state.kind === "loading") return <p className="font-mono text-note text-muted">{CARDS_COPY.loading}</p>;
  if (state.kind === "failed") return <Failed message={state.message} onRetry={retry} />;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-black tracking-[-0.03em] text-ink">{COMPANY_COPY.todayTitle}</h1>
        <p className="font-mono text-note text-muted">{COMPANY_COPY.todayLine}</p>
      </div>
      {error && <p role="alert" className="text-secondary font-bold text-danger">{error}</p>}
      {shown.length === 0 ? (
        <EmptySheet shape="half" color="off" tile="red">
          <p className="text-item font-black text-ink">{CARDS_COPY.emptyTitle}</p>
          <p className="font-mono text-note leading-5 text-muted">{CARDS_COPY.emptyLine}</p>
          <ButtonLink variant="secondary" href={MATCHES_PATH}>{CARDS_COPY.allRoles}</ButtonLink>
        </EmptySheet>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((card) => (
            <ShortCard key={card.companyId} card={card}>
              {keptIds.has(card.companyId) ? (
                // Saved here: it stays, as on the company page (user, 2026-11-30, option A)
                <>
                  <span className={TAG_STATUS}>{CARDS_COPY.savedTag}</span>
                  <Link href={TRACKER_PATH} className={`text-secondary ${LINK}`}>{CARDS_COPY.openTracker}</Link>
                  <button type="button" onClick={() => unsave(card)} disabled={busy !== null} className={QUIET}>{COMPANY_COPY.remove}</button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => choose(card, "saved")} disabled={busy !== null}>
                    {busy === card.companyId ? COMPANY_COPY.deciding : COMPANY_COPY.save}
                  </Button>
                  <button type="button" onClick={() => choose(card, "skipped")} disabled={busy !== null} className={QUIET}>{COMPANY_COPY.notForMe}</button>
                </>
              )}
            </ShortCard>
          ))}
        </ul>
      )}
      {canShowMore && <Button variant="ghost" className="self-start" onClick={fiveMore}>{COMPANY_COPY.moreFive}</Button>}
      <UndoBar message={undoMessage} onUndo={undoLast} onClose={dismissUndo} />
    </div>
  );
}

function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert" className="font-bold text-danger">{message}</p>
      <Button variant="secondary" onClick={onRetry}>{CARDS_COPY.tryAgain}</Button>
    </div>
  );
}
