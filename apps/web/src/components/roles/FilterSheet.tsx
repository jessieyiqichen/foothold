"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ROLES_COPY, showRoles } from "@/lib/roles/copy";
import { hiddenControls } from "@/lib/roles/landing";
import { experiencePanel, kindPanel, levelPanel, placePanel, postedPanel, postingToggles, salaryPanel, workRightsPanel, type ControlsProps } from "./FilterControls";
import { ToggleChecks } from "./SignalPanels";

/** On a phone, every filter in one sheet from the bottom of the screen (from `lg`, a box in the middle, behind Jobs'
 *  Filters key beside the four main ones, user 2026-11-30), each change applied at once. The browser's
 *  own dialog: focus moves in, Escape or Done closes it, and focus goes back to the Filters button. */
export function FilterSheet({ label, pressed, total, ...props }: ControlsProps & { label: string; pressed: boolean; total?: number | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  const none = () => {};
  const hidden = hiddenControls(props.preset);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-pressed={pressed} onClick={() => setOpen(true)}
        className={`keycap inline-flex min-h-10 items-center border-2 border-line px-3 text-secondary font-bold text-ink focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus ${pressed ? "border-ink bg-wash" : "bg-surface"}`}>
        {label}
      </button>
      <dialog ref={ref} aria-labelledby={titleId} onClose={() => setOpen(false)}
        className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto border-t-2 border-ink bg-surface p-4 text-ink backdrop:bg-ink/50 lg:m-auto lg:max-w-xl lg:border-2 lg:p-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-condensed text-section font-bold uppercase">{ROLES_COPY.filtersTitle}</h2>
          <Button variant="secondary" onClick={() => setOpen(false)}>{ROLES_COPY.done}</Button>
        </div>
        {open && (
          <div className="flex flex-col gap-4 divide-y divide-hairline">
            {kindPanel(props, true, none)}
            {!hidden.levels && <div className="pt-4">{levelPanel(props, true, none)}</div>}
            <div className="pt-4">{postedPanel(props, true, none, "roles-sheet-posted")}</div>
            {!hidden.place && <div className="pt-4">{placePanel(props, true, none, "roles-sheet-place")}</div>}
            <div className="pt-4">{workRightsPanel(props, true, none)}</div>
            <div className="pt-4">{experiencePanel(props, true, none, "roles-sheet-experience")}</div>
            <div className="pt-4">{salaryPanel(props, true, none, "roles-sheet-salary")}</div>
            <div className="pt-4"><ToggleChecks {...postingToggles(props)} /></div>
            <div className="pt-4"><Button className="w-full" onClick={() => setOpen(false)}>{showRoles(total ?? null)}</Button></div>
          </div>
        )}
      </dialog>
    </>
  );
}
