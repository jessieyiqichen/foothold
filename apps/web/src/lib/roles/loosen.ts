// Why only a few roles fit (Clera study, lessons 10 and 20; user 2026-11-29): how many roles each filter in force holds
// back, on the person's side and on the companies' side, and one filter to loosen at a time, biggest gain first.
// Counts come from fh_roles_loosen (judge-extract), called only when few roles fit: one row per filter in force with
// the total there would be without it. Pure.
import { effectiveFamilies, effectiveLevels, type ProfilePicks, type RoleFilters } from "./filters";
import { ROLES_COPY } from "./copy";
import { experienceTrigger } from "./requirementFilters";
import { kindTrigger, levelTrigger, placeTrigger, postedTrigger, salaryFloorTrigger, triggerText } from "./triggers";

/** Below this many roles the page explains why; zero included. */
export const LOOSEN_BELOW = 10;
export const LOOSEN_RPC = "fh_roles_loosen";

export const LOOSEN_FILTERS = [
  "family", "level", "days", "place", "visa", "min_salary", "hide_years", "equity", "k401", "no_sponsor", "opt_cpt", "no_citizenship", "relocation", "max_years",
] as const;
export type LoosenFilter = (typeof LOOSEN_FILTERS)[number];

/** Who sets each limit: the person, or the company (applied only when the person turns its filter on). */
const COMPANY_SIDE: ReadonlySet<LoosenFilter> = new Set(["visa", "hide_years", "no_sponsor", "opt_cpt", "no_citizenship", "relocation"]);

export const LOOSEN_COPY = {
  title: (n: number) => (n === 0 ? "No roles fit all your filters" : `Only ${n} ${n === 1 ? "role fits" : "roles fit"} all your filters`),
  line: "Foothold shows roles inside these filters only, so nothing new appears until one loosens",
  yours: "Your filters",
  company: "What companies ask for · set by each team",
  heldBack: (n: number) => `${n.toLocaleString("en-US")} held back`,
  overlap: "A role can miss more than one, so the numbers overlap",
  loosen: "Loosen one filter, biggest gain first",
  profileStays: "Your profile stays as it is",
  todayLink: "See why on Jobs",
  failed: "Couldn't count what holds roles back, try again in a moment",
  labels: {
    hide_years: "Needs 3+ years",
    notSponsoring: "Doesn't say it sponsors visas",
    citizensOnly: "US citizens only",
    no_sponsor: "Won't sponsor visas",
    no_citizenship: "Citizens or security clearance only",
    opt_cpt: "No OPT or CPT",
    relocation: "No relocation support",
  },
  keys: {
    family: "Any kind of work", level: "Any level", days: "Any time", place: "Anywhere", min_salary: "Any salary",
    hide_years: "Show roles needing years", no_sponsor: "Include roles that won't sponsor", opt_cpt: "Include roles ruling out OPT or CPT",
    relocation: "Include roles with no relocation support", max_years: "Any experience", equity: "Include roles without equity", k401: "Include roles without 401(k)", visaSponsors: "Include roles not stating sponsorship", visaCitizens: "Include citizens-only roles",
  },
} as const;

export interface LoosenRow { filter: LoosenFilter; n: number }
export interface Reason { filter: LoosenFilter; label: string; heldBack: number }
export interface Gain { filter: LoosenFilter; label: string; gain: number; without: RoleFilters }
export interface LoosenReport { yours: Reason[]; company: Reason[]; gains: Gain[] }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The rows fh_roles_loosen answered; unknown filters and bad counts left out. Null when the answer is not a list. */
export function readLoosen(data: unknown): LoosenRow[] | null {
  if (!Array.isArray(data)) return null;
  return data.flatMap((row): LoosenRow[] => {
    if (!isRecord(row)) return [];
    const n = typeof row.n === "string" && /^\d+$/.test(row.n) ? Number(row.n) : row.n;
    const known = (LOOSEN_FILTERS as readonly unknown[]).includes(row.filter);
    return known && typeof n === "number" && Number.isInteger(n) && n >= 0 ? [{ filter: row.filter as LoosenFilter, n }] : [];
  });
}

