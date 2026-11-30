"use client";

import { useEffect, useId, useState } from "react";
import type { VisaFilter } from "@/lib/roles/constants";
import {
  MAX_YEARS_CHOICES, REQUIREMENTS_COPY, WORK_RIGHTS, type MaxYears, type RequirementFacets, type RequirementFilters,
} from "@/lib/roles/requirementFilters";
import { BOX, count, Foot, ROW } from "./FilterPanels";

/** Loads the counts beside Work rights and Experience once the panel shows (fh_requirement_facets is asked only then),
 *  and again when the filters change while it is open. Without `load` (a signed-out visitor) there are no counts. */
export function useRequirementCounts(load?: () => Promise<RequirementFacets | null>): RequirementFacets | null {
  const [facets, setFacets] = useState<RequirementFacets | null>(null);
  useEffect(() => {
    if (!load) return;
    let live = true;
    load().then((next) => {
      if (live) setFacets(next);
    });
    return () => {
      live = false;
    };
  }, [load]);
  return facets;
}

export type WorkRights = Pick<RequirementFilters, "noSponsor" | "optCpt" | "noCitizenship" | "relocation"> & { visa: VisaFilter | null };

const SPONSORS_LABEL = "Says it sponsors visas";
const NONE: WorkRights = { visa: null, noSponsor: false, optCpt: false, noCitizenship: false, relocation: false };

function Caption() {
  return <p className="mb-1 font-mono text-note leading-4 text-muted">{REQUIREMENTS_COPY.caption}</p>;
}

interface WorkRightsProps {
  value: WorkRights;
  load?: () => Promise<RequirementFacets | null>;
  live?: boolean;
  onApply: (next: WorkRights) => void;
}

/** Work rights (user, 2026-11-29, the mockup): the old Visa choice "Says it sponsors visas", then the four that hide
 *  only roles whose posting says the opposite, each with how many roles it would leave. Picked here and applied with
 *  Show roles, or at once in the phone's sheet. */
export function WorkRightsPanel({ value, load, live = false, onApply }: WorkRightsProps) {
  const facets = useRequirementCounts(load);
  const [draft, setDraft] = useState<WorkRights>(value);
  const shown = live ? value : draft;
  const set = (next: WorkRights) => (live ? onApply(next) : setDraft(next));
  const hintId = useId();
  return (
    <fieldset>
      <legend className="mb-1 font-mono text-note text-ink">{REQUIREMENTS_COPY.workRights}</legend>
      <Caption />
      <label className={ROW}>
        <input type="checkbox" className={BOX} checked={shown.visa === "sponsors"} aria-describedby={hintId}
          onChange={() => set({ ...shown, visa: shown.visa === "sponsors" ? null : "sponsors" })} />
        <span className="flex flex-1 flex-col">
          {SPONSORS_LABEL}
          <span id={hintId} className="font-mono text-note leading-4 text-muted">{REQUIREMENTS_COPY.sponsorsHint}</span>
        </span>
      </label>
      {WORK_RIGHTS.map(({ key, label }) => (
        <label key={key} className={ROW}>
          <input type="checkbox" className={BOX} checked={shown[key]} onChange={() => set({ ...shown, [key]: !shown[key] })} />
          <span className="flex-1">{label}</span>
          <span className="font-mono text-note text-muted tabular-nums">{count(facets?.[key] ?? undefined)}</span>
        </label>
      ))}
      <Foot live={live} onClear={() => setDraft(NONE)} onApply={() => onApply(draft)} total={null} />
    </fieldset>
  );
}

const YEARS_OPTIONS: readonly MaxYears[] = [null, ...MAX_YEARS_CHOICES];
const yearsLabel = (n: MaxYears) => (n === null ? REQUIREMENTS_COPY.any : REQUIREMENTS_COPY.upTo(n));

interface ExperienceProps {
  name: string;
  value: MaxYears;
  load?: () => Promise<RequirementFacets | null>;
  live?: boolean;
  onApply: (maxYears: MaxYears) => void;
}

/** Experience: the most years a posting may require, each choice with how many roles it would leave. */
export function ExperiencePanel({ name, value, load, live = false, onApply }: ExperienceProps) {
  const facets = useRequirementCounts(load);
  const [draft, setDraft] = useState<MaxYears>(value);
  const shown = live ? value : draft;
  const pick = (next: MaxYears) => (live ? onApply(next) : setDraft(next));
  const n = (years: MaxYears) => (years === null ? undefined : facets?.maxYears.get(String(years)));
  return (
    <fieldset>
      <legend className="mb-1 font-mono text-note text-ink">{REQUIREMENTS_COPY.experience}</legend>
      <Caption />
      {YEARS_OPTIONS.map((years) => (
        <label key={String(years)} className={ROW}>
          <input type="radio" name={name} className={BOX} checked={shown === years} onChange={() => pick(years)} />
          <span className="flex-1">{yearsLabel(years)}</span>
          <span className="font-mono text-note text-muted tabular-nums">{count(n(years))}</span>
        </label>
      ))}
      <Foot live={live} onClear={() => setDraft(null)} onApply={() => onApply(draft)} total={n(draft) ?? null} />
    </fieldset>
  );
}
