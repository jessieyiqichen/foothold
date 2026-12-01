// Finding a company's job board by web search, without visiting the company's site (the search task, search-run.ts):
// one Brave query per company, its name in quotes limited to the hiring systems' board hosts, and the board name read
// from each result's link (board-links.ts). Everything in a reply is a stranger's text. A board is taken only when it
// is named like the company (chooseBoard, namedLike) and its own result's title names the company's full name as
// whole words ("Linear" is not "LinearB"; a description that mentions it in passing does not count). Anything else is
// reported, never written.
// No Deno or Node imports.

import { boardFromUrl, chooseBoard, type CountedRef, nameWords } from "./board-links.ts";
import type { Discovery } from "./discover.ts";

/** The board hosts searched: the systems the worker reads, Workable, and SmartRecruiters (named only: its API's
 *  robots.txt allows no robot but LinkedIn's, read 2026-11-30). */
export const SEARCH_SITES = [
  "jobs.ashbyhq.com", "boards.greenhouse.io", "job-boards.greenhouse.io", "jobs.lever.co", "apply.workable.com", "jobs.smartrecruiters.com",
];
const NAME_MAX = 80;
const RESULTS_MAX = 20;
const TEXT_MAX = 300;

/** The query for a company, or null when its name leaves nothing to search. Quotes, brackets and control characters
 *  are taken out, so a name cannot change the query's operators. */
export function searchQuery(name: string): string | null {
  if (typeof name !== "string") return null;
  const clean = name.replace(/["()\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX).trim();
  if (clean.length < 2) return null;
  return `"${clean}" (${SEARCH_SITES.map((s) => `site:${s}`).join(" OR ")})`;
}

export interface SearchResult { url: string; title: string; description: string }

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
const text = (v: unknown): string =>
  typeof v === "string"
    ? v.slice(0, TEXT_MAX * 2).replace(/<[^>]{0,100}>/g, "").replace(/&(#39|[a-z]+);/gi, (m, e: string) => NAMED[e.toLowerCase()] ?? m)
      .replace(/\s+/g, " ").trim().slice(0, TEXT_MAX)
    : "";

/** The results of a Brave web search reply ({web: {results: [{url, title, description}]}}), as plain text; a result
 *  without a string url is dropped. */
export function resultsFrom(reply: unknown): SearchResult[] {
  const web = reply && typeof reply === "object" && !Array.isArray(reply) ? (reply as { web?: unknown }).web : undefined;
  const list = web && typeof web === "object" ? (web as { results?: unknown }).results : undefined;
  if (!Array.isArray(list)) return [];
  return list.slice(0, RESULTS_MAX * 2).flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const x = r as Record<string, unknown>;
    return typeof x.url === "string" && x.url.length <= 2000 ? [{ url: x.url, title: text(x.title), description: text(x.description) }] : [];
  }).slice(0, RESULTS_MAX);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether the text names the company as whole words, in any case; the name's words may be joined by space, dash or dot. */
export function mentions(textIn: string, name: string): boolean {
  // The name without its legal suffix and punctuation, accents folded ("Acme, Inc." is "acme"); the text folded too
  const { words } = nameWords(name);
  if (words.length === 0 || typeof textIn !== "string") return false;
  const text = textIn.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return new RegExp(`(^|[^a-z0-9])${words.map(escape).join("[\\s.,&\\-]*")}([^a-z0-9]|$)`).test(text);
}

/** The board a search reply points at for this company: read, named only (detection-only system), unnamed (a board
 *  found, but not one this company's results name), several, or none. */
export function boardFromSearch(reply: unknown, c: { name: string; domain: string | null; slug: string | null }): Discovery | { kind: "none" } {
  const all: CountedRef[] = [];
  const named = new Map<string, CountedRef>();
  for (const r of resultsFrom(reply)) {
    const ref = boardFromUrl(r.url);
    if (!ref) continue;
    all.push({ ...ref, count: 1 });
    if (!mentions(r.title, c.name)) continue; // the full name, in the title (second review: a description can name it in passing)
    const key = `${ref.system}:${ref.slug.toLowerCase()}`;
    const seen = named.get(key);
    named.set(key, { ...ref, count: (seen?.count ?? 0) + 1 });
  }
  const choice = chooseBoard([...named.values()].sort((a, b) => b.count - a.count), c);
  if (choice.kind === "several") return { kind: "none", reason: "several boards" };
  if (choice.kind !== "none") return { ...choice, where: "search" };
  const first = all[0];
  return first ? { kind: "unnamed", system: first.system, slug: first.slug, where: "search" } : { kind: "none" };
}
