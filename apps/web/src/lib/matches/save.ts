// Save from a Jobs card (user, 2026-12-01: "job的卡片没有可以save的"). Saving is per company, as everywhere in
// Foothold (the Tracker lists companies); a Jobs row knows its role, so the role's company is looked up first. A
// company already in the Tracker is never written again: saving it would put a later stage (Reached out, Replied) back
// to Saved. Pure, except the two calls, which take the database.
import { decide, type CardsDb } from "../cards/remote";
import type { SavedCard } from "../cards/types";
import type { Result } from "../profile/types";
import { MATCHES_COPY } from "./copy";

export type SaveState = "save" | "saving" | "saved" | "failed";

/** What the person has in the Tracker: its companies, and the roles their cards list, so a row can say Saved before
 *  any lookup. A closed company counts as not saved: saving it again puts it back in the Tracker. */
export function trackedFrom(cards: readonly SavedCard[]): { companies: Set<number>; roles: Set<string> } {
  const open = cards.filter((card) => card.decision !== "closed");
  return {
    companies: new Set(open.map((card) => card.companyId)),
    roles: new Set(open.flatMap((card) => card.roles.map((role) => String(role.id)))),
  };
}

/** The company a role belongs to, or null for a role with none (a Hacker News post not linked to a company). */
export async function companyOfRole(db: CardsDb, roleId: string): Promise<Result<number | null>> {
  if (!/^\d+$/.test(roleId)) return { ok: true, value: null };
  try {
    const { data, error } = await db.from("fh_postings").select("company_id").eq("id", Number(roleId)).limit(1);
    if (error) {
      console.error("Foothold: look up a role's company failed", error.message);
      return { ok: false, message: MATCHES_COPY.saveFailed };
    }
    const id = (Array.isArray(data) ? data[0] : null)?.company_id;
    return { ok: true, value: typeof id === "number" ? id : null };
  } catch (cause) {
    console.error("Foothold: look up a role's company failed", cause);
    return { ok: false, message: MATCHES_COPY.saveFailed };
  }
}

/** Saves the role's company unless it is already tracked. Returns the company id it saved or found, or null when the
 *  role has no company. */
export async function saveRole(db: CardsDb, roleId: string, trackedCompanies: ReadonlySet<number>): Promise<Result<number | null>> {
  const company = await companyOfRole(db, roleId);
  if (!company.ok || company.value === null || trackedCompanies.has(company.value)) return company;
  const saved = await decide(db, company.value, "saved");
  return saved.ok ? { ok: true, value: company.value } : { ok: false, message: MATCHES_COPY.saveFailed };
}

/** The key's words for a state. */
export const saveLabel = (state: SaveState): string =>
  state === "saved" ? MATCHES_COPY.saved : state === "saving" ? MATCHES_COPY.saving : state === "failed" ? MATCHES_COPY.saveAgain : MATCHES_COPY.save;
