import { describe, expect, it } from "vitest";
import { type FetchOptions, fetchSite, type Fetcher } from "./fetch-page";

const opts = (over: Partial<FetchOptions> = {}): FetchOptions => ({
  userAgent: "Foothold-test", timeoutMs: 1000, maxBytes: 1000, maxRedirects: 2, budget: { left: 10 }, checkHost: async () => "ok", ...over,
});
const html = (body: string, status = 200, type = "text/html; charset=utf-8") => new Response(body, { status, headers: { "content-type": type } });
const moved = (location: string, status = 301) => new Response(null, { status, headers: { location } });

/** A fake fetch answering from a table, recording each request. */
function fake(table: Record<string, () => Response | Promise<Response>>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f: Fetcher = async (url, init) => {
    calls.push({ url, init });
    const answer = table[url];
    if (!answer) throw new TypeError("network error");
    return answer();
  };
  return { f, calls };
}

describe("fetchSite", () => {
  it("reads a page with the worker's User-Agent, following no redirect on its own", async () => {
    const { f, calls } = fake({ "https://acme.ai/": () => html("<p>hi</p>") });
    const r = await fetchSite(new URL("https://acme.ai/"), f, opts());
    expect(r).toMatchObject({ kind: "page", status: 200, body: "<p>hi</p>" });
    expect(calls).toHaveLength(1);
    expect(calls[0].init.redirect).toBe("manual");
    expect((calls[0].init.headers as Record<string, string>)["User-Agent"]).toBe("Foothold-test");
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
  });
  it("follows a redirect to the same site and counts the hops", async () => {
    const { f, calls } = fake({
      "https://acme.ai/": () => moved("https://www.acme.ai/"),
      "https://www.acme.ai/": () => moved("/en/", 308),
      "https://www.acme.ai/en/": () => html("ok"),
    });
    const r = await fetchSite(new URL("https://acme.ai/"), f, opts());
    expect(r).toMatchObject({ kind: "page", body: "ok" });
    expect(r.kind === "page" && r.url.href).toBe("https://www.acme.ai/en/");
    expect(calls.map((c) => c.url)).toEqual(["https://acme.ai/", "https://www.acme.ai/", "https://www.acme.ai/en/"]);
  });
  it("stops after maxRedirects", async () => {
    const { f, calls } = fake({
      "https://acme.ai/a": () => moved("/b"), "https://acme.ai/b": () => moved("/c"), "https://acme.ai/c": () => moved("/d"),
    });
    expect(await fetchSite(new URL("https://acme.ai/a"), f, opts())).toEqual({ kind: "fail", reason: "redirects" });
    expect(calls).toHaveLength(3);
  });
  it("does not follow a redirect to a job board: it hands back the address instead", async () => {
    const { f, calls } = fake({ "https://acme.ai/careers": () => moved("https://jobs.ashbyhq.com/acme") });
    expect(await fetchSite(new URL("https://acme.ai/careers"), f, opts())).toEqual({ kind: "board", url: "https://jobs.ashbyhq.com/acme" });
    expect(calls).toHaveLength(1);
  });
  it("refuses a redirect to another site, to http, to an IP address, to a denied site or with no Location", async () => {
    for (const to of ["https://other.com/", "http://acme.ai/", "https://127.0.0.1/", "https://169.254.169.254/", "https://www.linkedin.com/company/acme",
      "https://wellfound.com/company/acme", "https://jobs.lever.co"]) {
      const { f, calls } = fake({ "https://acme.ai/": () => moved(to) });
      expect(await fetchSite(new URL("https://acme.ai/"), f, opts()), to).toEqual({ kind: "fail", reason: "off site" });
      expect(calls).toHaveLength(1);
    }
    const { f } = fake({ "https://acme.ai/": () => new Response(null, { status: 302 }) });
    expect(await fetchSite(new URL("https://acme.ai/"), f, opts())).toEqual({ kind: "fail", reason: "status", status: 302 });
  });
  it("never requests a URL that is not safe, and never a denied site", async () => {
    for (const u of ["http://acme.ai/", "https://10.0.0.1/", "https://www.linkedin.com/", "https://fastaijobs.com/", "https://angel.co/"]) {
      const { f, calls } = fake({});
      expect(await fetchSite(new URL(u), f, opts()), u).toEqual({ kind: "fail", reason: "blocked" });
      expect(calls).toHaveLength(0);
    }
  });
  it("reports a status that is not 2xx, a network error and an answer that is not HTML", async () => {
    const { f } = fake({ "https://acme.ai/404": () => html("no", 404), "https://acme.ai/pdf": () => html("%PDF", 200, "application/pdf") });
    expect(await fetchSite(new URL("https://acme.ai/404"), f, opts())).toEqual({ kind: "fail", reason: "status", status: 404 });
    expect(await fetchSite(new URL("https://acme.ai/pdf"), f, opts())).toEqual({ kind: "fail", reason: "not html" });
    expect(await fetchSite(new URL("https://acme.ai/down"), f, opts())).toEqual({ kind: "fail", reason: "network" });
  });
  it("takes any text for robots.txt, and a page with no content type", async () => {
    const { f } = fake({ "https://acme.ai/robots.txt": () => html("User-agent: *", 200, "text/plain"), "https://acme.ai/": () => new Response(new TextEncoder().encode("<p>")) }); // bytes: no content type
    expect(await fetchSite(new URL("https://acme.ai/robots.txt"), f, opts({ anyType: true }))).toMatchObject({ kind: "page", body: "User-agent: *" });
    expect(await fetchSite(new URL("https://acme.ai/"), f, opts())).toMatchObject({ kind: "page", body: "<p>" });
  });
  it("reads at most maxBytes and stops the download there", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(c) { pulled++; c.enqueue(new TextEncoder().encode("x".repeat(400))); if (pulled > 50) c.close(); },
    });
    const { f } = fake({ "https://acme.ai/": () => new Response(stream, { headers: { "content-type": "text/html" } }) });
    const r = await fetchSite(new URL("https://acme.ai/"), f, opts());
    expect(r.kind === "page" && r.body.length).toBe(1000);
    expect(pulled).toBeLessThan(10);
  });
  it("gives up when the page takes longer than the timeout", async () => {
    const f: Fetcher = (_url, init) => new Promise((_ok, fail) => init.signal!.addEventListener("abort", () => fail(new DOMException("timeout", "TimeoutError"))));
    expect(await fetchSite(new URL("https://acme.ai/"), f, opts({ timeoutMs: 20 }))).toEqual({ kind: "fail", reason: "network" });
  });
});

