// One page of a company's own site, for the careers task: https only, redirects followed by hand and only on the same
// site, a redirect to a hiring system handed back unfetched, a timeout, and at most maxBytes of the body read.
// Every request, redirects included, takes one from the company's shared budget, and every host is checked (dns.ts)
// before it is asked anything (review, 2026-11-30). `fetch` is passed in, so this runs under vitest with a fake and in
// the Edge Function with the real one.
// No Deno or Node imports.

import { boardFromUrl } from "./board-links.ts";
import type { HostCheck } from "./dns.ts";
import { safeUrl, sameSite } from "./site.ts";

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Requests one company may still make; shared by every fetch for that company. */
export interface Budget { left: number }

export interface FetchOptions {
  userAgent: string;
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  budget: Budget;
  /** Asked before each request; anything but "ok" stops it unmade. */
  checkHost: (host: string) => Promise<HostCheck>;
  /** Accept any content type (robots.txt); otherwise only HTML, or no content type at all. */
  anyType?: boolean;
  /** A redirect to another host of the site is handed back ("moved") instead of followed: that host's robots.txt
   *  must be read first. */
  sameHost?: boolean;
  /** Aborts every request of one company at once, on top of each request's own timeout. */
  signal?: AbortSignal;
}

export type FailReason = "blocked" | "off site" | "redirects" | "status" | "not html" | "network" | "budget" | "dns-unchecked" | "private address";
export type PageResult =
  | { kind: "page"; url: URL; status: number; body: string }
  | { kind: "board"; url: string }
  | { kind: "moved"; url: URL }
  | { kind: "fail"; reason: FailReason; status?: number };

const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const HTML_TYPE = /html|xml/i;

function signalFor(o: FetchOptions): AbortSignal {
  const own = AbortSignal.timeout(o.timeoutMs);
  return o.signal && typeof AbortSignal.any === "function" ? AbortSignal.any([own, o.signal]) : own;
}

/** The body as text, at most maxBytes of it; the rest is not downloaded. */
async function readCapped(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, maxBytes - size);
    parts.push(part);
    size += part.length;
  }
  await reader.cancel().catch(() => undefined);
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return new TextDecoder("utf-8").decode(all);
}

const drop = (res: Response) => res.body?.cancel().catch(() => undefined);

/** Where a redirect leads: a board, the next URL on this site (or "moved" to another host), or a refusal. */
function redirectTo(res: Response, url: URL, site: string, o: FetchOptions): PageResult | { kind: "next"; url: URL } {
  const location = res.headers.get("location");
  if (!location) return { kind: "fail", reason: "status", status: res.status };
  let next: URL;
  try { next = new URL(location, url); } catch { return { kind: "fail", reason: "off site" }; }
  if (boardFromUrl(next.href)) return { kind: "board", url: next.href };
  const safe = safeUrl(next);
  if (!safe || !sameSite(safe.hostname, site)) return { kind: "fail", reason: "off site" };
  return o.sameHost && safe.hostname !== url.hostname ? { kind: "moved", url: safe } : { kind: "next", url: safe };
}

/** One request, if the budget and the host check allow it. */
async function hop(url: URL, site: string, f: Fetcher, o: FetchOptions): Promise<PageResult | { kind: "next"; url: URL }> {
  if (o.budget.left <= 0) return { kind: "fail", reason: "budget" };
  const host = await o.checkHost(url.hostname);
  if (host !== "ok") return { kind: "fail", reason: host };
  o.budget.left--;
  let res: Response;
  try {
    res = await f(url.href, {
      redirect: "manual", signal: signalFor(o),
      headers: { "User-Agent": o.userAgent, Accept: o.anyType ? "text/plain, */*;q=0.5" : "text/html, application/xhtml+xml;q=0.9" },
    });
  } catch {
    return { kind: "fail", reason: "network" };
  }
  if (REDIRECTS.has(res.status)) { await drop(res); return redirectTo(res, url, site, o); }
  if (!res.ok) { await drop(res); return { kind: "fail", reason: "status", status: res.status }; }
  const type = res.headers.get("content-type");
  if (!o.anyType && type && !HTML_TYPE.test(type)) { await drop(res); return { kind: "fail", reason: "not html" }; }
  try {
    return { kind: "page", url, status: res.status, body: await readCapped(res, o.maxBytes) };
  } catch {
    return { kind: "fail", reason: "network" };
  }
}

/** Fetches a page of the site `start` is on, following at most maxRedirects redirects within that site. */
export async function fetchSite(start: URL, f: Fetcher, o: FetchOptions): Promise<PageResult> {
  let url = safeUrl(start);
  if (!url) return { kind: "fail", reason: "blocked" };
  const site = url.hostname;
  for (let hops = 0; ; hops++) {
    const r = await hop(url, site, f, o);
    if (r.kind !== "next") return r;
    if (hops >= o.maxRedirects) return { kind: "fail", reason: "redirects" };
    url = r.url;
  }
}
