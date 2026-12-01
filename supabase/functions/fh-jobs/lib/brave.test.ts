import { describe, expect, it, vi } from "vitest";
import { BRAVE_ENDPOINT, braveSearch } from "./brave";

describe("braveSearch", () => {
  it("sends one GET with the key in its header, the query and 20 results asked, and returns the reply", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const search = braveSearch("k-123", async (url, init) => {
      seen.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ web: { results: [] } }), { headers: { "content-type": "application/json" } });
    });
    expect(await search('"Acme" (site:jobs.lever.co)')).toEqual({ ok: true, reply: { web: { results: [] } } });
    const u = new URL(seen[0].url);
    expect(`${u.origin}${u.pathname}`).toBe(BRAVE_ENDPOINT);
    expect(u.searchParams.get("q")).toBe('"Acme" (site:jobs.lever.co)');
    expect(u.searchParams.get("count")).toBe("20");
    expect((seen[0].init.headers as Record<string, string>)["X-Subscription-Token"]).toBe("k-123");
    expect(seen[0].init.signal).toBeInstanceOf(AbortSignal);
  });
  it("says rate_limited on 429 and unavailable on any other failure, logging the status only", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await braveSearch("k", async () => new Response("", { status: 429 }))("q")).toEqual({ ok: false, reason: "rate_limited" });
    expect(await braveSearch("k", async () => new Response("", { status: 401 }))("q")).toEqual({ ok: false, reason: "unavailable" });
    expect(await braveSearch("k", async () => { throw new TypeError("network"); })("secret query")).toEqual({ ok: false, reason: "unavailable" });
    expect(await braveSearch("k", async () => new Response("not json"))("q")).toEqual({ ok: false, reason: "unavailable" });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret query|k-123/);
    log.mockRestore();
  });
});
