"use client";

import { ShortCard } from "@/components/company/ShortCard";
import { Button } from "@/components/ui/Button";
import { TAG_STATUS } from "@/components/ui/styles";
import type { ClosedReason, Stage } from "@/lib/cards/constants";
import { CARDS_COPY } from "@/lib/cards/copy";
import type { SavedCard } from "@/lib/cards/types";
import { filterKeys, TRACKER_PAGE_COPY } from "@/lib/tracker/copy";
import { needsYouLine, stageLabel, type StageCounts } from "@/lib/tracker/stages";
import { FollowUpPanel } from "./FollowUpPanel";
import { CloseMenu, StageMenu } from "./StageMenu";

interface RowProps {
  card: SavedCard;
  busy: boolean;
  error: string | null;
  onStage: (stage: Stage, reason: ClosedReason | null) => void;
  onRemove: () => void;
}

const Problem = ({ error }: { error: string | null }) => (error ? <p role="alert" className="w-full text-secondary font-bold text-danger">{error}</p> : null);

/** A tracked company as a short card: its stage as a tag, "Stage ▾" to move it (option A), Remove in the corner. */
export function TrackerRow({ card, busy, error, onStage, onRemove }: RowProps) {
  return (
    <ShortCard card={card} tag={<span className={TAG_STATUS}>{stageLabel(card)}</span>}
      corner={<Button variant="ghost" onClick={onRemove} disabled={busy} aria-label={`${CARDS_COPY.remove} ${card.name}`}>{CARDS_COPY.remove}</Button>}>
      <StageMenu card={card} onPick={onStage} />
      <Problem error={error} />
    </ShortCard>
  );
}

interface NeedsYouProps extends Omit<RowProps, "onRemove"> {
  now: Date;
  userId: string | null;
  onRemind: () => void;
  onFollowedUp: () => void;
}

/** Reached out 7 days ago or more, nothing since (docs/tracker.md): when it went out, and the four ways on. */
export function NeedsYouRow({ card, busy, error, now, userId, onStage, onRemind, onFollowedUp }: NeedsYouProps) {
  return (
    <ShortCard card={card} tag={<span className="font-mono text-note text-caution">{needsYouLine(card, now)}</span>}>
      <FollowUpPanel companyId={card.companyId} userId={userId} onFollowedUp={onFollowedUp} />
      <Button variant="secondary" onClick={() => onStage("replied", null)} disabled={busy}>{TRACKER_PAGE_COPY.theyReplied}</Button>
      <CloseMenu onPick={(reason) => onStage("closed", reason)} />
      <Button variant="ghost" onClick={onRemind} disabled={busy}>{TRACKER_PAGE_COPY.remindLater}</Button>
      <Problem error={error} />
    </ShortCard>
  );
}

/** The filter by stage: one key per stage with its count, pressed when on; All shows everything. */
export function StageFilter({ counts, value, onChange }: { counts: StageCounts; value: Stage | null; onChange: (stage: Stage | null) => void }) {
  return (
    <div role="group" aria-label={TRACKER_PAGE_COPY.filter} className="flex flex-wrap gap-2">
      {filterKeys(counts).map(({ stage, label }) => (
        <button key={stage ?? "all"} type="button" aria-pressed={value === stage} onClick={() => onChange(stage)}
          className="min-h-9 border border-ink px-2 text-secondary text-ink hover:bg-wash aria-pressed:bg-ink aria-pressed:text-surface focus-visible:outline-3 focus-visible:outline-focus">
          {label}
        </button>
      ))}
    </div>
  );
}
