// POST /api/alumni as logic the tests can run (user, 2026-11-29): who to write to at one company, for the signed-in
// person. Their schools (set on the profile, else read from their resume) and the company's name are read with their
// own token, so row-level security decides what they reach. One search a company is taken through
// fh_take_alumni_run (a per-person and an everyone limit per day: Brave bills per request); then LinkedIn profiles at
// the company that name one of the schools, one search a school, run together (user, 2026-11-29, 做法1: up to four
// school searches and the team search, so up to five Brave requests a run; the user accepted the cost), and only when
// there are none, people on the role's team. Nothing found is stored.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isJson } from "../connector/handle";
import { FAMILIES } from "../profile/roles";
import type { Search } from "./brave";
import { peopleFrom, type Person } from "./parse";
import { alumniQueries, teamQuery } from "./query";
import { pickAcrossSchools, rankPeople } from "./rank";
import { personSchools } from "./schools";

export type AlumniDb = Pick<SupabaseClient, "from" | "rpc">;
export const TAKE_ALUMNI_RUN_RPC = "fh_take_alumni_run";

/** People kept from all the school searches: three shown, the rest behind "Show N more" (user, 2026-11-29). */
export const ALUMNI_MAX = 6;

export interface AlumniFound {
  schools: string[];
  alumni: Person[];
  /** People on the role's team, only when no alumni were found */
  team: Person[];
}
export type AlumniAnswer = { status: number; body: AlumniFound | { error: string } };

export const ALUMNI_ERRORS = {
  signedOut: "Sign in to look for people to write to",
  notJson: "Send JSON",
  badBody: "Say which company",
  noKey: "The search isn't set up yet",
  noProfile: "Add your resume first",
  noCompany: "That company isn't in Foothold",
  limit: "That's today's searches used up. Try again tomorrow",
  failed: "The search didn't work, try again later",
} as const;

const refuse = (status: number, error: string): AlumniAnswer => ({ status, body: { error } });
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const FAMILY_IDS: readonly string[] = FAMILIES.map((f) => f.id);

/** The request's company id and the role's family (any unknown family is ignored), or null. */
function readBody(body: unknown): { companyId: number; family: string | null } | null {
  if (!isRecord(body) || typeof body.companyId !== "number" || !Number.isSafeInteger(body.companyId) || body.companyId < 1) return null;
  const family = typeof body.family === "string" && FAMILY_IDS.includes(body.family) ? body.family : null;
  return { companyId: body.companyId, family };
}

/** The profile's schools and the company's name, read as the person; undefined for what is not there. */
async function readInputs(db: AlumniDb, userId: string, companyId: number) {
  const profile = await db.from("fh_profiles").select("resume_text, schools").eq("user_id", userId).maybeSingle();
  if (profile.error) throw new Error(profile.error.message);
  const company = await db.from("fh_companies").select("name").eq("id", companyId).maybeSingle();
  if (company.error) throw new Error(company.error.message);
  const p = isRecord(profile.data) ? profile.data : null;
  const schools = p ? personSchools({ schools: (p.schools as string[] | null) ?? null, resumeText: typeof p.resume_text === "string" ? p.resume_text : "" }).schools : undefined;
  const name = isRecord(company.data) && typeof company.data.name === "string" && company.data.name.trim() ? company.data.name.trim() : undefined;
  return { schools, name };
}

/** Every school search at once; the people they found, once each, the schools taking turns, or null when a
 *  search failed and the rest found nobody (review, 2026-11-29: that is not "no alumni", and the team search would
 *  spend one more request). */
async function findAlumni(search: Search, name: string, family: string | null, schools: string[]): Promise<Person[] | null> {
  const replies = await Promise.all(alumniQueries(name, schools).map((q) => search(q)));
  const found = replies.flatMap((r) => (r.ok ? peopleFrom(r.reply, name, schools) : [])).filter((p) => p.school !== null);
  if (found.length === 0 && replies.some((r) => !r.ok)) return null;
  const once = found.filter((p, i) => found.findIndex((q) => q.url === p.url) === i);
  return pickAcrossSchools(once, family, schools, ALUMNI_MAX);
}

async function find(search: Search, name: string, family: string | null, schools: string[]): Promise<AlumniFound | null> {
  const alumni = schools.length > 0 ? await findAlumni(search, name, family, schools) : [];
  if (alumni === null) return null;
  if (alumni.length > 0) return { schools, alumni, team: [] };
  const team = await search(teamQuery(name, family));
  if (!team.ok) return null;
  return { schools, alumni: [], team: rankPeople(peopleFrom(team.reply, name, schools).map((p) => ({ ...p, school: null })), family, schools) };
}

export async function handleAlumniRequest(
  signedIn: { db: AlumniDb; userId: string } | null,
  deps: { contentType: string | null; body: unknown; search: Search | null },
): Promise<AlumniAnswer> {
  if (!signedIn) return refuse(401, ALUMNI_ERRORS.signedOut);
  if (!isJson(deps.contentType)) return refuse(415, ALUMNI_ERRORS.notJson);
  const asked = readBody(deps.body);
  if (!asked) return refuse(400, ALUMNI_ERRORS.badBody);
  if (!deps.search) {
    console.error("Foothold alumni: BRAVE_API_KEY is not set on the server");
    return refuse(503, ALUMNI_ERRORS.noKey);
  }
  try {
    const { schools, name } = await readInputs(signedIn.db, signedIn.userId, asked.companyId);
    if (schools === undefined) return refuse(409, ALUMNI_ERRORS.noProfile);
    if (name === undefined) return refuse(404, ALUMNI_ERRORS.noCompany);
    const run = await signedIn.db.rpc(TAKE_ALUMNI_RUN_RPC, { p_company: asked.companyId });
    if (run.error) throw new Error(run.error.message);
    if (run.data !== true) return refuse(429, ALUMNI_ERRORS.limit);
    const found = await find(deps.search, name, asked.family, schools);
    return found ? { status: 200, body: found } : refuse(502, ALUMNI_ERRORS.failed);
  } catch (cause) {
    console.error("Foothold alumni: could not read the profile or the company, or take a run", cause instanceof Error ? cause.message : cause);
    return refuse(502, ALUMNI_ERRORS.failed);
  }
}
