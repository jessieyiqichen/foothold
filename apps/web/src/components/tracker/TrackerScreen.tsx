"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptySheet } from "@/components/ui/EmptySheet";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { useProfile } from "@/components/profile/useProfile";
import { NeedsYouRow, StageFilter, TrackerRow } from "./TrackerRows";
import { TODAY_PATH, type Stage } from "@/lib/cards/constants";
import { CARDS_COPY } from "@/lib/cards/copy";
import { MATCHES_PATH } from "@/lib/matches/constants";
import { TRACKER_PAGE_COPY } from "@/lib/tracker/copy";
import { filterByStage, stageCounts, trackerGroups } from "@/lib/tracker/stages";
import { UndoBar } from "@/components/cards/UndoBar";
import { useSaved } from "@/components/cards/useSaved";
import { useDesktop } from "@/lib/useDesktop";
import { TrackerBoard } from "./TrackerBoard";
import { ViewSwitch, type TrackerView } from "./ViewSwitch";

/** The tracker (`/tracker`, docs/tracker.md, user 2026-11-29; named Saved until 2026-11-30): the filter by stage, "Needs you" on top (notes
 *  sent 7 days ago or more with nothing since, each with its four ways on), then every other tracked company with its
 *  stage menu. All roles linked quietly at the foot. */
export function TrackerScreen() {
  const profile = useProfile();
  const ready = profile.state.kind === "ready";
  const { state, busy, error, removed, retry, changeStage, remind, remove, undoRemove, dismissUndo } = useSaved(profile.withDb, ready);
  const failed = profile.state.kind === "failed" ? profile.state : state.kind === "failed" ? state : null;
  const [filter, setFilter] = useState<Stage | null>(null);
  // Board on a wide screen by default, List on a phone, where five columns do not fit (user, 2026-11-30)
  const desktop = useDesktop();
  const [view, setView] = useState<TrackerView>("board");
  const board = desktop && view === "board";
  const [notice, setNotice] = useState("");
  // Read once when the page opens: a role does not jump into Needs you while the person is looking at it
  const [now] = useState(() => new Date());
  const cards = state.kind === "ready" ? state.cards : [];
  const groups = trackerGroups(filterByStage(cards, filter), now);
  const rowError = (companyId: number) => (error?.companyId === companyId ? error.message : null);

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader title={CARDS_COPY.trackerTitle} intro={TRACKER_PAGE_COPY.intro} back={null} shape="triangle" tile="cobalt" />
      {failed ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert" className="font-bold text-danger">{failed.message}</p>
          <Button variant="secondary" onClick={profile.state.kind === "failed" ? profile.retry : retry}>{CARDS_COPY.tryAgain}</Button>
        </div>
      ) : !ready || state.kind !== "ready" ? <p className="font-mono text-note text-muted">{CARDS_COPY.savedLoading}</p>
        : cards.length === 0 ? (
          <EmptySheet shape="square" color="cobalt" tile="off">
            <p className="text-item font-black text-ink">{CARDS_COPY.savedEmptyTitle}</p>
            <p className="font-mono text-note leading-5 text-muted">{CARDS_COPY.savedEmptyLine}</p>
            <ButtonLink href={TODAY_PATH}>{CARDS_COPY.toToday}</ButtonLink>
          </EmptySheet>
        ) : (
          <>
            {desktop && <ViewSwitch value={view} onChange={setView} />}
            {board ? (
              <TrackerBoard cards={cards} now={now} handlers={{
                busy, rowError, userId: profile.userId,
                onStage: (card, stage, reason) => changeStage(card, stage, reason), onRemind: (card) => remind(card),
                onFollowedUp: (card) => { setNotice(TRACKER_PAGE_COPY.followedUp); void remind(card); },
              }} />
            ) : (<>
            <StageFilter counts={stageCounts(cards)} value={filter} onChange={setFilter} />
            {groups.needsYou.length > 0 && (
              <section aria-labelledby="needs-you" className="flex flex-col gap-3">
                <SectionHeading id="needs-you">{`${TRACKER_PAGE_COPY.needsYou} · ${groups.needsYou.length}`}</SectionHeading>
                <ul className="flex flex-col gap-4">
                  {groups.needsYou.map((card) => (
                    <NeedsYouRow key={card.companyId} card={card} busy={busy === card.companyId} error={rowError(card.companyId)} now={now} userId={profile.userId}
                      onStage={(stage, reason) => changeStage(card, stage, reason)} onRemind={() => remind(card)}
                      onFollowedUp={() => { setNotice(TRACKER_PAGE_COPY.followedUp); void remind(card); }} />
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="tracked-rest" className="flex flex-col gap-3">
              {groups.needsYou.length > 0 && <SectionHeading id="tracked-rest">{TRACKER_PAGE_COPY.rest}</SectionHeading>}
              {groups.rest.length === 0 && groups.needsYou.length === 0 && <p className="font-mono text-note text-muted">{TRACKER_PAGE_COPY.noneInStage}</p>}
              <ul className="flex flex-col gap-4">
                {groups.rest.map((card) => (
                  <TrackerRow key={card.companyId} card={card} busy={busy === card.companyId} error={rowError(card.companyId)}
                    onStage={(stage, reason) => changeStage(card, stage, reason)} onRemove={() => remove(card)} />
                ))}
              </ul>
            </section>
            </>)}
          </>
        )}
      <p role="status" className="font-mono text-note text-ink">{notice}</p>
      {error?.companyId === null && <p role="alert" className="text-secondary font-bold text-danger">{error.message}</p>}
      <p className="border-t border-hairline pt-4 font-mono text-note leading-5 text-muted">
        {CARDS_COPY.allRolesLine} · <ButtonLink variant="ghost" href={MATCHES_PATH}>{CARDS_COPY.allRoles}</ButtonLink>
      </p>
      <UndoBar message={removed ? `${CARDS_COPY.removed} ${removed.card.name}` : null} onUndo={undoRemove} onClose={dismissUndo} />
    </div>
  );
}
