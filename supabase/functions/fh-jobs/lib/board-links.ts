// Which hiring system and board name a link points at, read from a company's own pages (the careers task, careers.ts).
// The board name is taken from the link exactly as written, never guessed. Six systems are read by the worker
// (ATS_ORDER in parse.ts); Workable is named but not read (it refuses after about six requests a minute); six more
// are only counted, so we know whether reading them would be worth it.
// No Deno or Node imports.

import { type Ats, ATS_ORDER } from "./parse.ts";

export type Detected = "smartrecruiters" | "teamtailor" | "recruitee" | "personio" | "breezy" | "workday";
export type BoardSystem = Ats | Detected;
export interface BoardRef { system: BoardSystem; slug: string }
export interface CountedRef extends BoardRef { count: number }

/** The systems the careers task reads a found board on: the same six board discovery tries. */
export const READ_SYSTEMS: ReadonlySet<Ats> = new Set(ATS_ORDER);

/** A board name in a path: letters, digits, dot, dash, underscore, at most 100, never "." or "..". */
const PATH_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
/** A board name that is a host's first label. */
const LABEL_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** First labels that are the vendor's own pages, not a customer's board. */
const VENDOR_LABELS = new Set([
  "www", "app", "api", "help", "support", "docs", "developer", "developers", "status", "blog", "marketplace",
  "partners", "partner", "go", "info", "resources", "community", "login", "jobs", "careers", "apply",
]);

const pathSlug = (seg: string | undefined): string | null => {
  if (seg === undefined) return null;
  let s: string;
  try { s = decodeURIComponent(seg); } catch { return null; }
  return PATH_SLUG.test(s) && !/^\.+$/.test(s) ? s : null;
};
const labelSlug = (label: string): string | null => (LABEL_SLUG.test(label) && !VENDOR_LABELS.has(label) ? label : null);

type Rule = (host: string, segs: string[], q: URLSearchParams) => BoardRef | null;
const at = (system: BoardSystem, slug: string | null): BoardRef | null => (slug ? { system, slug } : null);
/** The board name after a fixed run of path segments, e.g. /v1/boards/<slug>. */
const after = (segs: string[], prefix: string[]): string | null =>
  prefix.every((p, i) => segs[i] === p) ? pathSlug(segs[prefix.length]) : null;
/** A host "<slug>.<base>": the slug, or null for any other host. */
const sub = (host: string, base: string): string | null => {
  if (!host.endsWith(`.${base}`)) return null;
  const label = host.slice(0, -base.length - 1);
  return label.includes(".") ? null : labelSlug(label);
};
const LOCALE = /^[a-z]{2}(-[A-Za-z]{2})?$/;

/** Each known host, and how its board name is read. */
const HOSTS: Record<string, Rule> = {
  "jobs.ashbyhq.com": (_h, s) => at("ashby", pathSlug(s[0])),
  "api.ashbyhq.com": (_h, s) => at("ashby", after(s, ["posting-api", "job-board"])),
  "boards-api.greenhouse.io": (_h, s) => at("greenhouse", after(s, ["v1", "boards"])),
  "boards-api.eu.greenhouse.io": (_h, s) => at("greenhouse", after(s, ["v1", "boards"])),
  "jobs.lever.co": (_h, s) => at("lever", pathSlug(s[0])),
  "jobs.eu.lever.co": (_h, s) => at("lever", pathSlug(s[0])),
  "api.lever.co": (_h, s) => at("lever", after(s, ["v0", "postings"])),
  "jobs.gem.com": (_h, s) => at("gem", pathSlug(s[0])),
  "api.gem.com": (_h, s) => at("gem", after(s, ["job_board", "v0"])),
  // /<slug>/jobs, or /<locale>/<slug>/jobs
  "ats.rippling.com": (_h, s) => at("rippling", pathSlug(s[1] !== "jobs" && LOCALE.test(s[0] ?? "") ? s[1] : s[0])),
  "api.rippling.com": (_h, s) => at("rippling", after(s, ["platform", "api", "ats", "v1", "board"])),
  "apply.workable.com": (_h, s) => at("workable", s[0] === "api" ? after(s, ["api", "v1", "widget", "accounts"]) : s[0] === "j" ? null : pathSlug(s[0])),
  "jobs.smartrecruiters.com": (_h, s) => at("smartrecruiters", pathSlug(s[0])),
  "careers.smartrecruiters.com": (_h, s) => at("smartrecruiters", pathSlug(s[0])),
};
for (const h of ["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"]) {
  HOSTS[h] = (_h, s, q) => at("greenhouse", s[0] === "embed" ? pathSlug(q.get("for") ?? undefined) : pathSlug(s[0]));
}

