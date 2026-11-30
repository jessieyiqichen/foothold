// One Brave Search API request (user, 2026-11-29: the alumni search). The key stays on the server (BRAVE_API_KEY);
// a failure is logged with its status only, never the query (it names the person's schools) or the reply.

export const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const RESULTS = 20;
/** The school searches run together, then the team search after them: two rounds inside the route's 30 seconds
 *  (review, 2026-11-29; one search a school since 做法1) */
const TIMEOUT_MS = 10_000;

export type SearchResult = { ok: true; reply: unknown } | { ok: false; reason: "rate_limited" | "unavailable" };
export type Search = (query: string) => Promise<SearchResult>;

export function braveSearch(apiKey: string, fetcher: typeof fetch = fetch): Search {
  return async (query) => {
    try {
      const url = `${BRAVE_ENDPOINT}?${new URLSearchParams({ q: query, count: String(RESULTS), safesearch: "strict" })}`;
      const res = await fetcher(url, {
        headers: { Accept: "application/json", "X-Subscription-Token": apiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        console.error(`Foothold alumni: Brave answered ${res.status}`);
        return { ok: false, reason: res.status === 429 ? "rate_limited" : "unavailable" };
      }
      return { ok: true, reply: await res.json() };
    } catch (cause) {
      console.error("Foothold alumni: the Brave request failed", cause instanceof Error ? cause.name : "unknown");
      return { ok: false, reason: "unavailable" };
    }
  };
}
