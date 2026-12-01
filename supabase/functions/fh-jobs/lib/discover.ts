// Finds a company's job board from its own site, for the careers task: the home page, then at most one careers page,
// and the board name read from the links found there (board-links.ts). Limits (review, 2026-11-30):
//   - at most REQUESTS_MAX requests to the company's site in all, every redirect and robots.txt included;
//   - robots.txt is read for each host before that host is asked anything else (a home page that moves to www means
//     reading www's robots.txt too), parsed once per host;
//   - every host's name is resolved first and must give only public addresses (dns.ts), failing closed;
//   - at most CANDIDATES_MAX careers links are considered.
// The board itself is not read here. `fetch` and the DNS lookup are passed in. No Deno or Node imports.

import { type Ats } from "./parse.ts";
import { boardFromUrl, type BoardSystem, boardsInHtml, chooseBoard, type CountedRef } from "./board-links.ts";
import { hostChecker, type Lookup } from "./dns.ts";
import { type Fetcher, type FetchOptions, fetchSite, type PageResult } from "./fetch-page.ts";
import { parseRobots, type Robots, verdictOf } from "./robots.ts";
import { careersCandidates, startUrl } from "./site.ts";

/** Seven, not five: a site that moves to www costs a second robots.txt read (2026-11-30 dry run: 5 of 30 ran out at five). */
export const REQUESTS_MAX = 7;
export const PAGE_TIMEOUT_MS = 10_000;
export const PAGE_BYTES_MAX = 1_500_000;
const ROBOTS_BYTES_MAX = 256_000;
const MAX_REDIRECTS = 2;
const CANDIDATES_MAX = 5;

export interface CareersCompany { name: string; website: string | null; domain: string | null; slug: string | null }
export type Where = "website" | "home" | "careers" | "search";
export type Miss =
  | "bad website" | "robots" | "robots-ai" | "no site answer" | "no link found" | "no careers page" | "several boards"
  | "request budget" | "dns-unchecked" | "private address";
export type Discovery =
  | { kind: "read"; system: Ats; slug: string; where: Where }
  | { kind: "unread"; system: BoardSystem; slug: string; where: Where }
  | { kind: "unnamed"; system: BoardSystem; slug: string; where: Where }
  | { kind: "none"; reason: Miss };
/** `fetches`: requests made to the company's site, redirects included. */
export interface Discovered { result: Discovery; fetches: number }

/** One company's requests: their shared options and budget, and the robots.txt read for each host. */
interface Session { f: Fetcher; opts: FetchOptions; robots: Map<string, Robots> }
type Stop = { kind: "stop"; reason: Miss };

/** The board the found links point at, or null when they name none. */
function fromRefs(refs: CountedRef[], c: CareersCompany, where: Where): Discovery | null {
  const choice = chooseBoard(refs, c);
  if (choice.kind === "several") return { kind: "none", reason: "several boards" };
  return choice.kind === "none" ? null : { ...choice, where };
}

/** The links of a fetched page or of the board a redirect pointed at. */
function refsOf(r: PageResult): CountedRef[] {
  if (r.kind === "page") return boardsInHtml(r.body);
  const ref = r.kind === "board" ? boardFromUrl(r.url) : null;
  return ref ? [{ ...ref, count: 1 }] : [];
}

/** Why a failed request stops the company. */
const missOf = (r: PageResult & { kind: "fail" }, otherwise: Miss): Miss =>
  r.reason === "budget" ? "request budget" : r.reason === "dns-unchecked" || r.reason === "private address" ? r.reason : otherwise;

/** Reads a host's robots.txt once. A missing file (4xx) allows everything; one that cannot be read stops the company.
 *  When the file moved to another host of the site (often to www), it is that host's file too. */
