// One Brave Search API request for the search task, the same endpoint and request as the web app's alumni search
// (apps/web/src/lib/alumni/brave.ts). The key comes from the function's secret BRAVE_API_KEY (index.ts). A failure is
// logged with its status only, never the query or the reply. `fetch` is passed in. No Deno or Node imports.

export const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const RESULTS = 20;
const TIMEOUT_MS = 10_000;

/** A failure: 429 (rate_limited), 401, 402 or 403 (refused: key, plan or credit), anything else (unavailable). */
export type SearchAnswer = { ok: true; reply: unknown } | { ok: false; reason: "rate_limited" | "refused" | "unavailable"; status?: number };
export type Search = (query: string) => Promise<SearchAnswer>;

export function braveSearch(apiKey: string, fetcher: (url: string, init: RequestInit) => Promise<Response>): Search {
  return async (query) => {
    try {
      const url = `${BRAVE_ENDPOINT}?${new URLSearchParams({ q: query, count: String(RESULTS), safesearch: "strict" })}`;
      const res = await fetcher(url, {
        headers: { Accept: "application/json", "X-Subscription-Token": apiKey }, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error(`Foothold board search: Brave answered ${res.status}`);
        const reason = res.status === 429 ? "rate_limited" : [401, 402, 403].includes(res.status) ? "refused" : "unavailable";
        return { ok: false, reason, status: res.status };
      }
      return { ok: true, reply: await res.json() };
    } catch (cause) {
      console.error("Foothold board search: the Brave request failed", cause instanceof Error ? cause.name : "unknown");
      return { ok: false, reason: "unavailable" };
    }
  };
}
