// One page of a company's own site, for the careers task: https only, redirects followed by hand and only on the same
// site, a redirect to a hiring system handed back unfetched, a timeout, and at most maxBytes of the body read.
// `fetch` is passed in, so this runs under vitest with a fake and in the Edge Function with the real one.
// No Deno or Node imports.

import { boardFromUrl } from "./board-links.ts";
import { safeUrl, sameSite } from "./site.ts";

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export interface FetchOptions {
  userAgent: string;
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  /** Accept any content type (robots.txt); otherwise only HTML, or no content type at all. */
  anyType?: boolean;
  /** Aborts every request of one company at once, on top of each request's own timeout. */
  signal?: AbortSignal;
}

export type PageResult =
  | { kind: "page"; url: URL; status: number; body: string }
  | { kind: "board"; url: string }
  | { kind: "fail"; reason: "blocked" | "off site" | "redirects" | "status" | "not html" | "network"; status?: number };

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

/** One request; a redirect comes back as the next URL to try, or as a board, or as a refusal. */
async function hop(url: URL, site: string, f: Fetcher, o: FetchOptions): Promise<PageResult | { kind: "next"; url: URL }> {
  let res: Response;
  try {
    res = await f(url.href, {
      redirect: "manual", signal: signalFor(o),
      headers: { "User-Agent": o.userAgent, Accept: o.anyType ? "text/plain, */*;q=0.5" : "text/html, application/xhtml+xml;q=0.9" },
    });
  } catch {
    return { kind: "fail", reason: "network" };
  }
  if (REDIRECTS.has(res.status)) {
    await drop(res);
    const location = res.headers.get("location");
    if (!location) return { kind: "fail", reason: "status", status: res.status };
    let next: URL;
    try { next = new URL(location, url); } catch { return { kind: "fail", reason: "off site" }; }
    if (boardFromUrl(next.href)) return { kind: "board", url: next.href };
    const safe = safeUrl(next);
    return safe && sameSite(safe.hostname, site) ? { kind: "next", url: safe } : { kind: "fail", reason: "off site" };
  }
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
