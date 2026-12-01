"use client";

import { useId } from "react";
import { FilterMenu } from "@/components/roles/FilterMenu";
import { BOX, ROW } from "@/components/roles/FilterPanels";
import type { ClosedReason, Stage } from "@/lib/cards/constants";
import type { SavedCard } from "@/lib/cards/types";
import { TRACKER_PAGE_COPY } from "@/lib/tracker/copy";
import { CLOSED_REASONS, REASON_LABEL, STAGE_LABEL, stageLabel, TRACKER_STAGES } from "@/lib/tracker/stages";

const OPEN_STAGES = TRACKER_STAGES.filter((stage) => stage !== "closed");

/** Every stage as one choice, Closed split into its three reasons; a pick applies at once and closes the menu. */
function StagePicker({ card, onPick }: { card: SavedCard; onPick: (stage: Stage, reason: ClosedReason | null) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-mono text-note text-ink">{TRACKER_PAGE_COPY.stage}</legend>
      {OPEN_STAGES.map((stage) => (
        <label key={stage} className={ROW}>
          <input type="radio" name={name} className={BOX} checked={card.decision === stage} onChange={() => onPick(stage, null)} />
          <span className="flex-1">{STAGE_LABEL[stage]}</span>
        </label>
      ))}
      <p className="mt-2 mb-1 font-mono text-note text-muted uppercase">{TRACKER_PAGE_COPY.closed}</p>
      {CLOSED_REASONS.map((reason) => (
        <label key={reason} className={ROW}>
          <input type="radio" name={name} className={BOX} checked={card.decision === "closed" && card.closedReason === reason} onChange={() => onPick("closed", reason)} />
          <span className="flex-1">{REASON_LABEL[reason]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** "Stage Reached out ▾" on each row (user, 2026-11-29, option A): one menu with every stage, so a role can move to
 *  any stage in one step, the same key on a phone. */
export function StageMenu({ card, onPick, align = "right" }: { card: SavedCard; onPick: (stage: Stage, reason: ClosedReason | null) => void; align?: "left" | "right" }) {
  return (
    <FilterMenu trigger={{ name: TRACKER_PAGE_COPY.stage, value: stageLabel(card) }} pressed={false} align={align}>
      {(close) => <StagePicker card={card} onPick={(stage, reason) => { close(); onPick(stage, reason); }} />}
    </FilterMenu>
  );
}

/** Close it, from Needs you: the three reasons only. */
export function CloseMenu({ onPick }: { onPick: (reason: ClosedReason) => void }) {
  const name = useId();
  return (
    <FilterMenu trigger={{ name: "", value: TRACKER_PAGE_COPY.closeIt }} pressed={false} align="right">
      {(close) => (
        <fieldset>
          <legend className="mb-1 font-mono text-note text-ink">{TRACKER_PAGE_COPY.closeWhy}</legend>
          {CLOSED_REASONS.map((reason) => (
            <label key={reason} className={ROW}>
              <input type="radio" name={name} className={BOX} checked={false} onChange={() => { close(); onPick(reason); }} />
              <span className="flex-1">{REASON_LABEL[reason]}</span>
            </label>
          ))}
        </fieldset>
      )}
    </FilterMenu>
  );
}