async function robotsOf(s: Session, url: URL): Promise<Robots | Stop> {
  const known = s.robots.get(url.hostname);
  if (known) return known;
  const r = await fetchSite(new URL("/robots.txt", url.origin), s.f, { ...s.opts, anyType: true, maxBytes: ROBOTS_BYTES_MAX, sameHost: false });
  // A robots.txt that redirects to a job board (or anything that is not a page) is not a missing file: skip the site
  if (r.kind === "board" || r.kind === "moved") return { kind: "stop", reason: "robots" };
  const gone = r.kind === "fail" && r.status !== undefined && r.status >= 400 && r.status < 500;
  if (r.kind === "fail" && !gone) return { kind: "stop", reason: missOf(r, "no site answer") };
  const robots = parseRobots(r.kind === "page" ? r.body : null);
  s.robots.set(url.hostname, robots);
  if (r.kind === "page") s.robots.set(r.url.hostname, robots);
  return robots;
}

/** Why robots.txt forbids this URL, or null when it allows it. */
function forbidden(robots: Robots, url: URL): Miss | null {
  const v = verdictOf(robots, `${url.pathname}${url.search}`);
  return v === "allowed" ? null : v === "ai" ? "robots-ai" : "robots";
}

/** A page, reading each new host's robots.txt before asking that host for it. */
async function pageOf(s: Session, start: URL): Promise<PageResult | Stop> {
  let url = start;
  for (let moves = 0; moves <= MAX_REDIRECTS; moves++) {
    const robots = await robotsOf(s, url);
    if ("kind" in robots) return robots;
    const no = forbidden(robots, url);
    if (no) return { kind: "stop", reason: no };
    const r = await fetchSite(url, s.f, s.opts);
    if (r.kind !== "moved") return r;
    url = r.url;
  }
  return { kind: "fail", reason: "redirects" };
}

/** The first careers candidate robots.txt allows, fetched; a candidate on a host whose robots.txt is unread costs
 *  that read. Only one careers page is ever fetched. */
async function careersPage(s: Session, home: PageResult & { kind: "page" }): Promise<PageResult | Stop> {
  let last: Stop = { kind: "stop", reason: "no careers page" };
  for (const u of careersCandidates(home.body, home.url).slice(0, CANDIDATES_MAX)) {
    const robots = s.robots.get(u.hostname);
    const no = robots ? forbidden(robots, u) : null;
    if (no) { last = { kind: "stop", reason: no }; continue; }
    const r = await pageOf(s, u);
    if (r.kind === "stop" && (r.reason === "robots" || r.reason === "robots-ai")) { last = r; continue; }
    return r;
  }
  return last;
}

/** The company's job board, or why none was found. */
export async function discover(c: CareersCompany, f: Fetcher, userAgent: string, extra: { signal?: AbortSignal; lookup?: Lookup } = {}): Promise<Discovered> {
  const own = typeof c.website === "string" && c.website.length <= 2000 ? boardFromUrl(c.website) : null;
  if (own) return { result: fromRefs([{ ...own, count: 1 }], c, "website")!, fetches: 0 };
  const start = typeof c.website === "string" ? startUrl(c.website) : null;
  if (!start) return { result: { kind: "none", reason: "bad website" }, fetches: 0 };
  const budget = { left: REQUESTS_MAX };
  const opts: FetchOptions = {
    userAgent, timeoutMs: PAGE_TIMEOUT_MS, maxBytes: PAGE_BYTES_MAX, maxRedirects: MAX_REDIRECTS, budget,
    checkHost: hostChecker(extra.lookup), sameHost: true, signal: extra.signal,
  };
  const s: Session = { f, opts, robots: new Map() };
  const done = (result: Discovery): Discovered => ({ result, fetches: REQUESTS_MAX - budget.left });

  const home = await pageOf(s, start);
  if (home.kind === "stop") return done({ kind: "none", reason: home.reason });
  if (home.kind === "fail") return done({ kind: "none", reason: missOf(home, "no site answer") });
  const onHome = fromRefs(refsOf(home), c, "home");
  if (onHome || home.kind !== "page") return done(onHome ?? { kind: "none", reason: "no link found" });

  const careers = await careersPage(s, home);
  if (careers.kind === "stop") return done({ kind: "none", reason: careers.reason });
  if (careers.kind === "fail") return done({ kind: "none", reason: missOf(careers, "no careers page") });
  return done(fromRefs(refsOf(careers), c, "careers") ?? { kind: "none", reason: "no link found" });
}
