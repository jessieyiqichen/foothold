// One Experience filter on Jobs (user, 2026-11-30): it replaces Level (read from the title) and Up to N years (read
// from the posting). Five buckets; the rule is the database's fh_experience_bucket
// (supabase/migrations/20261201420000_foothold_experience_filter.sql), written here once as data (EXPERIENCE_RULE) so
// experience-migration.test.ts can check the SQL says the same. The profile's levels give the default picks; an old
// link with level, maxyears or years still loads. Pure.

export const EXPERIENCE = [
  { id: "intern", label: "Internship", short: "Internship" },
  { id: "new_grad", label: "New grad, 0–2 years", short: "New grad" },
  { id: "years_3_5", label: "3–5 years", short: "3–5 years" },
  { id: "years_6_plus", label: "6+ years", short: "6+ years" },
  { id: "not_stated", label: "Not stated", short: "Not stated" },
] as const;
export type Experience = (typeof EXPERIENCE)[number]["id"];

/** No full stops (experience.test.ts). */
export const EXPERIENCE_COPY = {
  name: "Experience",
  caption: "Years the posting asks for, or else the job title",
} as const;

/** The bucket rule, in the order it is applied. To change it, change this and fh_experience_bucket together (the
 *  migration test fails until both agree):
 *  1. titleFirst: a title level that wins whatever the years;
 *  2. fewYearsTitle: a title level whose posting states up to `upTo` years still goes to this bucket, never New grad
 *     (a Senior, Staff or management title asking 2 years or fewer: 3–5, the user's word, 2026-11-30);
 *  3. yearsCuts: the years the posting states (fh_posting_signals.years_min), each cut "up to N", then yearsAbove;
 *  4. titleFallback: with no years stated, the title's level (senior went to 3–5 on the user's word, 2026-11-30);
 *  5. none: neither. */
export const EXPERIENCE_RULE = {
  titleFirst: { intern: "intern" },
  fewYearsTitle: { upTo: 2, titles: { senior: "years_3_5", management: "years_3_5" } },
  yearsCuts: [{ upTo: 2, bucket: "new_grad" }, { upTo: 5, bucket: "years_3_5" }],
  yearsAbove: "years_6_plus",
  titleFallback: { entry: "new_grad", senior: "years_3_5", management: "years_6_plus" },
  none: "not_stated",
} as const satisfies {
  titleFirst: Record<string, Experience>;
  fewYearsTitle: { upTo: number; titles: Record<string, Experience> };
  yearsCuts: readonly { upTo: number; bucket: Experience }[];
  yearsAbove: Experience;
  titleFallback: Record<string, Experience>;
  none: Experience;
};

const KEY = "exp";
const ORDER: readonly Experience[] = EXPERIENCE.map((o) => o.id);
const inOrder = (picked: ReadonlySet<string>): Experience[] => ORDER.filter((id) => picked.has(id));
const lookup = (table: Readonly<Record<string, Experience>>, level: string | null): Experience | undefined =>
  (level !== null && Object.hasOwn(table, level) ? table[level] : undefined);

/** The bucket a posting falls in, by EXPERIENCE_RULE. */
export function experienceOf(level: string | null, yearsMin: number | null): Experience {
  const rule = EXPERIENCE_RULE;
  const first = lookup(rule.titleFirst, level);
  if (first) return first;
  const floor = lookup(rule.fewYearsTitle.titles, level);
  if (floor && yearsMin !== null && yearsMin <= rule.fewYearsTitle.upTo) return floor;
  if (yearsMin !== null) return rule.yearsCuts.find((cut) => yearsMin <= cut.upTo)?.bucket ?? rule.yearsAbove;
  return lookup(rule.titleFallback, level) ?? rule.none;
}

/** A title level as buckets: a senior title states 3–5 years about as often as 6+ (live data, 2026-11-30). */
const FROM_LEVEL: Record<string, readonly Experience[]> = {
  intern: ["intern"],
  entry: ["new_grad"],
  unspecified: ["not_stated"],
  senior: ["years_3_5", "years_6_plus"],
  management: ["years_6_plus"],
};

