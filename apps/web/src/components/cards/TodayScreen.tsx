"use client";

import { useMemo, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptySheet } from "@/components/ui/EmptySheet";
import { useProfile } from "@/components/profile/useProfile";
import { useFirstVisitGate } from "@/components/start/useFirstVisitGate";
import { CARDS_COPY } from "@/lib/cards/copy";
import { COMPANY_COPY } from "@/lib/company/copy";
import { MATCHES_PATH } from "@/lib/matches/constants";
import { PickCard, TopPickCard, type CardActions } from "./TodayCards";
import { TodaySkeleton } from "./TodaySkeleton";
import { todayLine } from "./todayLine";
import { UndoBar } from "./UndoBar";
import { useTodayList } from "./useTodayList";

/** Today (`/today`), the front door after the first visit: the best five companies on one page (user, 2026-11-21),
 *  the first as a large top pick and the rest as poster cards two across (user, 2026-12-01, layout A). Each opens its
 *  best role, or its company page when it has none; Save keeps it in place with a Saved tag
 *  (user, 2026-11-30), "Not for me" takes it off the list and Undo brings it back. */
export function TodayScreen() {
  const profile = useProfile();
  const firstVisit = useFirstVisitGate(profile.state, profile.userId);
  const ready = profile.state.kind === "ready" && !firstVisit;
  // The cards are asked for as soon as Clerk knows who is signed in, alongside the profile, not after it: fh_today reads
  // the caller's profile itself. They show only once the profile is in and the first visit is done, as before; a first
  // visit then throws one answer away (speed work, 2026-11-29: this took one round trip off the page)
  const { state, shown, keptIds, busy, error, retry, choose, unsave, undoLast, undoMessage, dismissUndo, fiveMore, canShowMore } = useTodayList(profile.withDb, profile.userId !== null);

  // The day the page was opened, read once: the header's date does not change under the reader
  const [openedAt] = useState(() => new Date());
  const actions = useMemo<CardActions>(
    () => ({ busy, onSave: (card) => choose(card, "saved"), onSkip: (card) => choose(card, "skipped"), onRemove: unsave }),
    [busy, choose, unsave],
  );

  if (profile.state.kind === "failed") return <Failed message={profile.state.message} onRetry={profile.retry} />;
  if (!ready || state.kind === "loading") return <TodaySkeleton />;
  if (state.kind === "failed") return <Failed message={state.message} onRetry={retry} />;

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-black tracking-[-0.03em] text-ink">{COMPANY_COPY.todayTitle}</h1>
        <p className="font-mono text-note text-muted">{todayLine(openedAt, shown, keptIds)}</p>
      </div>
      {error && <p role="alert" className="text-secondary font-bold text-danger">{error}</p>}
      {shown.length === 0 ? (
        <EmptySheet shape="half" color="off" tile="red">
          <p className="text-item font-black text-ink">{CARDS_COPY.emptyTitle}</p>
          <p className="font-mono text-note leading-5 text-muted">{CARDS_COPY.emptyLine}</p>
          <ButtonLink variant="secondary" href={MATCHES_PATH}>{CARDS_COPY.allRoles}</ButtonLink>
        </EmptySheet>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {shown.map((card, index) => {
            const Card = index === 0 ? TopPickCard : PickCard;
            return <Card key={card.companyId} card={card} saved={keptIds.has(card.companyId)} actions={actions} />;
          })}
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
