// What each company asks for, read from the posting (fh-judge-extract, user 2026-11-29): four work-rights filters and
// the most years asked for. Each one on hides only roles whose posting says the opposite; roles that say nothing, say
// it unclearly or are not read yet stay in (data-scout's 20261129300100_foothold_requirements_filters.sql). In the
// toolbar the four sit with "Says it sponsors visas" in one Work rights dropdown, and the years in Experience (user,
// 2026-11-29, the mockup). Kept in the URL like the others; their parameters are sent only when on. Pure.
import type { VisaFilter } from "./constants";
import type { Trigger } from "./triggers";

export const MAX_YEARS_CHOICES = [1, 3, 5, 9] as const;
export type MaxYears = (typeof MAX_YEARS_CHOICES)[number] | null;

export interface RequirementFilters {
  /** Hide roles whose posting says it will not sponsor. */
  noSponsor: boolean;
  /** Hide roles whose posting rules out OPT or CPT. */
  optCpt: boolean;
  /** Hide roles for citizens, permanent residents or clearance holders only. */
  noCitizenship: boolean;
  /** Hide roles whose posting says there is no relocation support. */
  relocation: boolean;
  /** Hide roles that require more years than this; null: any. */
  maxYears: MaxYears;
}

export const DEFAULT_REQUIREMENT_FILTERS: RequirementFilters = { noSponsor: false, optCpt: false, noCitizenship: false, relocation: false, maxYears: null };

export const REQUIREMENTS_RPC = "fh_requirement_facets";

export const REQUIREMENTS_COPY = {
  workRights: "Work rights",
  experience: "Experience",
  caption: "Read from each posting; roles that don't say stay in",
  sponsorsHint: "Only roles whose posting says so",
  any: "Any",
  upTo: (n: number) => `Up to ${n} ${n === 1 ? "year" : "years"}`,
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
const YEARS_KEY = "maxyears";
const ON = "1";
/** The old Visa dropdown's "Hide citizens-only" (visa=not_citizens_only) is now the citizenship box. */
const OLD_CITIZENS_ONLY = "not_citizens_only";
const SPONSORS_SHORT = "Sponsors visas";

export function parseRequirementFilters(params: URLSearchParams): RequirementFilters {
  const on = (key: Flag) => params.get(flag(key).param) === ON;
  const years = Number(params.get(YEARS_KEY));
  return {
    noSponsor: on("noSponsor"),
    optCpt: on("optCpt"),
    noCitizenship: on("noCitizenship") || params.get("visa") === OLD_CITIZENS_ONLY,
    relocation: on("relocation"),
    maxYears: (MAX_YEARS_CHOICES as readonly number[]).includes(years) ? (years as MaxYears) : null,
  };
}

/** Adds to `params` only the filters that are on. */
export function writeRequirementFilters(params: URLSearchParams, filters: RequirementFilters): void {
  for (const key of URL_ORDER) if (filters[key]) params.set(flag(key).param, ON);
  if (filters.maxYears !== null) params.set(YEARS_KEY, String(filters.maxYears));
}

/** The new parameters of fh_roles, fh_public_roles, fh_roles_facets and fh_requirement_facets, each only when on. */
export function requirementArgs(filters: RequirementFilters): Record<string, boolean | number> {
  const args: Record<string, boolean | number> = {};
  for (const key of URL_ORDER) if (filters[key]) args[flag(key).arg] = true;
  if (filters.maxYears !== null) args.p_max_years = filters.maxYears;
  return args;
}

export interface RequirementChip<T> { key: string; label: string; without: T }

export function requirementChips<T extends RequirementFilters>(filters: T): RequirementChip<T>[] {
  const chips: RequirementChip<T>[] = URL_ORDER.filter((key) => filters[key])
    .map((key) => ({ key: flag(key).param, label: flag(key).chip, without: { ...filters, [key]: false } }));
  if (filters.maxYears !== null) chips.push({ key: YEARS_KEY, label: REQUIREMENTS_COPY.upTo(filters.maxYears), without: { ...filters, maxYears: null } });
  return chips;
}

export const requirementNarrowing = (filters: RequirementFilters): number =>
  URL_ORDER.filter((key) => filters[key]).length + (filters.maxYears !== null ? 1 : 0);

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

export const experienceTrigger = (maxYears: MaxYears): Trigger =>
  ({ name: REQUIREMENTS_COPY.experience, value: maxYears === null ? REQUIREMENTS_COPY.any : REQUIREMENTS_COPY.upTo(maxYears) });

/** How many roles each option would leave if it were on, every other filter as set. */
export interface RequirementFacets {
  noSponsor: number | null;
  optCpt: number | null;
  noCitizenship: number | null;
  relocation: number | null;
  /** By "1", "3", "5", "9". */
  maxYears: Map<string, number>;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const YEARS_VALUES: ReadonlySet<string> = new Set(MAX_YEARS_CHOICES.map(String));

/** The counts; rows it does not know and bad counts are left out. Null when the answer is not a list. */
export function readRequirementFacets(data: unknown): RequirementFacets | null {
  if (!Array.isArray(data)) return null;
  const facets: RequirementFacets = { noSponsor: null, optCpt: null, noCitizenship: null, relocation: null, maxYears: new Map() };
  for (const row of data) {
    if (!isRecord(row) || typeof row.value !== "string") continue;
    const n = typeof row.n === "string" && /^\d+$/.test(row.n) ? Number(row.n) : row.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0) continue;
    const box = WORK_RIGHTS.find((w) => w.facet === row.facet);
    if (box && row.value === "true") facets[box.key] = n;
    else if (row.facet === "req_max_years" && YEARS_VALUES.has(row.value)) facets.maxYears.set(row.value, n);
  }
  return facets;
}
