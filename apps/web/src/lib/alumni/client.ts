// The page's side of POST /api/alumni (user, 2026-11-29): one search a company while the tab is open. The answer is
// kept in memory for the tab only (a module-level map), never stored: another role at the same company shows the same
// people without spending another search.

import { fail, ok, type Result } from "../profile/types";
import { ALUMNI_COPY } from "./copy";
import type { AlumniFound } from "./handle";
import { profileUrl, type Person } from "./parse";

export const ALUMNI_PATH = "/api/alumni";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const asPeople = (v: unknown): Person[] | null =>
  Array.isArray(v) && v.every((p) => isRecord(p) && typeof p.name === "string" && profileUrl(p.url) === p.url && typeof p.headline === "string")
    ? (v as Person[]) : null;

/** The route's answer, checked; null when it is not the shape it should be. */
export function readFound(answer: unknown): AlumniFound | null {
  if (!isRecord(answer) || !Array.isArray(answer.schools)) return null;
  const alumni = asPeople(answer.alumni);
  const team = asPeople(answer.team);
  return alumni && team ? { schools: answer.schools.filter((s): s is string => typeof s === "string"), alumni, team } : null;
}

/** One request a company per tab: the request itself is kept, so two calls at once (React's double effects in
 *  development, a quick change of role) share it instead of spending two searches (review, 2026-11-29). A failure is
 *  dropped, so Try again asks once more. */
const kept = new Map<number, Promise<Result<AlumniFound>>>();

async function ask(companyId: number, family: string | null, fetcher: typeof fetch): Promise<Result<AlumniFound>> {
  try {
    const response = await fetcher(ALUMNI_PATH, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ companyId, family }) });
    const answer: unknown = await response.json().catch(() => null);
    const found = response.ok ? readFound(answer) : null;
    if (found) return ok(found);
    if (isRecord(answer) && typeof answer.error === "string" && answer.error.trim()) return fail(answer.error);
    console.error(`Foothold alumni: the route answered ${response.status} in a shape the page does not know`);
    return fail(ALUMNI_COPY.failed);
  } catch (cause) {
    console.error("Foothold alumni: the request did not arrive", cause instanceof Error ? cause.name : "unknown");
    return fail(ALUMNI_COPY.failed);
  }
}

/** Searches go one after another in a tab (review, 2026-12-01): Connections can start several at once, and each sends
 *  a request a school to Brave at the same moment, which its rate limit may refuse after the day's search is taken. */
let turn: Promise<unknown> = Promise.resolve();

export function requestAlumni(companyId: number, family: string | null, fetcher: typeof fetch = fetch): Promise<Result<AlumniFound>> {
  const running = kept.get(companyId);
  if (running) return running;
  const mine = turn.then(() => ask(companyId, family, fetcher));
  turn = mine.catch(() => undefined);
  const request = mine.then((result) => {
    if (!result.ok) kept.delete(companyId);
    return result;
  });
  kept.set(companyId, request);
  return request;
}

/** For tests: forget what this tab kept. */
export const forgetAlumni = () => kept.clear();
