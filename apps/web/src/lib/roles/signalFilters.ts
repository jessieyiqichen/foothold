// The filters on what a posting's own text says (docs/judge-signals.md): visa, minimum salary, equity, 401(k). Kept in
// the URL like the others. Their database parameters are sent only when a filter is on (null means off on the server),
// so a database that predates them still answers the unfiltered list. "Hide roles needing years of experience" is
// folded into Experience (experience.ts, user 2026-11-30): leaving 3–5 and 6+ unpicked hides the same roles, and an
// old years=hide link is read there. Pure.
import { SALARY_CHOICES, VISA_FILTERS, type SalaryChoice, type VisaFilter } from "./constants";
import { ROLES_COPY } from "./copy";

export interface SignalFilters {
  visa: VisaFilter | null;
  /** USD a year; null: any. */
  minSalary: SalaryChoice;
  equity: boolean;
  k401: boolean;
}

export const DEFAULT_SIGNAL_FILTERS: SignalFilters = { visa: null, minSalary: null, equity: false, k401: false };

const KEYS = { visa: "visa", minSalary: "salary", equity: "equity", k401: "401k" } as const;
const ON = "1";

const salaryParam = (n: number): string => `${n / 1000}k`;

function parseSalary(raw: string | null): SalaryChoice {
  return SALARY_CHOICES.find((n) => salaryParam(n) === raw) ?? null;
}

export function parseSignalFilters(params: URLSearchParams): SignalFilters {
  const visa = params.get(KEYS.visa);
  return {
    visa: (VISA_FILTERS as readonly (string | null)[]).includes(visa) ? (visa as VisaFilter) : null,
    minSalary: parseSalary(params.get(KEYS.minSalary)),
    equity: params.get(KEYS.equity) === ON,
    k401: params.get(KEYS.k401) === ON,
  };
}

/** Adds to `params` only what differs from the defaults. */
export function writeSignalFilters(params: URLSearchParams, filters: SignalFilters): void {
  if (filters.visa) params.set(KEYS.visa, filters.visa);
  if (filters.minSalary !== null) params.set(KEYS.minSalary, salaryParam(filters.minSalary));
  if (filters.equity) params.set(KEYS.equity, ON);
  if (filters.k401) params.set(KEYS.k401, ON);
}

/** The parameters of fh_roles, fh_public_roles and fh_roles_facets, each only when its filter is on. p_hide_years is
 *  never sent: Experience does its work. */
export function signalArgs(filters: SignalFilters) {
  return {
    ...(filters.visa ? { p_visa: filters.visa } : {}),
    ...(filters.minSalary !== null ? { p_min_salary: filters.minSalary } : {}),
    ...(filters.equity ? { p_equity: true } : {}),
    ...(filters.k401 ? { p_k401: true } : {}),
  };
}

export const salaryChoiceLabel = (n: SalaryChoice): string => (n === null ? ROLES_COPY.any : `$${n / 1000}k`);
export const salaryTrigger = (n: SalaryChoice): string => (n === null ? ROLES_COPY.minSalary : `${salaryChoiceLabel(n)}+`);

export interface SignalChip<T> { key: string; label: string; without: T }

/** What the person set here, in the toolbar's order. */
export function signalChips<T extends SignalFilters>(filters: T): SignalChip<T>[] {
  const chips: SignalChip<T>[] = [];
  if (filters.visa) {
    chips.push({ key: "visa", label: filters.visa === "sponsors" ? ROLES_COPY.visaSponsors : ROLES_COPY.hidingCitizens, without: { ...filters, visa: null } });
  }
  if (filters.minSalary !== null) chips.push({ key: "salary", label: `Salary ${salaryTrigger(filters.minSalary)}`, without: { ...filters, minSalary: null } });
  if (filters.equity) chips.push({ key: "equity", label: ROLES_COPY.equity, without: { ...filters, equity: false } });
  if (filters.k401) chips.push({ key: "401k", label: ROLES_COPY.k401, without: { ...filters, k401: false } });
  return chips;
}

/** How many signal filters narrow the list. */
export function signalNarrowing(filters: SignalFilters): number {
  return [filters.visa !== null, filters.minSalary !== null, filters.equity, filters.k401].filter(Boolean).length;
}
