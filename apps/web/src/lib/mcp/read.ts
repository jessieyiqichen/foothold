// The MCP server's reads: only the public functions a signed-out visitor's pages call (fh_public_roles,
// fh_public_company, fh_public_posting), under the anonymous role, each read and checked by the pages' own readers.
import type { CardRole, CompanyCard } from "../cards/types";
import { PUBLIC_COMPANY_RPC } from "../company/constants";
import { readCompany } from "../company/rows";
import type { Match } from "../matches/types";
import { fail, ok, type Result } from "../profile/types";
import { PUBLIC_ROLES_RPC, publicRolesArgs, readPublicRoles, rpcWithRetry, type PublicDb } from "../public/remote";
import { MCP_COPY, SEARCH_LIMIT } from "./constants";
import { searchFilters, type SearchRolesInput } from "./inputs";

export const PUBLIC_POSTING_RPC = "fh_public_posting";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The public row of fh_public_company has no person, score or decision; the page's reader expects those keys. */
const asPublic = (data: unknown) => (Array.isArray(data)
  ? data.map((row) => (isRecord(row) ? { ...row, shared: [], score: 0, person: null, best_role: null, decision: null, decided_at: null } : row))
  : data);

async function call(db: PublicDb, name: string, args: object): Promise<{ data: unknown } | null> {
  try {
    const { data, error } = await rpcWithRetry(db, name, args);
    if (error) throw new Error(error.message);
    return { data };
  } catch (cause) {
    console.error(`Foothold MCP: could not load ${name}: ${cause instanceof Error ? cause.message : String(cause)}`);
    return null;
  }
}

/** fh_public_roles' arguments for an agent's search: the page's own, with the agent's limit. */
export const searchArgs = (input: SearchRolesInput) =>
  ({ ...publicRolesArgs(searchFilters(input), input.offset ?? 0), p_limit: input.limit ?? SEARCH_LIMIT.default });

export async function searchRoles(db: PublicDb, input: SearchRolesInput): Promise<Result<{ rows: Match[]; total: number }>> {
  const answer = await call(db, PUBLIC_ROLES_RPC, searchArgs(input));
  const page = answer ? readPublicRoles(answer.data) : null;
  if (!page) return fail(MCP_COPY.loadFailed);
  return ok({ rows: page.matches, total: page.total });
}

/** A company with its roles, by the company or by one of its roles; null when there is none (or the role has no
 *  company page, as some Hacker News posts). */
export async function loadPublicCompany(db: PublicDb, by: { company: string } | { role: string }): Promise<Result<CompanyCard | null>> {
  const args = "company" in by ? { p_company: by.company, p_role: null } : { p_company: null, p_role: by.role };
  const answer = await call(db, PUBLIC_COMPANY_RPC, args);
  if (!answer) return fail(MCP_COPY.loadFailed);
  if (Array.isArray(answer.data) && answer.data.length === 0) return ok(null);
  const page = readCompany(asPublic(answer.data));
  if (!page) {
    console.error(`Foothold MCP: ${PUBLIC_COMPANY_RPC} answered in an unexpected shape`);
    return fail(MCP_COPY.loadFailed);
  }
  return ok(page.card);
}

export interface PostingRead { location: string | null; text: string | null }

/** The posting's place and text (open board postings with a company page only); empty when it has none. */
export async function loadPosting(db: PublicDb, roleId: string): Promise<Result<PostingRead>> {
  const answer = await call(db, PUBLIC_POSTING_RPC, { p_role: roleId });
  if (!answer) return fail(MCP_COPY.loadFailed);
  const row = Array.isArray(answer.data) ? answer.data[0] : null;
  if (!isRecord(row)) return ok({ location: null, text: null });
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return ok({ location: text(row.location), text: text(row.text) });
}

export interface RoleRead { card: CompanyCard; role: CardRole; location: string | null; postingText: string | null }

/** One open role with its company and place; null when there is no such open role. */
export async function loadRole(db: PublicDb, roleId: string, withText: boolean): Promise<Result<RoleRead | null>> {
  const [company, posting] = await Promise.all([loadPublicCompany(db, { role: roleId }), loadPosting(db, roleId)]);
  if (!company.ok) return company;
  const role = company.value?.roles.find((r) => r.id === roleId);
  if (!company.value || !role) return ok(null);
  // The place is a nicety: a failed posting read still answers with the role's facts
  const read = posting.ok ? posting.value : { location: null, text: null };
  return ok({ card: company.value, role, location: read.location, postingText: withText ? read.text : null });
}