/** Systems whose boards live on a customer's own subdomain. */
const SUBDOMAIN_RULES: Rule[] = [
  (h) => at("bamboohr", sub(h, "bamboohr.com")),
  (h) => at("teamtailor", sub(h, "teamtailor.com")),
  (h) => at("recruitee", sub(h, "recruitee.com")),
  (h) => at("personio", sub(h, "jobs.personio.de") ?? sub(h, "jobs.personio.com")),
  (h) => at("breezy", sub(h, "breezy.hr")),
  (h) => {
    const m = /^([a-z0-9-]+)\.(?:wd\d{1,3}\.)?myworkdayjobs\.com$/.exec(h);
    return at("workday", m ? labelSlug(m[1]) : null);
  },
];

/** The (system, board name) an https link points at, or null. Never throws. */
export function boardFromUrl(raw: string): BoardRef | null {
  if (typeof raw !== "string" || raw.length > 2000 || !/^https:\/\//i.test(raw)) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port !== "" && u.port !== "443")) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  const segs = u.pathname.split("/").filter((s) => s.length > 0);
  const rule = HOSTS[host];
  if (rule) return rule(host, segs, u.searchParams);
  for (const r of SUBDOMAIN_RULES) {
    const found = r(host, segs, u.searchParams);
    if (found) return found;
  }
  return null;
}

/** Undoes the escapes a link is written with inside HTML and inline JSON: \/ and /, &amp; and the slash entities. */
const unescape = (html: string): string =>
  html.replace(/\\\//g, "/").replace(/\\u002[fF]/g, "/").replace(/&#x2[fF];|&#47;/g, "/").replace(/&amp;/gi, "&");

/** Every absolute or protocol-relative link: a host, then a path up to a quote, space, angle bracket or backslash.
 *  One pass with no nested repeats, so its time grows with the page's length (checked on hostile input). */
const LINK = /(?:https?:)?\/\/([a-z0-9][a-z0-9.-]{0,252})(\/[^\s"'<>\\`{}|^]{0,1000})?/gi;
/** The registrable domains of every host above, to skip any other link without parsing it. */
const KNOWN = /(?:^|\.)(?:ashbyhq\.com|greenhouse\.io|lever\.co|gem\.com|rippling\.com|workable\.com|bamboohr\.com|smartrecruiters\.com|teamtailor\.com|recruitee\.com|personio\.de|personio\.com|breezy\.hr|myworkdayjobs\.com)$/i;

/** The boards a page links to, each once with how many links point at it, most linked first. Only https links count;
 *  a protocol-relative link is read as https. Boards differing only in letter case are one board. */
export function boardsInHtml(html: string): CountedRef[] {
  if (typeof html !== "string") return [];
  const byKey = new Map<string, CountedRef>();
  for (const m of unescape(html).matchAll(LINK)) {
    if (!KNOWN.test(m[1])) continue;
    const scheme = m[0].slice(0, 6).toLowerCase();
    if (scheme === "http:/") continue;
    const ref = boardFromUrl(`https://${m[1]}${m[2] ?? ""}`);
    if (!ref) continue;
    const key = `${ref.system}:${ref.slug.toLowerCase()}`;
    const seen = byKey.get(key);
    byKey.set(key, seen ? { ...seen, count: seen.count + 1 } : { ...ref, count: 1 });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count);
}

export type Choice =
  | { kind: "read"; system: Ats; slug: string }
  | { kind: "unread"; system: BoardSystem; slug: string }
  | { kind: "several"; count: number }
  | { kind: "none" };

const squash = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** A board name that looks like the company's: equal to, or containing, its name, domain label or slug. */
function namedLike(slug: string, c: { name: string; domain: string | null; slug: string | null }): boolean {
  const s = squash(slug);
  const names = [squash(c.name), squash(c.domain?.split(".")[0]), squash(c.slug)].filter((n) => n.length >= 3);
  return names.some((n) => s === n || s.includes(n) || (s.length >= 3 && n.includes(s)));
}

/** Which found board to take. One readable board is taken; among several, only one named like the company, else none
 *  (a page linking several companies' boards is a portfolio or a vendor page, not this company's). Workable and the
 *  detection-only systems are named, not read. */
export function chooseBoard(refs: CountedRef[], c: { name: string; domain: string | null; slug: string | null }): Choice {
  const readable = refs.filter((r): r is CountedRef & { system: Ats } => READ_SYSTEMS.has(r.system as Ats));
  if (readable.length === 1) return { kind: "read", system: readable[0].system, slug: readable[0].slug };
  if (readable.length > 1) {
    const named = readable.filter((r) => namedLike(r.slug, c));
    return named.length === 1 ? { kind: "read", system: named[0].system, slug: named[0].slug } : { kind: "several", count: readable.length };
  }
  const other = refs[0];
  return other ? { kind: "unread", system: other.system, slug: other.slug } : { kind: "none" };
}
