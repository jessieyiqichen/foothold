// Questions about a company, each answered from Foothold's own counts of its open roles (Clera study item 9, lead
// 2026-11-29). No model writes these: every sentence is a template filled with numbers from the roles on the page, and
// a question the roles cannot answer is left out. A posting with no signal may say nothing or may not have been read
// yet, so the answers say "Foothold found nothing", never "the posting does not say" (review, 2026-11-29). Pure.
import { ageLine, daysBetween } from "../cards/age";
import type { CardRole } from "../cards/types";
import { FRESH_DAYS } from "../matches/constants";
import { FAMILIES, type Family } from "../profile/roles";
import { CURRENCY_SIGNS, NEEDS_YEARS_MIN } from "../signals/constants";

export interface FaqItem {
  key: "count" | "levels" | "pay" | "visa" | "years" | "posted";
  question: string;
  answer: string;
}

/** How many kinds of work the count answer names before "and N more". */
export const FAQ_FAMILIES_NAMED = 3;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "1 says" / "2 say": a count and its verb. */
const says = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const joinAnd = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
const familyLabel = (id: Family) => FAMILIES.find((f) => f.id === id)?.label ?? id;

/** The roles the count covers: posted in the last 60 days, or undated (a Hacker News post), as fh_open_role_count. */
const counted = (roles: readonly CardRole[], now: Date) =>
  roles.filter((r) => r.postedAt === null || Number.isNaN(Date.parse(r.postedAt)) || daysBetween(new Date(r.postedAt), now) <= FRESH_DAYS);

/** "4 in Engineering, 3 in Product and 2 more": the biggest kinds of work first, ties in the shared list's order; the
 *  rest of `total` is "more". */
export function familySplit(roles: readonly CardRole[], total: number): string {
  const counts = new Map<Family, number>();
  for (const role of roles) if (role.family && role.family !== "other") counts.set(role.family, (counts.get(role.family) ?? 0) + 1);
  const order = (id: Family) => FAMILIES.findIndex((f) => f.id === id);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || order(a[0]) - order(b[0])).slice(0, FAQ_FAMILIES_NAMED);
  if (top.length === 0) return "";
  const rest = total - top.reduce((sum, [, n]) => sum + n, 0);
  return joinAnd([...top.map(([id, n]) => `${n} in ${familyLabel(id)}`), ...(rest > 0 ? [`${rest} more`] : [])]);
}

interface Basis {
  name: string;
  roles: readonly CardRole[];
  total: number;
  /** "Of the 4 roles" or, when fewer are listed than counted, "Of the 2 roles listed here". */
  of: string;
}

function countItem({ name, roles, total }: Basis): FaqItem {
  const split = familySplit(roles, total);
  const base = `${plural(total, "open role")} posted in the last ${FRESH_DAYS} days`;
  return { key: "count", question: `How many roles is ${name} hiring for?`, answer: split ? `${base}: ${split}` : base };
}

function levelsItem({ name, roles, of }: Basis): FaqItem {
  const entry = roles.filter((r) => r.level === "entry").length;
  const intern = roles.filter((r) => r.level === "intern").length;
  const parts = [
    entry > 0 ? says(entry, "is a new grad or junior role", "are new grad or junior roles") : null,
    intern > 0 ? says(intern, "is an internship", "are internships") : null,
  ].filter((p): p is string => p !== null);
  const answer = parts.length === 0 ? `${of}, none says new grad, junior or intern in its title` : `${of}, ${joinAnd(parts)}, read from the job titles`;
  return { key: "levels", question: `Does ${name} hire new grads?`, answer };
}

/** The yearly base pay in the commonest currency: how many roles give it and their range; null when none does. */
function yearlyRange(roles: readonly CardRole[]): string | null {
  const yearly = roles.map((r) => r.signals?.salary).filter((s): s is NonNullable<typeof s> => !!s && s.period === "year" && !s.ote);
  const tally = new Map<string, number>();
  for (const s of yearly) tally.set(s.currency, (tally.get(s.currency) ?? 0) + 1);
  const currency = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const inIt = yearly.filter((s) => s.currency === currency);
  const values = inIt.flatMap((s) => [s.min, s.max]).filter((n): n is number => typeof n === "number");
  if (!currency || values.length === 0) return null;
  const sign = CURRENCY_SIGNS[currency] ?? `${currency} `;
  const k = (n: number) => `${sign}${Math.round(n / 1000)}k`;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return `${says(inIt.length, "gives", "give")} a yearly base in ${currency}, ${low === high ? k(low) : `from ${k(low)} to ${k(high)}`}`;
}

