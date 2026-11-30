// The order "who to write to" lists people in (user, 2026-11-29, option A): those whose headline is in the role's
// direction first (a product manager for a product role), then by the order of the person's schools, then as the
// search returned them. Pure: a new array, the input untouched.

import type { Person } from "./parse";

const DIRECTION: Record<string, RegExp> = {
  product: /\bproduct\b/i,
  data: /\b(?:data|analytics?|analyst|scientist|machine learning)\b/i,
};

export function rankPeople(people: readonly Person[], family: string | null, schools: readonly string[]): Person[] {
  const direction = family ? DIRECTION[family] : undefined;
  const schoolRank = (p: Person) => (p.school === null ? schools.length : Math.max(schools.indexOf(p.school), 0));
  return people
    .map((p, i) => ({ p, i, near: direction?.test(p.headline) ? 0 : 1, school: schoolRank(p) }))
    .sort((a, b) => a.near - b.near || a.school - b.school || a.i - b.i)
    .map(({ p }) => p);
}

/** Up to `max` people, the schools taking turns (user, 2026-11-29, option B: the first three shown are not all from one
 *  school; review: ranked by school order alone, the first school's five filled six places). Each school's best comes
 *  first, and within a turn someone in the role's direction comes first. */
export function pickAcrossSchools(people: readonly Person[], family: string | null, schools: readonly string[], max: number): Person[] {
  const ranked = rankPeople(people, family, schools);
  const groups = [...schools, null].map((school) => ranked.filter((p) => p.school === school)).filter((g) => g.length > 0);
  const turns: Person[][] = [];
  for (let turn = 0; groups.some((g) => g.length > turn); turn++) {
    turns.push(rankPeople(groups.flatMap((g) => (g[turn] ? [g[turn]] : [])), family, schools));
  }
  return turns.flat().slice(0, max);
}
