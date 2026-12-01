"use client";

import { useEffect, useId, useRef, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS } from "@/components/ui/styles";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";

/** Nothing found yet: a small poster card, two overlapping shapes and what to do next (user, 2026-12-01: a bare
 *  sentence read as rigid). The shapes are decoration. `children`: the title, where the place has none of its own. */
function EmptyResults({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 border-2 border-ink bg-page p-4">
      <div aria-hidden="true" className="relative h-14 w-20">
        <span className="absolute top-0 left-0 size-11 rounded-full border-2 border-ink bg-tile-red" />
        <span className="absolute bottom-0 left-7 size-10 border-2 border-ink bg-tile-cobalt" />
      </div>
      {children}
      <p className="text-body text-ink">{CONNECTIONS_COPY.resultsEmpty}</p>
    </div>
  );
}

/** On a wide screen, the results' own column beside the companies, scrolling on its own (user, 2026-12-01: results
 *  piling up above the cards pushed the companies down; split view, as Jobs). Focus comes here after Find alumni. */
export function ResultsPane({ count, children, ref }: { count: number; children: ReactNode; ref: Ref<HTMLElement> }) {
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby="connections-results"
      className={`@container relative flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto overscroll-contain border-2 border-ink bg-surface p-4 ${FOCUS}`}>
      {count === 0 ? (
        <EmptyResults><SectionHeading id="connections-results">{CONNECTIONS_COPY.openedTitle}</SectionHeading></EmptyResults>
      ) : (
        <>
          <SectionHeading id="connections-results">{`${CONNECTIONS_COPY.openedTitle} · ${count}`}</SectionHeading>
          {children}
        </>
      )}
    </section>
  );
}

/** On a phone, the results in a sheet from the bottom of the screen, the browser's own dialog (as Jobs' filters):
 *  focus moves in, Escape or Done closes it. Its cards stay mounted while it is closed, so reopening it never starts
 *  a search again. */
export function ResultsSheet({ open, count, onClose, children }: { open: boolean; count: number; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}
      className="@container mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto border-t-2 border-ink bg-page p-4 text-ink backdrop:bg-ink/50">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} className="font-condensed text-section font-bold uppercase">{`${CONNECTIONS_COPY.openedTitle} · ${count}`}</h2>
        <Button variant="secondary" onClick={onClose}>{CONNECTIONS_COPY.done}</Button>
      </div>
      {count === 0 && <EmptyResults />}
      {children}
    </dialog>
  );
}