function payItem({ roles, of }: Basis): FaqItem | null {
  const stated = roles.filter((r) => r.signals?.salary).length;
  if (stated === 0) return null;
  const range = yearlyRange(roles);
  return { key: "pay", question: "Do the postings say what they pay?", answer: `${of}, ${says(stated, "states", "state")} pay${range ? `; ${range}` : ""}` };
}

function visaItem({ name, roles, of }: Basis): FaqItem | null {
  const said = roles.map((r) => r.signals?.visa?.value).filter(Boolean);
  if (said.length === 0) return null;
  const yes = said.filter((v) => v === "sponsors").length;
  const no = said.length - yes;
  const silent = roles.length - said.length;
  const parts = [
    yes > 0 ? `${says(yes, "says it sponsors", "say they sponsor")} visas` : null,
    no > 0 ? says(no, "says it does not sponsor", "say they do not sponsor") : null,
  ].filter((p): p is string => p !== null);
  const rest = silent > 0 ? `; Foothold found nothing on visas in the other ${silent}` : "";
  return { key: "visa", question: `Does ${name} sponsor visas?`, answer: `${of}, ${joinAnd(parts)}${rest}` };
}

function yearsItem({ roles, of }: Basis): FaqItem | null {
  if (!roles.some((r) => r.signals?.years)) return null;
  const many = (r: CardRole) => (r.signals?.years?.min ?? 0) >= NEEDS_YEARS_MIN;
  const required = roles.filter((r) => many(r) && r.signals?.years?.required).length;
  const preferred = roles.filter((r) => many(r) && !r.signals?.years?.required).length;
  const question = "How much experience do they ask for?";
  if (required + preferred === 0) return { key: "years", question, answer: `${of}, none asks for ${NEEDS_YEARS_MIN} or more years` };
  const parts = [
    required > 0 ? `${says(required, "requires", "require")} ${NEEDS_YEARS_MIN} or more years` : null,
    preferred > 0 ? `${says(preferred, "prefers", "prefer")} ${NEEDS_YEARS_MIN} or more${required > 0 ? "" : " years"}` : null,
  ].filter((p): p is string => p !== null);
  const other = roles.length - required - preferred;
  const rest = other > 0 ? `; the other ${other} ${other === 1 ? "asks" : "ask"} for less, or Foothold found nothing` : "";
  return { key: "years", question, answer: `${of}, ${joinAnd(parts)}${rest}` };
}

function postedItem({ name, roles }: Basis, now: Date): FaqItem | null {
  const dates = roles.map((r) => r.postedAt).filter((d): d is string => !!d && !Number.isNaN(Date.parse(d))).sort();
  if (dates.length === 0) return null;
  const newest = ageLine(dates[dates.length - 1], now);
  return { key: "posted", question: `When did ${name} last post a role?`, answer: newest.charAt(0).toUpperCase() + newest.slice(1) };
}

/** The questions the company's open roles can answer, in a fixed order; none when it has no open role. `total` is the
 *  page's own count (fh_open_role_count, shown in the facts), which can be more than the roles listed: a role not yet
 *  labelled is counted but not listed. */
export function companyFaq(name: string, roles: readonly CardRole[], now: Date = new Date(), total: number | null = null): FaqItem[] {
  const listed = counted(roles, now);
  if (listed.length === 0) return [];
  const count = Math.max(total ?? listed.length, listed.length);
  const of = `Of the ${plural(listed.length, "role")}${listed.length < count ? " listed here" : ""}`;
  const basis: Basis = { name, roles: listed, total: count, of };
  const items = [countItem(basis), levelsItem(basis), payItem(basis), visaItem(basis), yearsItem(basis), postedItem(basis, now)];
  return items.filter((item): item is FaqItem => item !== null);
}
