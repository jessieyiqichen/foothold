// All roles' filters, kept in the URL so back and refresh keep them. Kind of work and experience start from the
// person's profile (no key in the URL) until they are changed here; changing them here never changes the profile. An
// empty key (`kind=`) means no filter. Everything here is pure.
import { FAMILIES, type Family, type Level } from "../profile/roles";
import { DAY_CHOICES, DEFAULT_DAYS, MAX_TEXT, REMOTE_PLACE, ROLES_PAGE_SIZE, SORTS, type DayChoice, type Sort } from "./constants";
import { experienceArgs, experienceLabel, levelsToExperience, parseExperience, writeExperience, type Experience } from "./experience";
import { DEFAULT_SIGNAL_FILTERS, parseSignalFilters, signalArgs, signalChips, signalNarrowing, writeSignalFilters, type SignalFilters } from "./signalFilters";
import {
  DEFAULT_REQUIREMENT_FILTERS, parseRequirementFilters, requirementArgs, requirementChips, requirementNarrowing, workRightsOn, writeRequirementFilters,
  type RequirementFilters,
} from "./requirementFilters";

/** The search, the profile-led filters, what the posting's own text says (signalFilters.ts) and what each company asks
 *  for (requirementFilters.ts). */
export interface RoleFilters extends SignalFilters, RequirementFilters {
  query: string;
  /** null: as on the profile. */
  families: Family[] | null;
  /** null: as on the profile (its levels as buckets, experience.ts). */
  experience: Experience[] | null;
  /** null: any age. */
  days: DayChoice;
  place: string;
  sort: Sort;
}

/** The profile's kinds of work and levels; the levels give Experience's default picks. */
export interface ProfilePicks {
  families: readonly Family[];
  levels: readonly Level[];
}

export const DEFAULT_FILTERS: RoleFilters = { query: "", families: null, experience: null, days: DEFAULT_DAYS, place: "", sort: "fit", ...DEFAULT_SIGNAL_FILTERS, ...DEFAULT_REQUIREMENT_FILTERS };

const KEYS = { query: "q", families: "kind", days: "posted", place: "place", sort: "sort" } as const;
const text = (value: string | null) => (value ?? "").trim().slice(0, MAX_TEXT);

function pickList<T extends string>(raw: string | null, known: readonly { id: T }[]): T[] | null {
  if (raw === null) return null;
  const wanted = new Set(raw.split(",").map((part) => part.trim()));
  return known.map((option) => option.id).filter((id) => wanted.has(id));
}

function parseDays(raw: string | null): DayChoice {
  if (raw === "any") return null;
  const days = Number(raw);
  return (DAY_CHOICES as readonly (number | null)[]).includes(days) && raw !== null ? (days as DayChoice) : DEFAULT_DAYS;
}

export function parseFilters(params: URLSearchParams): RoleFilters {
  const sort = params.get(KEYS.sort);
  const signals = parseSignalFilters(params);
  return {
    query: text(params.get(KEYS.query)),
    families: pickList(params.get(KEYS.families), FAMILIES),
    experience: parseExperience(params),
    days: parseDays(params.get(KEYS.days)),
    place: text(params.get(KEYS.place)),
    sort: (SORTS as readonly string[]).includes(sort ?? "") ? (sort as Sort) : "fit",
    ...signals,
    // The old Visa dropdown's "Hide citizens-only" is the citizenship box now (parseRequirementFilters)
    visa: signals.visa === "sponsors" ? "sponsors" : null,
    ...parseRequirementFilters(params),
  };
}

/** The query string for the filters, with only what differs from the defaults. */
export function filtersToQuery(filters: RoleFilters): string {
  const params = new URLSearchParams();
  if (filters.query) params.set(KEYS.query, filters.query);
  if (filters.families !== null) params.set(KEYS.families, filters.families.join(","));
  writeExperience(params, filters.experience);
  if (filters.days !== DEFAULT_DAYS) params.set(KEYS.days, filters.days === null ? "any" : String(filters.days));
  if (filters.place) params.set(KEYS.place, filters.place);
  if (filters.sort !== "fit") params.set(KEYS.sort, filters.sort);
  writeSignalFilters(params, filters);
  writeRequirementFilters(params, filters);
  return params.toString().replace(/%2C/g, ",");
}

export const effectiveFamilies = (filters: RoleFilters, profile: ProfilePicks): Family[] => [...(filters.families ?? profile.families)];
export const effectiveExperience = (filters: RoleFilters, profile: ProfilePicks): Experience[] =>
  [...(filters.experience ?? levelsToExperience(profile.levels))];