describe("fetchSite limits (review 2026-11-30)", () => {
  it("counts every request, redirects included, against the company's budget, and stops at zero", async () => {
    const { f, calls } = fake({ "https://acme.ai/a": () => moved("/b"), "https://acme.ai/b": () => moved("/c"), "https://acme.ai/c": () => html("ok") });
    const budget = { left: 2 };
    expect(await fetchSite(new URL("https://acme.ai/a"), f, opts({ budget }))).toEqual({ kind: "fail", reason: "budget" });
    expect(calls).toHaveLength(2);
    expect(budget.left).toBe(0);
    expect(await fetchSite(new URL("https://acme.ai/c"), f, opts({ budget }))).toEqual({ kind: "fail", reason: "budget" });
    expect(calls).toHaveLength(2);
  });
  it("checks the host before every request and makes none when it fails", async () => {
    for (const verdict of ["private address", "dns-unchecked"] as const) {
      const { f, calls } = fake({ "https://acme.ai/": () => html("ok") });
      const budget = { left: 5 };
      expect(await fetchSite(new URL("https://acme.ai/"), f, opts({ budget, checkHost: async () => verdict }))).toEqual({ kind: "fail", reason: verdict });
      expect(calls).toHaveLength(0);
      expect(budget.left).toBe(5);
    }
    const asked: string[] = [];
    const { f } = fake({ "https://acme.ai/": () => moved("https://www.acme.ai/"), "https://www.acme.ai/": () => html("ok") });
    await fetchSite(new URL("https://acme.ai/"), f, opts({ checkHost: async (h) => { asked.push(h); return "ok"; } }));
    expect(asked).toEqual(["acme.ai", "www.acme.ai"]);
  });
  it("with sameHost, hands back a redirect to another host of the site instead of following it", async () => {
    const { f, calls } = fake({ "https://acme.ai/": () => moved("https://www.acme.ai/en"), "https://acme.ai/x": () => moved("/y"), "https://acme.ai/y": () => html("y") });
    const r = await fetchSite(new URL("https://acme.ai/"), f, opts({ sameHost: true }));
    expect(r.kind === "moved" && r.url.href).toBe("https://www.acme.ai/en");
    expect(calls).toHaveLength(1);
    expect(await fetchSite(new URL("https://acme.ai/x"), f, opts({ sameHost: true }))).toMatchObject({ kind: "page", body: "y" });
  });
});
