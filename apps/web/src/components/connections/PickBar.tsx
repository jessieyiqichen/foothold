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
  /** On a phone: held at the foot of the screen, with a key to the results sheet once there are results. */
  phone?: { results: number; onOpen: () => void } | null;
}

const QUIET = "aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/** How many are picked, the searches left today, and the key that searches them. On a wide screen it closes the
 *  companies' column; on a phone it is held at the foot of the screen while the cards scroll. What it says changes
 *  are read out (role="status"). */
export function PickBar({ picked, budgetLine, notice, onFind, onClear, phone = null }: Props) {
  const place = phone ? "sticky bottom-0 z-20 -mx-4 px-4" : "shrink-0";
  return (
    <div className={`${place} flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink bg-surface py-3 md:px-3`}>
      <p role="status" className="font-mono text-note text-ink">
        {CONNECTIONS_COPY.picked(picked)} · {budgetLine}
        {notice && <span className="block font-bold text-danger">{notice}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {picked > 0 && <Button variant="ghost" onClick={onClear}>{CONNECTIONS_COPY.clear}</Button>}
        {phone && phone.results > 0 && <Button variant="secondary" aria-haspopup="dialog" onClick={phone.onOpen}>{CONNECTIONS_COPY.resultsKey(phone.results)}</Button>}
        <Button className={QUIET} onClick={() => { if (picked > 0) onFind(); }} aria-disabled={picked === 0 || undefined}>{CONNECTIONS_COPY.findAlumni(picked)}</Button>
      </div>
    </div>
  );
}
