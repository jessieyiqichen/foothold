"use client";

import { TRACKER_PAGE_COPY } from "@/lib/tracker/copy";

export type TrackerView = "board" | "list";

const VIEWS: { id: TrackerView; label: string }[] = [
  { id: "board", label: TRACKER_PAGE_COPY.board },
  { id: "list", label: TRACKER_PAGE_COPY.list },
];

/** Board or List, on a wide screen only (user, 2026-11-30). Two pressed keys in one frame, the chosen one filled. */
export function ViewSwitch({ value, onChange }: { value: TrackerView; onChange: (view: TrackerView) => void }) {
  return (
    <div role="group" aria-label={TRACKER_PAGE_COPY.view} className="flex self-end border-2 border-ink">
      {VIEWS.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}
          className="min-h-9 px-3 text-secondary font-bold text-ink not-first:border-l-2 not-first:border-ink hover:bg-wash aria-pressed:bg-ink aria-pressed:text-surface focus-visible:outline-3 focus-visible:outline-focus">
          {label}
        </button>
      ))}
    </div>
  );
}
