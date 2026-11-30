// "How it fits you" on a role page (Clera study, lesson 19; lead's brief 2026-11-29): the person's own must-haves,
// each against this role, in three states: met, not met, or the posting doesn't say. An unknown is never a pass or a
// fail; a posting not yet read for a requirement says "not read yet", never "not stated". Short (user, 2026-11-29: "文字太多有点乱"): one line of a few words each and the count in the heading; what
// was checked, where it comes from and the posting's own words wait in the Why layer. A must-have the person has not
// set is left out (visa and city until the profile has them). Pure.
import type { Requirements, Years } from "../signals/types";
import { FAMILIES, LEVELS, type Family, type Level } from "../profile/roles";
import type { GraduationCheck } from "./fit";

export const MUST_HAVE_COPY = {
  title: "How it fits you",
  why: "Why",
  fromTitle: "read from the job title",
  fromPosting: "from the posting",
  edit: "Edit what you want",
} as const;

export type MustHaveState = "met" | "close" | "unmet" | "unclear" | "unstated" | "unread";
export type MustHaveKey = "graduation" | "family" | "level" | "years" | "visa" | "city";

export interface MustHaveRow {
  key: MustHaveKey;
  state: MustHaveState;
  /** A few words, shown on the card. */
  label: string;
  /** What was checked, in a sentence, for the Why layer; null when the posting says nothing. */
  detail: string | null;
  /** Where the answer comes from; null when the posting says nothing. */
  source: string | null;
  /** The posting's own words; null when there are none. */
  quote: string | null;
}

export interface MustHaveInput {
  role: { family: Family | null; level: Level; title: string | null };
  families: readonly Family[];
  levels: readonly Level[];
  /** `known`: the person's graduation month is known; `check`: against the posting's window, null when it states none. */
  graduation: { known: boolean; check: GraduationCheck | null } | null;
  /** The posting's years and requirements (null requirements: not read yet). Checked only for someone looking for
   *  internships or new grad roles. */
  experience?: { requirements: Requirements | null; years: Years | null };
  /** Once the profile says whether the person needs sponsorship (not yet, 2026-11-29). */
  visa?: { needsSponsorship: boolean; requirements: Requirements | null };
  /** Once the profile has the person's cities (not yet, 2026-11-29). */
  city?: { cities: readonly string[]; location: string | null };
}

const familyLabel = (id: Family) => FAMILIES.find((f) => f.id === id)?.label ?? id;
const levelLabel = (id: Level) => LEVELS.find((l) => l.id === id)?.label ?? id;
const unstated = (key: MustHaveKey, label: string): MustHaveRow => ({ key, state: "unstated", label, detail: null, source: null, quote: null });
const unread = (key: MustHaveKey, label: string): MustHaveRow => ({ key, state: "unread", label, detail: null, source: null, quote: null });
/** Looking only at internships or new grad roles: years asked for matter. */
const startingOut = (levels: readonly Level[]) => levels.length > 0 && !levels.includes("senior") && !levels.includes("management");
const GRADUATION_LABEL = { fits: "Graduation fits", close: "Graduation close, worth asking", outside: "Graduation outside the window" } as const;

function graduationRow(graduation: MustHaveInput["graduation"]): MustHaveRow | null {
  if (!graduation?.known) return null;
  const { check } = graduation;
  if (!check) return unstated("graduation", "Graduation window not stated");
  const state = check.state === "fits" ? "met" : check.state === "close" ? "close" : "unmet";
  return { key: "graduation", state, label: GRADUATION_LABEL[check.state], detail: check.label, source: MUST_HAVE_COPY.fromPosting, quote: check.quote };
}

/** Kind of work and level: both read from the title, both checked against what the person picked. */
function pickedRow(key: "family" | "level", name: string | null, picked: boolean, title: string | null, noun: string): MustHaveRow {
  if (name === null) return unstated(key, `${noun} not stated`);
  return {
    key, state: picked ? "met" : "unmet", label: `${name}, ${picked ? "as you picked" : "not one you picked"}`,
    detail: `${name} is ${picked ? "one" : "not one"} of the ${key === "family" ? "kinds of work" : "levels"} you picked`,
    source: MUST_HAVE_COPY.fromTitle, quote: title,
  };
}

function yearsRow(experience: MustHaveInput["experience"], levels: readonly Level[]): MustHaveRow | null {
  if (!experience || !startingOut(levels)) return null;
  const { requirements, years } = experience;
  if (!years) return requirements ? unstated("years", "Years not stated") : unread("years", "Years not read yet");
  const unit = years.min === 1 ? "year" : "years";
  const label = years.needs ? `Needs ${years.min}+ ${unit}` : years.required ? `${years.min}+ ${unit} asked` : `${years.min}+ ${unit} preferred, not required`;
  return { key: "years", state: years.needs ? "unmet" : "met", label, detail: "You picked internships or new grad roles", source: MUST_HAVE_COPY.fromPosting, quote: years.quote };
}

function visaRow(visa: MustHaveInput["visa"]): MustHaveRow | null {
  if (!visa?.needsSponsorship) return null;
  if (!visa.requirements) return unread("visa", "Visa not read yet");
  const { value, quote } = visa.requirements.sponsorship;
  if (value === "not_stated") return unstated("visa", "Visa not stated");
  if (value === "unclear") {
    return { key: "visa", state: "unclear", label: "Visa unclear in the posting", detail: "You need sponsorship. The posting says two things, worth asking", source: MUST_HAVE_COPY.fromPosting, quote };
  }
  const label = value === "yes" ? "Sponsors visas" : "No visa sponsorship";
  return { key: "visa", state: value === "yes" ? "met" : "unmet", label, detail: `You need sponsorship. ${label}`, source: MUST_HAVE_COPY.fromPosting, quote };
}

function cityRow(city: MustHaveInput["city"]): MustHaveRow | null {
  if (!city || city.cities.length === 0) return null;
  if (!city.location?.trim()) return unstated("city", "Place not stated");
  const place = city.location.toLowerCase();
  const remote = /\bremote\b/.test(place);
  const match = remote ? null : city.cities.find((name) => place.includes(name.toLowerCase()));
  const label = remote ? "Remote" : match ? `${match}, as you want` : "Not in your cities";
  return {
    key: "city", state: remote || match ? "met" : "unmet", label, detail: `You want ${city.cities.join(", ")}`,
    source: MUST_HAVE_COPY.fromPosting, quote: city.location,
  };
}

/** The rows in order: graduation, kind of work, level, years, visa, city; each left out when the person has not set it. */
export function mustHaveRows(input: MustHaveInput): MustHaveRow[] {
  const { role, families, levels } = input;
  return [
    graduationRow(input.graduation),
    families.length > 0 ? pickedRow("family", role.family && familyLabel(role.family), !!role.family && families.includes(role.family), role.title, "Kind of work") : null,
    levels.length > 0 ? pickedRow("level", role.level === "unspecified" ? null : levelLabel(role.level), levels.includes(role.level), role.title, "Level") : null,
    yearsRow(input.experience, levels),
    visaRow(input.visa),
    cityRow(input.city),
  ].filter((row): row is MustHaveRow => row !== null);
}

/** "How it fits you · 2 of 3": the count of met must-haves goes in the heading; no count when there is nothing to check. */
export function mustHaveHeading(rows: readonly MustHaveRow[]): string {
  if (rows.length === 0) return MUST_HAVE_COPY.title;
  return `${MUST_HAVE_COPY.title} · ${rows.filter((row) => row.state === "met").length} of ${rows.length}`;
}
