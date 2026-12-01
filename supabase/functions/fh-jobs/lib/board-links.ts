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

/** The systems the careers and search tasks read a found board on: the six board discovery tries, and Workable, which
 *  only these tasks read (one request at a time, 11 s apart; board-take.ts). */
export const READ_SYSTEMS: ReadonlySet<Ats> = new Set<Ats>([...ATS_ORDER, "workable"]);

/** A board name in a path: letters, digits, dot, dash, underscore, at most 100, never "." or "..". */
const PATH_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
/** A board name that is a host's first label. */
const LABEL_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
/** First labels that are the vendor's own pages, not a customer's board. */
const VENDOR_LABELS = new Set([
  "www", "app", "api", "help", "support", "docs", "developer", "developers", "status", "blog", "marketplace",
  "partners", "partner", "go", "info", "resources", "community", "login", "jobs", "careers", "apply",
]);

/** Path words the systems use for their own pages, never a customer's board name (compared in lower case). */
const RESERVED_PATHS = new Set([
  "embed", "api", "jobs", "job", "careers", "career", "job-boards", "job_board", "job-board", "boards", "board", "apply",
  "application", "search", "login", "signin", "signup", "home", "about", "static", "assets", "cdn", "widget", "js", "css",
  "images", "v0", "v1", "v2", "postings", "posting-api", "en", "www", "index", "help", "support", "privacy", "terms", "oneclick-ui",
]);

