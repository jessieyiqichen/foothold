// Finds a company's job board from its own site, for the careers task: robots.txt first, then the home page, then at
// most one careers page, and the board name read from the links found there (board-links.ts). At most FETCHES_MAX
// requests to the site, robots.txt included, each following at most MAX_REDIRECTS redirects within the site. The
// board itself is not read here. `fetch` is passed in. No Deno or Node imports.

import { type Ats } from "./parse.ts";
import { boardFromUrl, type BoardSystem, boardsInHtml, chooseBoard, type CountedRef } from "./board-links.ts";
import { type Fetcher, type FetchOptions, fetchSite, type PageResult } from "./fetch-page.ts";
import { robotsVerdict } from "./robots.ts";
import { careersCandidates, startUrl } from "./site.ts";

export const FETCHES_MAX = 3;
export const PAGE_TIMEOUT_MS = 10_000;
export const PAGE_BYTES_MAX = 1_500_000;
const ROBOTS_BYTES_MAX = 256_000;
const MAX_REDIRECTS = 2;

export interface CareersCompany { name: string; website: string | null; domain: string | null; slug: string | null }
export type Where = "website" | "home" | "careers";
export type Miss = "bad website" | "robots" | "robots-ai" | "no site answer" | "no link found" | "no careers page" | "several boards";
export type Discovery =
  | { kind: "read"; system: Ats; slug: string; where: Where }
  | { kind: "unread"; system: BoardSystem; slug: string; where: Where }
  | { kind: "none"; reason: Miss };
export interface Discovered { result: Discovery; fetches: number }

/** The board the found links point at, or null when they name none. */
function fromRefs(refs: CountedRef[], c: CareersCompany, where: Where): Discovery | null {
  const choice = chooseBoard(refs, c);
  if (choice.kind === "read") return { kind: "read", system: choice.system, slug: choice.slug, where };
  if (choice.kind === "unread") return { kind: "unread", system: choice.system, slug: choice.slug, where };
  if (choice.kind === "several") return { kind: "none", reason: "several boards" };
  return null;
}

/** The links of a fetched page or of the board a redirect pointed at. */
function refsOf(r: PageResult): CountedRef[] {
  if (r.kind === "page") return boardsInHtml(r.body);
  const ref = r.kind === "board" ? boardFromUrl(r.url) : null;
  return ref ? [{ ...ref, count: 1 }] : [];
}

/** robots.txt covers its own host and the same host with or without www (the file usually redirects between them). */
const twin = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** The company's job board, or why none was found. */
export async function discover(c: CareersCompany, f: Fetcher, userAgent: string, signal?: AbortSignal): Promise<Discovered> {
  const own = typeof c.website === "string" ? boardFromUrl(c.website) : null;
  if (own) return { result: fromRefs([{ ...own, count: 1 }], c, "website")!, fetches: 0 };
  const start = typeof c.website === "string" ? startUrl(c.website) : null;
  if (!start) return { result: { kind: "none", reason: "bad website" }, fetches: 0 };

  const opts: FetchOptions = { userAgent, timeoutMs: PAGE_TIMEOUT_MS, maxBytes: PAGE_BYTES_MAX, maxRedirects: MAX_REDIRECTS, signal };
  let fetches = 1;
  const robotsAnswer = await fetchSite(new URL("/robots.txt", start.origin), f, { ...opts, anyType: true, maxBytes: ROBOTS_BYTES_MAX });
  const robots = robotsAnswer.kind === "page" ? robotsAnswer.body : null;
  const robotsGone = robotsAnswer.kind === "fail" && robotsAnswer.status !== undefined && robotsAnswer.status >= 400 && robotsAnswer.status < 500;
  if (robots === null && !robotsGone) return { result: { kind: "none", reason: "no site answer" }, fetches };
  const verdict = robotsVerdict(robots, start.pathname);
  if (verdict !== "allowed") return { result: { kind: "none", reason: verdict === "ai" ? "robots-ai" : "robots" }, fetches };

  fetches++;
  const home = await fetchSite(start, f, opts);
  if (home.kind === "fail") return { result: { kind: "none", reason: "no site answer" }, fetches };
  const onHome = fromRefs(refsOf(home), c, "home");
  if (onHome || home.kind === "board") return { result: onHome ?? { kind: "none", reason: "no link found" }, fetches };

  // Only pages on the host whose robots.txt was read; a careers page elsewhere would need its own robots.txt first.
  const covered = careersCandidates(home.body, home.url).filter((u) => twin(u.hostname) === twin(start.hostname));
  const next = covered.find((u) => robotsVerdict(robots, `${u.pathname}${u.search}`) === "allowed");
  if (!next) return { result: { kind: "none", reason: covered.length > 0 ? "robots" : "no careers page" }, fetches };
  fetches++;
  const careers = await fetchSite(next, f, opts);
  if (careers.kind === "fail") return { result: { kind: "none", reason: "no careers page" }, fetches };
  return { result: fromRefs(refsOf(careers), c, "careers") ?? { kind: "none", reason: "no link found" }, fetches };
}