export function isFiltering(filters: RoleFilters, profile: ProfilePicks) {
  return {
    families: effectiveFamilies(filters, profile).length > 0,
    experience: effectiveExperience(filters, profile).length > 0,
    days: filters.days !== null,
    place: filters.place !== "",
    visa: filters.visa !== null,
    salary: filters.minSalary !== null,
    equity: filters.equity,
    k401: filters.k401,
    workRights: workRightsOn(filters),
  };
}

export const applyChange = (filters: RoleFilters, change: Partial<RoleFilters>): RoleFilters => ({ ...filters, ...change });

const NO_LEVELS: readonly string[] = [];

/** Every filter off; the sort stays, since it does not filter. */
export const clearAll = (filters: RoleFilters): RoleFilters =>
  ({ ...DEFAULT_FILTERS, families: [], experience: [], days: null, sort: filters.sort });

export const isRemote = (place: string): boolean => place.trim().toLowerCase() === REMOTE_PLACE;
export const daysLabel = (days: DayChoice): string => (days === null ? "Any time" : `Last ${days} days`);

export interface Chip {
  key: string;
  label: string;
  /** The filters with this one taken off. */
  without: RoleFilters;
}

/** What the person changed here, in the toolbar's order, each with the filters as they would be without it. The
 *  profile's own kinds of work and experience and the default 60 days are not chips: the triggers already show them, and
 *  seven chips for the defaults read as clutter (user, 2026-11-16). Any time filters nothing, so it has no chip. */
export function activeChips(filters: RoleFilters, profile: ProfilePicks): Chip[] {
  const chips: Chip[] = [];
  if (filters.query) chips.push({ key: "q", label: `“${filters.query}”`, without: { ...filters, query: "" } });
  if (filters.families !== null) {
    const families = effectiveFamilies(filters, profile);
    for (const id of families) {
      chips.push({ key: `kind-${id}`, label: FAMILIES.find((f) => f.id === id)?.label ?? id, without: { ...filters, families: families.filter((f) => f !== id) } });
    }
  }
  if (filters.experience !== null) {
    const picked = effectiveExperience(filters, profile);
    for (const id of picked) chips.push({ key: `exp-${id}`, label: experienceLabel(id), without: { ...filters, experience: picked.filter((e) => e !== id) } });
  }
  if (filters.days !== null && filters.days !== DEFAULT_DAYS) chips.push({ key: "posted", label: daysLabel(filters.days), without: { ...filters, days: DEFAULT_DAYS } });
  if (filters.place) chips.push({ key: "place", label: isRemote(filters.place) ? "Remote" : `Place: ${filters.place}`, without: { ...filters, place: "" } });
  return [...chips, ...signalChips(filters), ...requirementChips(filters)];
}


/** Every filter that narrows the list, the profile's picks included: the number on the phone's Filters button. */
export function narrowingCount(filters: RoleFilters, profile: ProfilePicks): number {
  const on = isFiltering(filters, profile);
  return effectiveFamilies(filters, profile).length + effectiveExperience(filters, profile).length + (on.days ? 1 : 0) + (on.place ? 1 : 0)
    + signalNarrowing(filters) + requirementNarrowing(filters);
}

const placeArg = (place: string): string | null => (place.trim() ? (isRemote(place) ? REMOTE_PLACE : place.trim()) : null);

/** fh_roles_facets' arguments: null kinds of work mean the profile's, read by the database itself. The title level no
 *  longer filters (an empty p_levels); Experience is sent as buckets, worked out here from `levels`, the profile's,
 *  when the person has not changed it (the database never reads it from the profile). The posting filters' parameters
 *  are added only when on. */
export function facetsArgs(filters: RoleFilters, levels: readonly string[] = NO_LEVELS) {
  const experience = filters.experience ?? levelsToExperience(levels);
  return {
    p_families: filters.families, p_levels: [] as string[], p_days: filters.days,
    p_query: filters.query.trim() || null, p_place: placeArg(filters.place),
    ...experienceArgs(experience),
    ...signalArgs(filters),
    ...requirementArgs(filters),
  };
}

export const rolesArgs = (filters: RoleFilters, offset: number, levels: readonly string[] = NO_LEVELS) =>
  ({ ...facetsArgs(filters, levels), p_sort: filters.sort, p_limit: ROLES_PAGE_SIZE, p_offset: offset });
