"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Monogram } from "@/components/ui/Monogram";
import { LINK, PRESSABLE_CARD, PRESSABLE_LINK } from "@/components/ui/styles";
import { roleTitle } from "@/lib/cards/copy";
import type { ClosedReason, Stage } from "@/lib/cards/constants";
import type { SavedCard } from "@/lib/cards/types";
import { companyHref, roleHref } from "@/lib/company/constants";
import { boardColumns } from "@/lib/tracker/board";
import { TRACKER_PAGE_COPY } from "@/lib/tracker/copy";
import { needsYou, needsYouLine, STAGE_LABEL, stageLabel } from "@/lib/tracker/stages";
import { FollowUpPanel } from "./FollowUpPanel";
import { StageMenu } from "./StageMenu";
import { FindPeople } from "./TrackerRows";

export interface BoardHandlers {
  busy: number | null;
  rowError: (companyId: number) => string | null;
  userId: string | null;
  onStage: (card: SavedCard, stage: Stage, reason: ClosedReason | null) => void;
  onRemind: (card: SavedCard) => void;
  onFollowedUp: (card: SavedCard) => void;
}

/** One company on the board: its name opens its best role, then that role and the stage menu. A role waiting for a
 *  follow-up is framed in the warning colour with when it went out, the follow-up draft and Remind me in 7 days. */
function BoardCard({ card, now, align, h }: { card: SavedCard; now: Date; align: "left" | "right"; h: BoardHandlers }) {
  const best = card.roles[0] ?? null;
  const href = best ? roleHref(best.id) : companyHref(card.companyId);
  const waiting = needsYou(card, now);
  const error = h.rowError(card.companyId);
  return (
    <li className={`${PRESSABLE_CARD} has-[[aria-expanded=true]]:z-40 flex flex-col gap-1.5 border-2 bg-surface p-3 ${waiting ? "border-danger" : "border-ink"}`}>
      {waiting && <p className="font-mono text-note text-danger">{needsYouLine(card, now)}</p>}
      <div className="flex min-w-0 items-start gap-2">
        <Monogram name={card.name} size="sm" />
        <h3 className="min-w-0 self-center text-secondary font-bold break-words"><Link href={href} data-whole className={PRESSABLE_LINK}>{card.name}</Link></h3>
      </div>
      {best && <p className="text-note break-words text-muted">{roleTitle(best)}</p>}
      <div className="relative z-10 flex flex-col items-start gap-1.5">
        {waiting && <FollowUpPanel companyId={card.companyId} userId={h.userId} onFollowedUp={() => h.onFollowedUp(card)} />}
        <StageMenu card={card} align={align} onPick={(stage, reason) => h.onStage(card, stage, reason)} />
        <FindPeople card={card} />
        {waiting && <Button variant="ghost" onClick={() => h.onRemind(card)} disabled={h.busy === card.companyId}>{TRACKER_PAGE_COPY.remindLater}</Button>}
        {error && <p role="alert" className="text-note font-bold text-danger">{error}</p>}
      </div>
    </li>
  );
}

/** The tracker as a board (user, 2026-11-30, after Simplify): a column a stage from Saved to Offer, each with its
 *  count; Closed folded under them. Stages change from each card's menu, as in the list (no dragging in this version). */
export function TrackerBoard({ cards, now, handlers }: { cards: readonly SavedCard[]; now: Date; handlers: BoardHandlers }) {
  const { columns, closed } = boardColumns(cards, now);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-5 items-start gap-3">
        {columns.map((column, index) => (
          <section key={column.stage} aria-labelledby={`board-${column.stage}`} className="flex min-w-0 flex-col gap-2">
            <h2 id={`board-${column.stage}`} className="border-b-2 border-ink pb-1 font-mono text-note uppercase text-ink">
              {STAGE_LABEL[column.stage]} {column.cards.length}
            </h2>
            {column.cards.length === 0
              ? <p className="border-2 border-dashed border-hairline px-2 py-5 text-center font-mono text-note text-muted">{TRACKER_PAGE_COPY.emptyColumn}</p>
              : <ul className="flex flex-col gap-2">{column.cards.map((card) => <BoardCard key={card.companyId} card={card} now={now} align={index < 3 ? "left" : "right"} h={handlers} />)}</ul>}
          </section>
        ))}
      </div>
      {closed.length > 0 && (
        <details className="border-t border-hairline pt-3">
          <summary className="cursor-pointer font-mono text-note uppercase text-ink">{TRACKER_PAGE_COPY.closedFolded} {closed.length}</summary>
          <ul className="mt-3 grid grid-cols-5 gap-3">
            {closed.map((card) => (
              <li key={card.companyId} className="flex flex-col gap-1 border-2 border-hairline bg-surface p-3">
                <div className="flex min-w-0 items-start gap-2">
                  <Monogram name={card.name} size="sm" />
                  <Link href={card.roles[0] ? roleHref(card.roles[0].id) : companyHref(card.companyId)} className={`min-w-0 self-center text-secondary font-bold break-words ${LINK}`}>{card.name}</Link>
                </div>
                <span className="font-mono text-note text-muted">{stageLabel(card)}</span>
                <StageMenu card={card} align="left" onPick={(stage, reason) => handlers.onStage(card, stage, reason)} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
