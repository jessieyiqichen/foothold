// The web searches behind "who to write to" (user, 2026-11-29): LinkedIn profiles at the company that name one of the
// person's schools; when there are none, people on the team the role belongs to. Only Brave's search is asked:
// Foothold never opens LinkedIn itself (user, option A). Pure.

/** A name as a search term: no leading "The", no quotes that could end the phrase early. */
export const searchName = (name: string): string => name.replace(/"/g, "").replace(/^\s*the\s+/i, "").replace(/\s+/g, " ").trim();

const SITE = "site:linkedin.com/in";

const phrase = (s: string) => `"${searchName(s)}"`;

/** Brave refuses a query over 400 characters or 50 words (review, 2026-11-29): the schools that would pass it are left
 *  out, last first, and a run is never spent on a query that cannot be sent. */
export const QUERY_MAX = 380;
const WORDS_MAX = 45;
const NAME_IN_QUERY_MAX = 120;
const words = (q: string) => q.split(/\s+/).length;

export function alumniQuery(company: string, schools: readonly string[]): string {
  const head = `${SITE} ${phrase(company.slice(0, NAME_IN_QUERY_MAX))}`;
  let kept: string[] = [];
  for (const school of schools) {
    const next = [...kept, phrase(school.slice(0, NAME_IN_QUERY_MAX))];
    const q = `${head} (${next.join(" OR ")})`;
    if (kept.length > 0 && (q.length > QUERY_MAX || words(q) > WORDS_MAX)) break;
    kept = next;
  }
  return `${head} (${kept.join(" OR ")})`.slice(0, QUERY_MAX);
}

/** The words for the team a role belongs to, by its family; founders everywhere, since at a startup they hire. */
const TEAM: Record<string, string[]> = {
  product: ["product manager", "head of product", "founder"],
  data: ["data scientist", "head of data", "analytics", "founder"],
};
const ANY_TEAM = ["founder", "head of"];

export function teamQuery(company: string, family: string | null): string {
  const words = (family && TEAM[family]) || ANY_TEAM;
  return `${SITE} ${phrase(company)} (${words.map((w) => `"${w}"`).join(" OR ")})`;
}
