// Connections' company search (user, 2026-12-01: "用户可以自己搜公司，找他们想要connect的"): any company by its name, read
// as the signed-in person from fh_companies (row-level security lets them read it; the alumni route reads it the same
// way), then the picked company through the company page's reader (fh_company), which already holds who to contact.
//
// Not through fh_companies_list: it also matches one-liners and orders by newest posting, so names went missing
// (measured 2026-12-01 as authenticated: "data" names 42 companies, 2 came back in its first 100 rows; "scale" 17, 9).
// Here names that start with the words come first, then names that contain them; each read took about 10 ms over
// 7,222 companies, measured the same way.
import type { SupabaseClient } from "@supabase/supabase-js";
import { TRACKER_STAGES, type Stage } from "../cards/constants";
import { companyHref } from "../company/constants";
import type { CompanyPage } from "../company/types";
import { fail, ok, type Result } from "../profile/types";
import { stageLabel } from "../tracker/stages";
import { SEARCH_MAX_CHARS, SEARCH_MIN_CHARS, SEARCH_RESULTS } from "./constants";
import type { ConnectionCompany } from "./lists";

export const COMPANIES_TABLE = "fh_companies";

export interface FoundCompany {
  companyId: number;
  name: string;
  oneLiner: string | null;
}

export type SearchDb = Pick<SupabaseClient, "from">;

/** The words as searched: trimmed, at most SEARCH_MAX_CHARS. Answers are kept under this, so "acme " is "acme". */
export const searchWords = (typed: string): string => typed.trim().slice(0, SEARCH_MAX_CHARS);

/** Whether there is enough typed to search: one letter matches most of the list, and a `*` is not a letter (review,
 *  2026-12-01: "**" listed the first six names). */
export const readyToSearch = (typed: string): boolean => searchWords(typed).replace(/\*/g, "").length >= SEARCH_MIN_CHARS;

/** The words as a literal inside an ilike pattern: the pattern's own characters escaped, and a `*` (which PostgREST
 *  reads as `%`, so it cannot be written as itself) as `_`, one character wide, which still matches a real `*`. */
export const likeLiteral = (words: string): string => words.replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "_");

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One row as read, or null when it cannot be named. */
export function rowToFound(row: unknown): FoundCompany | null {
  if (!isRecord(row)) return null;
  const id = typeof row.id === "string" && /^\d+$/.test(row.id) ? Number(row.id) : row.id;
  const name = typeof row.name === "string" ? row.name.trim() : "";
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || !name) return null;
  const oneLiner = typeof row.one_liner === "string" && row.one_liner.trim() ? row.one_liner.trim() : null;
  return { companyId: id, name, oneLiner };
}

/** Names that start with the words first, then names that contain them, each company once, at most SEARCH_RESULTS. */
export function mergeFound(starts: readonly unknown[], contains: readonly unknown[]): FoundCompany[] {
  const seen = new Set<number>();
  const found: FoundCompany[] = [];
  for (const row of [...starts, ...contains]) {
    const company = rowToFound(row);
    if (!company || seen.has(company.companyId)) continue;
    seen.add(company.companyId);
    found.push(company);
    if (found.length === SEARCH_RESULTS) break;
  }
  return found;
}

/** The two reads, run together; `signal` abandons both when newer words are typed, and an abandoned search is no
 *  failure (nothing is logged). */
export async function searchCompanies(db: SearchDb, typed: string, message: string, signal?: AbortSignal): Promise<Result<FoundCompany[]>> {
  const literal = likeLiteral(searchWords(typed));
  const read = (pattern: string, limit: number) => {
    const query = db.from(COMPANIES_TABLE).select("id, name, one_liner").ilike("name", pattern).order("name").order("id").limit(limit);
    return signal ? query.abortSignal(signal) : query;
  };
  try {
    const [starts, contains] = await Promise.all([read(`${literal}%`, SEARCH_RESULTS), read(`%${literal}%`, SEARCH_RESULTS * 2)]);
    if (signal?.aborted) return fail(message);
    const error = starts.error ?? contains.error;
    if (error) throw new Error(error.message);
    if (!Array.isArray(starts.data) || !Array.isArray(contains.data)) throw new Error("the answer was not a list");
    return ok(mergeFound(starts.data, contains.data));
  } catch (cause) {
    if (signal?.aborted) return fail(message);
    console.error(`Foothold: could not search ${COMPANIES_TABLE}: ${cause instanceof Error ? cause.message : String(cause)}`);
    return fail(message);
  }
}

export type SearchState =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; rows: FoundCompany[] };

/** An answer with the words and the try it answered. */
export interface SearchAnswer {
  words: string;
  attempt: number;
  value: SearchState;
}

/** What the box shows: nothing until there is enough typed, an answer only while its words and try are still the
 *  current ones, else Searching (a read is on its way). */
export function shownSearch(enabled: boolean, typed: string, attempt: number, answer: SearchAnswer | null): SearchState {
  if (!enabled || !readyToSearch(typed)) return { kind: "idle" };
  return answer && answer.words === searchWords(typed) && answer.attempt === attempt ? answer.value : { kind: "searching" };
}

/** After a keystroke: a failure is dropped once the words searched change, so it is not shown again for words being
 *  searched afresh; a keystroke that leaves the words as they were (a space) keeps it, with its Try again (review,
 *  2026-12-01: dropping it there left Searching with no read on its way). */
export function afterTyping(answer: SearchAnswer | null, typed: string): SearchAnswer | null {
  return answer?.value.kind === "failed" && answer.words !== searchWords(typed) ? null : answer;
}

const isStage = (value: unknown): value is Stage => (TRACKER_STAGES as readonly unknown[]).includes(value);

/** A picked company as a Connections card: its tracker stage when it has one, the role the page chooses for the
 *  person (else its newest) for the link and the alumni search's team fallback. */
export function connectionFromPage(page: CompanyPage): ConnectionCompany {
  const { card, bestRole, decision } = page;
  const role = card.roles.find((r) => r.id === bestRole) ?? card.roles[0] ?? null;
  return {
    card,
    stage: isStage(decision) ? stageLabel({ decision, closedReason: null }) : null,
    family: role?.family ?? null,
    href: companyHref(card.companyId, role?.id),
  };
}
