// What each company asks for, read from the posting (fh-judge-extract, user 2026-11-29): four work-rights filters. Each
// one on hides only roles whose posting says the opposite; roles that say nothing, say it unclearly or are not read yet
// stay in (data-scout's 20261129300100_foothold_requirements_filters.sql). In the toolbar the four sit with "Says it
// sponsors visas" in one Work rights dropdown (user, 2026-11-29, the mockup). The years asked for are part of
// Experience now (experience.ts, user 2026-11-30), which reads an old maxyears link. Kept in the URL like the others;
// their parameters are sent only when on. Pure.
import type { VisaFilter } from "./constants";
import type { Trigger } from "./triggers";

export interface RequirementFilters {
  /** Hide roles whose posting says it will not sponsor. */
  noSponsor: boolean;
  /** Hide roles whose posting rules out OPT or CPT. */
  optCpt: boolean;
  /** Hide roles for citizens, permanent residents or clearance holders only. */
  noCitizenship: boolean;
  /** Hide roles whose posting says there is no relocation support. */
  relocation: boolean;
}

export const DEFAULT_REQUIREMENT_FILTERS: RequirementFilters = { noSponsor: false, optCpt: false, noCitizenship: false, relocation: false };

export const REQUIREMENTS_RPC = "fh_requirement_facets";

export const REQUIREMENTS_COPY = {
  workRights: "Work rights",
  caption: "Read from each posting; roles that don't say stay in",
  sponsorsHint: "Only roles whose posting says so",
  any: "Any",
} as const;

type Flag = "noSponsor" | "optCpt" | "noCitizenship" | "relocation";

/** The four, in the dropdown's order (after "Says it sponsors visas"): what the box says, the short form on the
 *  trigger, the chip, the URL key, the database parameter and the count's facet. */
export const WORK_RIGHTS: readonly { key: Flag; label: string; short: string; chip: string; param: string; arg: string; facet: string }[] = [
  { key: "noSponsor", label: "Hide roles that won't sponsor", short: "No won't-sponsor", chip: "Hiding roles that won't sponsor", param: "nosponsor", arg: "p_hide_no_sponsor", facet: "req_no_sponsor" },
  { key: "noCitizenship", label: "Hide citizens or clearance only", short: "No citizens-only", chip: "Hiding citizens or clearance only", param: "nocitizen", arg: "p_no_citizenship", facet: "req_no_citizenship" },
  { key: "optCpt", label: "Hide roles that rule out OPT or CPT", short: "No OPT/CPT ban", chip: "Hiding no OPT or CPT", param: "optcpt", arg: "p_opt_cpt", facet: "req_opt_cpt" },
  { key: "relocation", label: "Hide roles with no relocation support", short: "No relocation ban", chip: "Hiding no relocation support", param: "relocation", arg: "p_relocation", facet: "req_relocation" },
];
/** The URL keys and chips keep this order: sponsorship, OPT or CPT, citizenship, relocation. */
const URL_ORDER: readonly Flag[] = ["noSponsor", "optCpt", "noCitizenship", "relocation"];
const flag = (key: Flag) => WORK_RIGHTS.find((w) => w.key === key)!;
const ON = "1";
/** The old Visa dropdown's "Hide citizens-only" (visa=not_citizens_only) is now the citizenship box. */
const OLD_CITIZENS_ONLY = "not_citizens_only";
const SPONSORS_SHORT = "Sponsors visas";

export function parseRequirementFilters(params: URLSearchParams): RequirementFilters {
  const on = (key: Flag) => params.get(flag(key).param) === ON;
  return {
    noSponsor: on("noSponsor"),
    optCpt: on("optCpt"),
    noCitizenship: on("noCitizenship") || params.get("visa") === OLD_CITIZENS_ONLY,
    relocation: on("relocation"),
  };
}

/** Adds to `params` only the filters that are on. */
export function writeRequirementFilters(params: URLSearchParams, filters: RequirementFilters): void {
  for (const key of URL_ORDER) if (filters[key]) params.set(flag(key).param, ON);
}

/** The new parameters of fh_roles, fh_public_roles, fh_roles_facets and fh_requirement_facets, each only when on. */
export function requirementArgs(filters: RequirementFilters): Record<string, boolean> {
  const args: Record<string, boolean> = {};
  for (const key of URL_ORDER) if (filters[key]) args[flag(key).arg] = true;
  return args;
}

export interface RequirementChip<T> { key: string; label: string; without: T }

export function requirementChips<T extends RequirementFilters>(filters: T): RequirementChip<T>[] {
  return URL_ORDER.filter((key) => filters[key])
    .map((key) => ({ key: flag(key).param, label: flag(key).chip, without: { ...filters, [key]: false } }));
}

export const requirementNarrowing = (filters: RequirementFilters): number => URL_ORDER.filter((key) => filters[key]).length;

type WorkRightsState = RequirementFilters & { visa: VisaFilter | null };

/** The short names of what is on in Work rights, "Says it sponsors visas" first. */
function workRightsOnLabels(filters: WorkRightsState): string[] {
  return [...(filters.visa === "sponsors" ? [SPONSORS_SHORT] : []), ...WORK_RIGHTS.filter((w) => filters[w.key]).map((w) => w.short)];
}

export const workRightsOn = (filters: WorkRightsState): boolean => workRightsOnLabels(filters).length > 0;

export function workRightsTrigger(filters: WorkRightsState): Trigger {
  const on = workRightsOnLabels(filters);
  const value = on.length === 0 ? REQUIREMENTS_COPY.any : on.length === 1 ? on[0] : `${on[0]} +${on.length - 1}`;
  return { name: REQUIREMENTS_COPY.workRights, value };
}

/** How many roles each option would leave if it were on, every other filter as set. */
export interface RequirementFacets {
  noSponsor: number | null;
  optCpt: number | null;
  noCitizenship: number | null;
  relocation: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
/** The counts; rows it does not know (the old 'req_max_years' among them) and bad counts are left out. Null when the
 *  answer is not a list. */
export function readRequirementFacets(data: unknown): RequirementFacets | null {
  if (!Array.isArray(data)) return null;
  const facets: RequirementFacets = { noSponsor: null, optCpt: null, noCitizenship: null, relocation: null };
  for (const row of data) {
    if (!isRecord(row) || typeof row.value !== "string") continue;
    const n = typeof row.n === "string" && /^\d+$/.test(row.n) ? Number(row.n) : row.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0) continue;
    const box = WORK_RIGHTS.find((w) => w.facet === row.facet);
    if (box && row.value === "true") facets[box.key] = n;
  }
  return facets;
}
