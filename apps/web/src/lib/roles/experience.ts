// One Experience filter on Jobs (user, 2026-11-30): it replaces Level (read from the title) and Up to N years (read
// from the posting). Five buckets; the rule is the database's fh_experience_bucket
// (supabase/migrations/20261201400000_foothold_experience_filter.sql) and experienceOf mirrors it for the tests. The
// profile's levels give the default picks; an old link with level, maxyears or years still loads. Pure.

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

const KEY = "exp";
const ORDER: readonly Experience[] = EXPERIENCE.map((o) => o.id);
const inOrder = (picked: ReadonlySet<string>): Experience[] => ORDER.filter((id) => picked.has(id));

/** The bucket a posting falls in: an intern title first, then the years the posting states, then the title. */
export function experienceOf(level: string | null, yearsMin: number | null): Experience {
  if (level === "intern") return "intern";
  if (yearsMin !== null) return yearsMin <= 2 ? "new_grad" : yearsMin <= 5 ? "years_3_5" : "years_6_plus";
  if (level === "entry") return "new_grad";
  // A senior title asks for 3–5 years about as often as 6+; the user put it in 3–5 (2026-11-30)
  if (level === "senior") return "years_3_5";
  if (level === "management") return "years_6_plus";
  return "not_stated";
}

/** A title level as buckets: senior titles state 3–5 years about as often as 6+ (live data, 2026-11-30). */
const FROM_LEVEL: Record<string, readonly Experience[]> = {
  intern: ["intern"],
  entry: ["new_grad"],
  unspecified: ["not_stated"],
  senior: ["years_3_5", "years_6_plus"],
  management: ["years_6_plus"],
};

/** The profile's levels as the filter's default picks, each once, in the filter's order. */
export const levelsToExperience = (levels: readonly string[]): Experience[] =>
  inOrder(new Set(levels.flatMap((level) => FROM_LEVEL[level] ?? [])));

/** The old Up to N years: the buckets that never ask for more (roles that do not say stayed in). */
const WITHIN_YEARS: Record<string, readonly Experience[]> = {
  "1": ["intern", "new_grad", "not_stated"],
  "3": ["intern", "new_grad", "not_stated"],
  "5": ["intern", "new_grad", "years_3_5", "not_stated"],
  "9": ORDER,
};
const NEEDS_YEARS: ReadonlySet<Experience> = new Set(["years_3_5", "years_6_plus"]);

const pickList = (raw: string): Experience[] => inOrder(new Set(raw.split(",").map((part) => part.trim())));

/** An old link (level, maxyears, years=hide) read as buckets; null when it says nothing about experience. */
function parseLegacy(params: URLSearchParams): Experience[] | null {
  const level = params.get("level");
  const within = WITHIN_YEARS[params.get("maxyears") ?? ""];
  const fromLevel = level === null ? null : levelsToExperience(level.split(",").map((part) => part.trim()));
  let picked = fromLevel && within ? fromLevel.filter((id) => within.includes(id)) : fromLevel ?? (within ? [...within] : null);
  if (picked && params.get("years") === "hide") picked = picked.filter((id) => !NEEDS_YEARS.has(id));
  return picked;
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
