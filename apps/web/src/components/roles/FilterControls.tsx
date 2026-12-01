"use client";

import { FAMILIES } from "@/lib/profile/roles";
import { EXPERIENCE, EXPERIENCE_COPY } from "@/lib/roles/experience";
import { experienceTotal, type Facets } from "@/lib/roles/facets";
import { effectiveExperience, effectiveFamilies, type ProfilePicks, type RoleFilters } from "@/lib/roles/filters";
import { ROLES_COPY } from "@/lib/roles/copy";
import type { Preset } from "@/lib/roles/landing";
import type { RequirementFacets } from "@/lib/roles/requirementFilters";
import { ChoicesPanel, DaysPanel, PlacePanel } from "./FilterPanels";
import { WorkRightsPanel } from "./RequirementPanels";
import { SalaryPanel, type PostingToggles } from "./SignalPanels";

export interface ControlsProps {
  filters: RoleFilters;
  profile: ProfilePicks;
  facets: Facets | null;
  onChange: (next: RoleFilters) => void;
  /** A landing page's locked filter (lib/roles/landing.ts): its control is hidden, it has no chip, Clear all keeps it. */
  preset?: Preset;
  /** The counts beside Work rights, asked only when it opens; none for a signed-out visitor. */
  requirementCounts?: () => Promise<RequirementFacets | null>;
}

/** The filters' panels, one function each, shared by the desktop dropdowns and the phone's sheet. `live` applies
 *  each change at once (the sheet); otherwise a panel applies with its Show N roles key and then closes. */
export function kindPanel({ filters, profile, facets, onChange }: ControlsProps, live: boolean, done: () => void) {
  return (
    <ChoicesPanel legend={ROLES_COPY.kind} options={FAMILIES} picked={effectiveFamilies(filters, profile)} counts={facets?.family ?? null} live={live}
      onApply={(families) => { onChange({ ...filters, families }); done(); }} />
  );
}

/** Experience (user, 2026-11-30): five buckets from the years the posting asks for, or else the title, each with its
 *  count; prefilled from the profile's levels. */
export function experiencePanel({ filters, profile, facets, onChange }: ControlsProps, live: boolean, done: () => void) {
  return (
    <ChoicesPanel legend={EXPERIENCE_COPY.name} caption={EXPERIENCE_COPY.caption} options={EXPERIENCE} picked={effectiveExperience(filters, profile)}
      counts={facets?.experience ?? null} totalOf={(draft) => (facets ? experienceTotal(facets, draft) : null)}
      live={live} onApply={(experience) => { onChange({ ...filters, experience }); done(); }} />
  );
}

export function postedPanel({ filters, facets, onChange }: ControlsProps, live: boolean, done: () => void, name: string) {
  return <DaysPanel name={name} value={filters.days} counts={facets?.days ?? null} live={live} onApply={(days) => { onChange({ ...filters, days }); done(); }} />;
}

export function placePanel({ filters, onChange }: ControlsProps, live: boolean, done: () => void, id: string) {
  return <PlacePanel id={id} value={filters.place} live={live} onApply={(place) => { onChange({ ...filters, place: place.trim() }); done(); }} />;
}

/** Work rights: the visa sponsorship choice and the four requirement filters, applied together. */
export function workRightsPanel({ filters, requirementCounts, onChange }: ControlsProps, live: boolean, done: () => void) {
  const { visa, noSponsor, optCpt, noCitizenship, relocation } = filters;
  return (
    <WorkRightsPanel value={{ visa, noSponsor, optCpt, noCitizenship, relocation }} load={requirementCounts} live={live}
      onApply={(next) => { onChange({ ...filters, ...next }); done(); }} />
  );
}

export function salaryPanel({ filters, onChange }: ControlsProps, live: boolean, done: () => void, name: string) {
  return <SalaryPanel name={name} value={filters.minSalary} live={live} onApply={(minSalary) => { onChange({ ...filters, minSalary }); done(); }} />;
}

/** The two on-off filters: equity and 401(k). Hide roles needing years is part of Experience now. */
export function postingToggles({ filters, onChange }: ControlsProps): PostingToggles {
  return {
    equity: filters.equity,
    k401: filters.k401,
    onEquity: (equity) => onChange({ ...filters, equity }),
    onK401: (k401) => onChange({ ...filters, k401 }),
  };
}