const pathSlug = (seg: string | undefined): string | null => {
  if (seg === undefined) return null;
  let s: string;
  try { s = decodeURIComponent(seg); } catch { return null; }
  return PATH_SLUG.test(s) && !/^\.+$/.test(s) && !RESERVED_PATHS.has(s.toLowerCase()) ? s : null;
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
  | { kind: "unnamed"; system: Ats; slug: string }
  | { kind: "several"; count: number }
  | { kind: "none" };

/** Legal suffixes dropped from a name or a board name, as a last word. */
const LEGAL = new Set(["inc", "llc", "ltd", "corp", "co"]);
/** The only words a board name may add before or after the company's name (second review, 2026-11-30). */
const PREFIXES = ["get", "join", "try", "use", "with", "hey"];
const SUFFIXES = ["hq", "ai", "app", "labs", "jobs", "careers", "team", "inc", "io", "co", "tech", "health", "bio"];

/** The words of a name or board name: accents folded ("Pleo" with an accent is "pleo"), lower case, split at
 *  anything that is not a letter or digit, and a trailing legal suffix word dropped ("Acme, Inc." is "acme").
 *  Shared with search.ts. */
export function nameWords(s: string | null | undefined): { words: string[]; legal: string | null } {
  const all = (typeof s === "string" ? s : "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .split(/[^a-z0-9]+/).filter(Boolean);
  const last = all[all.length - 1];
  const legal = all.length > 1 && LEGAL.has(last) ? last : null;
  return { words: legal ? all.slice(0, -1) : all, legal };
}

/** A name as one string without its legal suffix (core), and with it (full: "openco" for "Open Co"). */
function normal(s: string | null | undefined): { core: string; full: string; legal: boolean } {
  const { words, legal } = nameWords(s);
  return { core: words.join(""), full: words.join("") + (legal ?? ""), legal: legal !== null };
}

/** Whether a board name is the company's name: equal once normalized (with or without its legal suffix kept joined:
 *  "openco" for "Open Co"), or the name with one prefix and/or one suffix from the fixed lists. Never a part of the
 *  name, never the name inside a longer word ("linearb", "scale" for "Scale AI", "lab" for "Labelbox"). A name that
 *  carried a legal suffix may not swap it for another ("Open Co" is not "openai"). A two-letter name takes a prefix
 *  only, never a suffix ("Ro" is "getro", not "roai"). The company's name only: its domain or listing slug is not
 *  evidence that a board is its own. */
export function namedLike(slug: string, c: { name: string; domain: string | null; slug: string | null }): boolean {
  const s = normal(slug).core;
  if (s.length < 2) return false;
  return nameForms(c.name).some((form) => namedLikeOne(s, form)) || shortForm(c.name) === s;
}

/** The names a company goes by: its whole name, and when it carries a bracket the name outside it, and the name inside
 *  it only when that one starts with the outside name ("Shape (ShapeScale)", 2026-11-30 dry run). Any other bracket
 *  is a parent company, a place, a batch or a word ("Instagram (Meta)", "Acme (Remote)", "Clad (YC W23)"), never the
 *  company's own name (review, 2026-11-30). */
function nameForms(raw: string): string[] {
  const name = typeof raw === "string" ? raw : "";
  const m = /^(.*?)\s*\(([^()]{1,60})\)\s*$/.exec(name);
  if (!m) return [name];
  const outside = normal(m[1]).core;
  const inside = normal(m[2]).core;
  const ownName = outside.length >= 3 && inside.length > outside.length && inside.startsWith(outside);
  return [name, m[1].trim(), ...(ownName ? [m[2].trim()] : [])];
}

/** One name form against a normalized board name: the rules in namedLike's comment, and the name followed by a
 *  board number of one to three digits ("podium81" for Podium, 2026-11-30 dry run). Never a number after a suffix,
 *  after a legal suffix ("Open Co" is not "open2"), or after a name that ends in a digit ("Acme 2" is not "acme21"). */
function namedLikeOne(s: string, form: string): boolean {
  const name = normal(form);
  if (name.core.length < 2) return false;
  if (s === name.core || (name.legal && s === name.full)) return true;
  const numbered = !name.legal && name.core.length >= 3 && !/\d$/.test(name.core);
  if (numbered && new RegExp(`^${name.core}\\d{1,3}$`).test(s)) return true;
  const suffixes = name.legal || name.core.length < 3 ? [] : SUFFIXES;
  const fronts = ["", ...PREFIXES.filter((p) => s.startsWith(p))];
  return fronts.some((p) => {
    const rest = s.slice(p.length);
    if (!rest.startsWith(name.core)) return false;
    const tail = rest.slice(name.core.length);
    return tail === "" ? p !== "" : suffixes.includes(tail);
  });
}

/** Last words a name is shortened by ("Bloom Institute of Technology" is "BloomTech", 2026-11-30 dry run). */
const SHORT_LAST: Record<string, string> = { technology: "tech", technologies: "tech", laboratory: "labs", laboratories: "labs" };
/** First words too common to stand for one company (review, 2026-11-30: "Global Technologies" is not "globaltech"). */
const COMMON_FIRST = new Set([
  "the", "new", "global", "united", "general", "national", "international", "american", "advanced", "applied", "first",
  "digital", "smart", "open", "next", "future", "modern", "prime", "true", "best", "great", "royal", "pacific", "atlantic",
  "north", "south", "east", "west", "central", "allied", "integrated", "innovative", "creative", "data", "tech", "info",
]);

/** The name's first word and the short form of its last word, for a name of three or more words that ends in one of
 *  SHORT_LAST and starts with an uncommon word of at least three letters; else null. */
function shortForm(raw: string): string | null {
  const { words } = nameWords(raw);
  const last = SHORT_LAST[words[words.length - 1] ?? ""];
  const first = words[0] ?? "";
  return words.length >= 3 && last && first.length >= 3 && !COMMON_FIRST.has(first) ? `${first}${last}` : null;
}

/** The board name equal to the company's name, once normalized: the tie-break among several named boards. */
const namedExactly = (slug: string, c: { name: string }) => {
  const n = normal(c.name).core;
  return n.length >= 2 && n === normal(slug).core;
};

/** Which found board to take: only a readable board named like the company, and only when exactly one is (review,
 *  2026-11-30: a page can link a customer's, a partner's or a portfolio company's board). A readable board not named
 *  like the company is never taken; it comes back as "unnamed" so a person can look. Workable and the detection-only
 *  systems are named, not read. */
export function chooseBoard(refs: CountedRef[], c: { name: string; domain: string | null; slug: string | null }): Choice {
  const readable = refs.filter((r): r is CountedRef & { system: Ats } => READ_SYSTEMS.has(r.system as Ats));
  const named = readable.filter((r) => namedLike(r.slug, c));
  // Among several named boards, the one whose name is exactly the company's ("linear", not "linearhealth")
  const exact = named.length > 1 ? named.filter((r) => namedExactly(r.slug, c)) : named;
  if (exact.length === 1) return { kind: "read", system: exact[0].system, slug: exact[0].slug };
  if (named.length > 1) return { kind: "several", count: named.length };
  if (readable.length > 0) return { kind: "unnamed", system: readable[0].system, slug: readable[0].slug };
  const other = refs[0];
  return other ? { kind: "unread", system: other.system, slug: other.slug } : { kind: "none" };
}

/** A board name as an ilike pattern that matches only itself, in any letter case: LIKE's _ and %, PostgREST's * (its
 *  alias for %) and the backslash are escaped. */
export const likeExactly = (slug: string): string => slug.replace(/[\\_%*]/g, (c) => `\\${c}`);
