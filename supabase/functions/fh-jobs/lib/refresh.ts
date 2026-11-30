// The daily re-check of a company's job board: which roles to write, which to re-open and which to mark closed.
// Closing is the one step that loses information, so it happens only when the board clearly answered with its whole
// list; any doubt closes nothing and the role waits for the next day's check.
// Known gap, left as it is on purpose: a board that answers 404 (or never answers) every day is treated as "no
// answer", so its roles are never closed. Telling "the company moved or closed its board" from "the board is down
// today" needs more than one day's answer, and nothing here keeps that history yet.
// No Deno or Node imports, so vitest tests this code and the Edge Function runs it unchanged.

import { familyOf, levelOf, ROLES_VERSION } from "../../../../packages/core/src/roles.ts";
import { type Ats, type AtsJob, JOBS_PER_COMPANY_MAX } from "./parse.ts";

/** A role already stored for the company, as fh_stored_roles returns it (text_sha256: SHA-256 hex of the text). */
export interface StoredRole {
  id: number;
  sourceId: string;
  closedAt: string | null;
  title: string | null;
  postedAt: string | null;
  textSha256: string | null;
}

export type RefreshPlan =
  | { ok: true; upsert: AtsJob[]; reopen: number[]; close: number[] }
  | { ok: false; reason: string };

const listOf = (raw: unknown, key: string): unknown[] | null => {
  const v = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>)[key] : undefined;
  return Array.isArray(v) ? v : null;
};

/** How many rows the board's answer lists, before the parser drops any; null when it is not the system's shape. */
export function listedCount(ats: Ats, raw: unknown): number | null {
  switch (ats) {
    case "ashby": case "greenhouse": case "workable": return listOf(raw, "jobs")?.length ?? null;
    case "bamboohr": return listOf(raw, "result")?.length ?? null;
    case "lever": case "rippling": case "gem": return Array.isArray(raw) ? raw.length : null;
  }
}

/** The id each system gives a row, the same field its parser reads. */
const ID_FIELD: Record<Ats, string> = {
  ashby: "id", greenhouse: "id", lever: "id", workable: "shortcode", rippling: "uuid", gem: "id", bamboohr: "id",
};

/** The rows of the board's answer, as listedCount counts them; null when it is not the system's shape. */
function rowsOf(ats: Ats, raw: unknown): unknown[] | null {
  switch (ats) {
    case "ashby": case "greenhouse": case "workable": return listOf(raw, "jobs");
    case "bamboohr": return listOf(raw, "result");
    case "lever": case "rippling": case "gem": return Array.isArray(raw) ? raw : null;
  }
}

/** The total a board says it has, where its answer carries one (Greenhouse meta.total, BambooHR meta.totalCount). */
function statedTotal(ats: Ats, raw: unknown): number | null {
  const meta = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { meta?: unknown }).meta : undefined;
  if (!meta || typeof meta !== "object") return null;
  const n = ats === "greenhouse" ? (meta as { total?: unknown }).total : ats === "bamboohr" ? (meta as { totalCount?: unknown }).totalCount : null;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
}

/** Every id the board's answer lists, past the parser's per-company limit too (Anthropic listed 627 on 2026-11-30 and
 *  only 300 are read): what closing compares against. An Ashby row the board marks unlisted is not on the board.
 *  null when the answer is not the system's shape, any row has no id, or the board states a total its rows do not
 *  reach (one page of a longer list), so a role is never closed on a guess (review, 2026-11-30). */
export function listedIds(ats: Ats, raw: unknown): string[] | null {
  const rows = rowsOf(ats, raw);
  if (rows === null) return null;
  const total = statedTotal(ats, raw);
  if (total !== null && total !== rows.length) return null;
  const ids = new Set<string>();
  for (const row of rows) {
    const r = row && typeof row === "object" && !Array.isArray(row) ? (row as Record<string, unknown>) : null;
    if (ats === "ashby" && r?.isListed === false) continue;
    const id = r?.[ID_FIELD[ats]];
    if (typeof id !== "string" && typeof id !== "number") return null;
    ids.add(String(id));
  }
  return [...ids];
}

const sameMoment = (a: string | null, b: string | null) =>
  a === null || b === null ? a === b : Date.parse(a) === Date.parse(b);

/**
 * What one board's answer means for the roles stored for that company.
 * - upsert: roles never stored, and stored roles whose title, text or first-posted date changed. On a system whose
 *   list carries no text (`needsDetail`: Rippling, BambooHR) the text is not compared, and a date only when the list
 *   gives one. A written role is open again (the write sets closed_at null).
 * - reopen: stored closed roles that came back unchanged. With the whole id list, a closed role listed past the
 *   parser's limit (or in a row the parser drops) is re-opened as stored, without its title or text compared: it is
 *   on the board, and its next parsed read rewrites it if it changed. Such a role, still listed, also never closes.
 * - close: the company's open roles not in the answer, whatever board name they were stored under.
 * Closing and re-opening compare against every id the board lists (`ids`, from listedIds), so a company with more
 * roles than JOBS_PER_COMPANY_MAX still has its gone roles closed. Nothing is closed when the answer is not a job
 * list, when it lists rows the parser could not read, or when the parser stopped at the limit and the whole id list
 * is not known (ids null).
 * hashes: SHA-256 hex of each job's text, by job id, computed by the worker the same way fh_stored_roles does.
 */
export function planRefresh(a: {
  ats: Ats; slug: string; stored: StoredRole[]; jobs: AtsJob[]; listed: number | null; needsDetail: boolean;
  hashes: ReadonlyMap<string, string>; ids?: readonly string[] | null;
}): RefreshPlan {
  if (a.listed === null) return { ok: false, reason: "the board's answer was not a job list" };
  if (a.listed > 0 && a.jobs.length === 0) return { ok: false, reason: `the board listed ${a.listed} rows and none could be read` };
  const key = (j: AtsJob) => `${a.ats}:${a.slug}:${j.id}`;
  const known = new Map(a.stored.map((s) => [s.sourceId, s]));
  const changed = (j: AtsJob, s: StoredRole) =>
    s.title !== j.title
    || (j.postedAt !== null && !sameMoment(j.postedAt, s.postedAt))
    || (!a.needsDetail && (a.hashes.get(j.id) ?? null) !== s.textSha256);
  const upsert = a.jobs.filter((j) => {
    const s = known.get(key(j));
    return s === undefined || changed(j, s);
  });
  const written = new Set(upsert.map(key));
  // listedIds gives every row's id or null, so with ids the whole list is known; else only the parsed jobs are
  const whole = a.ids != null;
  const seen = new Set(whole ? (a.ids ?? []).map((id) => `${a.ats}:${a.slug}:${id}`) : a.jobs.map(key));
  const cut = a.jobs.length >= JOBS_PER_COMPANY_MAX && !whole;
  return {
    ok: true,
    upsert,
    reopen: a.stored.filter((s) => s.closedAt !== null && seen.has(s.sourceId) && !written.has(s.sourceId)).map((s) => s.id),
    close: cut ? [] : a.stored.filter((s) => s.closedAt === null && !seen.has(s.sourceId)).map((s) => s.id),
  };
}

/** A role's family, level and the title rules' version, written with the role so fh-roles has nothing left to do. */
export const labelled = (title: string | null) => ({ family: familyOf(title), level: levelOf(title), roles_version: ROLES_VERSION });
