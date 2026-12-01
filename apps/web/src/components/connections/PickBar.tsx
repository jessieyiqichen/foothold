"use client";

import { Button } from "@/components/ui/Button";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";

interface Props {
  picked: number;
  /** "up to 8 searches left today", or where that number is. */
  budgetLine: string;
  /** Why a press did not pick, or why nothing can be picked (no resume yet); null when nothing to say. */
  notice: string | null;
  onFind: () => void;
  onClear: () => void;
}

const QUIET = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/** Held at the foot of the screen while the tiles scroll: how many are picked, the searches left today, and the key
 *  that searches them. What it says changes are read out (role="status"). */
export function PickBar({ picked, budgetLine, notice, onFind, onClear }: Props) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink bg-surface px-4 py-3 md:mx-0">
      <p role="status" className="font-mono text-note text-ink">
        {CONNECTIONS_COPY.picked(picked)} · {budgetLine}
        {notice && <span className="block font-bold text-danger">{notice}</span>}
      </p>
      <div className="flex items-center gap-3">
        {picked > 0 && <Button variant="ghost" onClick={onClear}>{CONNECTIONS_COPY.clear}</Button>}
        <Button className={QUIET} onClick={() => { if (picked > 0) onFind(); }} aria-disabled={picked === 0 || undefined}>{CONNECTIONS_COPY.findAlumni(picked)}</Button>
      </div>
    </div>
  );
}