export const shouldExplain = (total: number): boolean => total < LOOSEN_BELOW;

/** A filter's name on the report: the person's filters as their trigger reads, the companies' as what they ask for. */
function labelOf(filter: LoosenFilter, filters: RoleFilters, profile: ProfilePicks): string {
  switch (filter) {
    case "family": return triggerText(kindTrigger(effectiveFamilies(filters, profile)));
    case "level": return triggerText(levelTrigger(effectiveLevels(filters, profile)));
    case "days": return triggerText(postedTrigger(filters.days));
    case "place": return triggerText(placeTrigger(filters.place));
    case "min_salary": return triggerText(salaryFloorTrigger(filters.minSalary));
    case "equity": return ROLES_COPY.equity;
    case "k401": return ROLES_COPY.k401;
    case "max_years": return triggerText(experienceTrigger(filters.maxYears));
    case "visa": return filters.visa === "sponsors" ? LOOSEN_COPY.labels.notSponsoring : LOOSEN_COPY.labels.citizensOnly;
    default: return LOOSEN_COPY.labels[filter];
  }
}

/** What dropping one filter means for the filters, and the key's words; null for a filter this page cannot change. */
function dropOf(filter: LoosenFilter, filters: RoleFilters): { label: string; without: RoleFilters } | null {
  const keys = LOOSEN_COPY.keys;
  switch (filter) {
    case "family": return { label: keys.family, without: { ...filters, families: [] } };
    case "level": return { label: keys.level, without: { ...filters, levels: [] } };
    case "days": return { label: keys.days, without: { ...filters, days: null } };
    case "place": return { label: keys.place, without: { ...filters, place: "" } };
    case "min_salary": return { label: keys.min_salary, without: { ...filters, minSalary: null } };
    case "hide_years": return { label: keys.hide_years, without: { ...filters, hideYears: false } };
    case "equity": return { label: keys.equity, without: { ...filters, equity: false } };
    case "k401": return { label: keys.k401, without: { ...filters, k401: false } };
    case "no_sponsor": return { label: keys.no_sponsor, without: { ...filters, noSponsor: false } };
    case "opt_cpt": return { label: keys.opt_cpt, without: { ...filters, optCpt: false } };
    case "no_citizenship": return { label: keys.visaCitizens, without: { ...filters, noCitizenship: false } };
    case "relocation": return { label: keys.relocation, without: { ...filters, relocation: false } };
    case "max_years": return { label: keys.max_years, without: { ...filters, maxYears: null } };
    case "visa": return { label: filters.visa === "sponsors" ? keys.visaSponsors : keys.visaCitizens, without: { ...filters, visa: null } };
    default: return null;
  }
}

/** The two groups, in the order filters come back, and the loosen keys, biggest gain first. A filter that holds
 *  nothing back is left out. */
export function loosenReport(rows: readonly LoosenRow[], total: number, filters: RoleFilters, profile: ProfilePicks): LoosenReport {
  const held = rows.map((row) => ({ filter: row.filter, heldBack: Math.max(0, row.n - total) })).filter((row) => row.heldBack > 0);
  const reason = (row: { filter: LoosenFilter; heldBack: number }): Reason => ({ filter: row.filter, label: labelOf(row.filter, filters, profile), heldBack: row.heldBack });
  const gains = held.flatMap((row): Gain[] => {
    const drop = dropOf(row.filter, filters);
    return drop ? [{ filter: row.filter, label: drop.label, gain: row.heldBack, without: drop.without }] : [];
  }).sort((a, b) => b.gain - a.gain);
  return {
    yours: held.filter((row) => !COMPANY_SIDE.has(row.filter)).map(reason).sort((a, b) => order(a.filter) - order(b.filter)),
    company: held.filter((row) => COMPANY_SIDE.has(row.filter)).map(reason),
    gains,
  };
}

/** The person's side in the toolbar's order: kind, level, posted, location, salary, equity, 401(k), years. */
const order = (filter: LoosenFilter) => ["family", "level", "days", "place", "min_salary", "equity", "k401", "max_years"].indexOf(filter);
