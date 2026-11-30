"use client";

import { useId, useState } from "react";
import { MUST_HAVE_COPY, mustHaveHeading, type MustHaveRow, type MustHaveState } from "@/lib/company/mustHaves";
import { LINK_SMALL } from "@/components/ui/styles";
import { LineIcon } from "./Icons";

/** Each state's mark and colour: a tick in green, a cross in red, "worth asking" in dark mustard, and a question mark
 *  in grey for the three unknowns (unclear, not stated, not read yet), which are never a pass or a fail. The words say the same. */
const LOOK: Record<MustHaveState, { icon: "fit" | "miss" | "ask" | "unknown"; text: string; stroke: string }> = {
  met: { icon: "fit", text: "text-ink", stroke: "stroke-tile-green" },
  unmet: { icon: "miss", text: "text-danger", stroke: "stroke-danger" },
  close: { icon: "ask", text: "text-caution", stroke: "stroke-caution" },
  unclear: { icon: "unknown", text: "text-muted", stroke: "stroke-muted" },
  unstated: { icon: "unknown", text: "text-muted", stroke: "stroke-muted" },
  unread: { icon: "unknown", text: "text-muted", stroke: "stroke-muted" },
};

/** "How it fits you · 2 of 3" (user, 2026-11-29, short version in the action card): the person's must-haves, one line
 *  each; "Why" opens what was checked, where each answer comes from and the posting's own words. */
export function MustHaveList({ rows }: { rows: readonly MustHaveRow[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const sourced = rows.filter((row) => row.detail || row.quote);
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-1.5">
      <h3 id={`${id}-title`} className="font-mono text-note tracking-[0.06em] uppercase text-ink">{mustHaveHeading(rows)}</h3>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.key} className={`flex items-center gap-2 text-secondary ${LOOK[row.state].text}`}>
            <LineIcon name={LOOK[row.state].icon} tone={LOOK[row.state].stroke} />{row.label}
          </li>
        ))}
      </ul>
      {sourced.length > 0 && (
        <>
          <button type="button" aria-expanded={open} aria-controls={`${id}-why`} onClick={() => setOpen(!open)} className={LINK_SMALL}>
            {MUST_HAVE_COPY.why} <span aria-hidden="true">{open ? "▴" : "▾"}</span>
          </button>
          {open && (
            <ul id={`${id}-why`} className="flex flex-col gap-2 border-l-2 border-hairline pl-3">
              {sourced.map((row) => (
                <li key={row.key} className="flex flex-col gap-0.5">
                  {row.detail && <p className="text-secondary text-ink">{row.detail}</p>}
                  {row.quote && <p className="text-secondary text-ink">&ldquo;{row.quote}&rdquo;</p>}
                  {row.source && <p className="font-mono text-note text-muted">{row.source}</p>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
