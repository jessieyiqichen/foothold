// The counts beside each option in the filter dropdowns, from fh_roles_facets. Each facet's counts ignore its own
// filter (data-scout's contract), so a count says how many roles that choice would show.
// The 'level' rows the database still sends for the old app are left out: Experience replaced Level (experience.ts).
import { FAMILIES } from "../profile/roles";
import { EXPERIENCE, experienceMask, type Experience } from "./experience";

export interface Facets {
  family: Map<string, number>;
  experience: Map<string, number>;
  /** Roles in any of a set of buckets, by the set's bits ("1" to "31", experienceMask), each role counted once. */
  experienceAny: Map<string, number>;
  days: Map<string, number>;
}

const MASKS = Array.from({ length: experienceMask([]) }, (_, i) => String(i + 1));
const KNOWN: Record<keyof Facets, ReadonlySet<string>> = {
  family: new Set(FAMILIES.map((f) => f.id)),
  experience: new Set(EXPERIENCE.map((e) => e.id)),
  experienceAny: new Set(MASKS),
  days: new Set(["7", "30", "60", "any"]),
};
/** The database's facet names, where they differ from the field. */
const FIELD: Record<string, keyof Facets> = { family: "family", experience: "experience", experience_any: "experienceAny", days: "days" };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** The counts by facet and value; rows it does not know are left out. Null when the answer is not a list. */
export function readFacets(data: unknown): Facets | null {
  if (!Array.isArray(data)) return null;
  const facets: Facets = { family: new Map(), experience: new Map(), experienceAny: new Map(), days: new Map() };
  for (const row of data) {
    if (!isRecord(row)) continue;
    const { facet, value } = row;
    const n = typeof row.n === "string" && /^\d+$/.test(row.n) ? Number(row.n) : row.n;
    const field = typeof facet === "string" && Object.hasOwn(FIELD, facet) ? FIELD[facet] : null;
    if (!field || typeof value !== "string") continue;
    if (!KNOWN[field].has(value) || typeof n !== "number" || !Number.isInteger(n) || n < 0) continue;
    facets[field].set(value, n);
  }
  return facets;
}

/** How many roles the picked values would show: their counts added, since each role has one kind of work, or every
 *  value's when none is picked, since none picked is no filter. Not for Experience: one role (company and title) can
 *  have postings in two buckets, so use experienceTotal. */
export function pickedTotal(counts: Map<string, number>, picked: readonly string[]): number {
  const values = picked.length > 0 ? picked : [...counts.keys()];
  return values.reduce((sum, value) => sum + (counts.get(value) ?? 0), 0);
}

/** How many roles the picked buckets would show, each role once: the database's count for that set. Null when it was
 *  not sent (an older database), so the key says Show roles rather than a wrong number. */
export const experienceTotal = (facets: Facets, picked: readonly Experience[]): number | null =>
  facets.experienceAny.get(String(experienceMask(picked))) ?? null;