/** Title levels as buckets, each once, in the filter's order (old links, a role's own level). */
export const levelsToExperience = (levels: readonly string[]): Experience[] =>
  inOrder(new Set(levels.flatMap((level) => FROM_LEVEL[level] ?? [])));

/** The profile's levels as the filter's default picks, with Not stated added whenever the profile names a level: a
 *  posting that states neither years nor a level is not ruled out for anyone (user, 2026-12-01: "Yes, widen both";
 *  the demo profile went from 138 roles to 337 on this alone). No levels on the profile: no filter. */
export const profileExperience = (levels: readonly string[]): Experience[] => {
  const picked = levelsToExperience(levels);
  return picked.length > 0 ? inOrder(new Set<Experience>([...picked, "not_stated"])) : picked;
};

/** The old Up to N years: the buckets that never ask for more (roles that do not say stayed in). */
const WITHIN_YEARS: Record<string, readonly Experience[]> = {
  "1": ["intern", "new_grad", "not_stated"],
  "3": ["intern", "new_grad", "not_stated"],
  "5": ["intern", "new_grad", "years_3_5", "not_stated"],
  "9": ORDER,
};
const NEEDS_YEARS: ReadonlySet<Experience> = new Set(["years_3_5", "years_6_plus"]);

const pickList = (raw: string): Experience[] => inOrder(new Set(raw.split(",").map((part) => part.trim())));

/** An old link (level, maxyears, years=hide) read as buckets. null (the profile's) when it says nothing about
 *  experience or names only levels it does not know; an empty list (no filter) only for an old "any level" with
 *  nothing else. When the old filters together leave no bucket (a senior level with up to 3 years), the level's
 *  nearest bucket stays rather than no filter (review, 2026-11-30). */
function parseLegacy(params: URLSearchParams): Experience[] | null {
  const level = params.get("level");
  const within = WITHIN_YEARS[params.get("maxyears") ?? ""] ?? null;
  const hide = params.get("years") === "hide";
  if (level === null && within === null) return null;
  const named = level === null ? [] : level.split(",").map((part) => part.trim()).filter(Boolean);
  const fromLevel = named.length > 0 ? levelsToExperience(named) : null;
  if (fromLevel !== null && fromLevel.length === 0) return null;
  if (fromLevel === null && within === null && !hide) return [];
  const wide = fromLevel ?? ORDER;
  const left = wide.filter((id) => (within ?? ORDER).includes(id) && !(hide && NEEDS_YEARS.has(id)));
  return left.length > 0 ? left : [wide[0]];
}

/** null: as on the profile; an empty list: no filter. */
export function parseExperience(params: URLSearchParams): Experience[] | null {
  const raw = params.get(KEY);
  return raw === null ? parseLegacy(params) : pickList(raw);
}

/** Adds the key only when the picks are not the profile's. */
export function writeExperience(params: URLSearchParams, value: readonly Experience[] | null): void {
  if (value !== null) params.set(KEY, value.join(","));
}

/** fh_roles' and the counts' parameter, only when something is picked (null is off on the server). */
export const experienceArgs = (picked: readonly Experience[]): { p_experience?: Experience[] } =>
  (picked.length > 0 ? { p_experience: [...picked] } : {});

export const experienceLabel = (id: Experience): string => EXPERIENCE.find((o) => o.id === id)?.label ?? id;
export const experienceShort = (id: Experience): string => EXPERIENCE.find((o) => o.id === id)?.short ?? id;

/** A set of buckets as the bits fh_roles_facets counts by ('experience_any'): Internship 1, New grad 2, 3–5 4, 6+ 8,
 *  Not stated 16, in EXPERIENCE's order. None picked is every bucket, since none picked is no filter. */
export function experienceMask(picked: readonly Experience[]): number {
  const ids = picked.length > 0 ? picked : ORDER;
  return ids.reduce((mask, id) => mask | (1 << ORDER.indexOf(id)), 0);
}
