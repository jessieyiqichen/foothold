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
