// Connections' company search (user, 2026-12-01: "用户可以自己搜公司，找他们想要connect的"): any company by name, through
// the Companies page's own reader (fh_companies_list), then the picked company through the company page's reader
// (fh_company), which already holds who to contact there. Pure.
import { TRACKER_STAGES, type Stage } from "../cards/constants";
import type { CompanyFilters, CompanyRow } from "../companies/types";
import { companyHref } from "../company/constants";
import type { CompanyPage } from "../company/types";
import { stageLabel } from "../tracker/stages";
import { SEARCH_MIN_CHARS, SEARCH_RESULTS } from "./constants";
import type { ConnectionCompany } from "./lists";

/** Rows asked of the database before the names are ranked here: more than are shown, so a company whose name matches
 *  is not crowded out by ones that only mention the words in their one-liner. */
export const SEARCH_FETCH = 20;

/** Every company, hiring or not, newest roles first: the search is for a name, not a filter. */
export const searchFilters = (query: string): CompanyFilters => ({ query: query.trim(), stage: "", backer: "", hiring: false, sort: "recent" });

/** Whether there is enough typed to search: one letter matches most of the list. */
export const readyToSearch = (query: string): boolean => query.trim().length >= SEARCH_MIN_CHARS;

/** Names that start with what was typed first, then names that contain it, then the rest (a one-liner match), each
 *  group in the order the database gave; at most SEARCH_RESULTS. */
export function rankByName(rows: readonly CompanyRow[], query: string): CompanyRow[] {
  const q = query.trim().toLowerCase();
  const rank = (row: CompanyRow): number => {
    const name = row.name.toLowerCase();
    return name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2;
  };
  return rows
    .map((row, index) => ({ row, index, rank: rank(row) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, SEARCH_RESULTS)
    .map(({ row }) => row);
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
