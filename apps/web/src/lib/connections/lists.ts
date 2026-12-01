// Connections' companies (user, 2026-12-01): many companies as tiles, the person picks the ones where they want to
// find alumni, and each company opened shows who they could write to there. This file holds the company opened as a
// card, the Tracker stages the tiles show, and the company a link asks for. Pure.
import { TRACKER_STAGES, type Stage } from "../cards/constants";
import type { CompanyCard, SavedCard } from "../cards/types";
import { companyHref } from "../company/constants";
import type { CompanyPage } from "../company/types";
import type { Family } from "../profile/roles";
import { stageLabel } from "../tracker/stages";

export interface ConnectionCompany {
  card: CompanyCard;
  /** The tracker stage in words ("Reached out"); null for a company not tracked. */
  stage: string | null;
  /** The family of the role the page opens on, for the alumni search's team fallback, as on the company page. */
  family: Family | null;
  /** The company page on its best role, where Write my first message is. */
  href: string;
}

const isStage = (value: unknown): value is Stage => (TRACKER_STAGES as readonly unknown[]).includes(value);

/** An opened company as a Connections card: its tracker stage when it has one, the role the page chooses for the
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

/** Each tracked company's stage in words, for the tiles ("Saved", "Closed: no reply"). */
export function trackedStages(saved: readonly SavedCard[]): ReadonlyMap<number, string> {
  return new Map(saved.map((card) => [card.companyId, stageLabel(card)]));
}

/** The company the address asks for (`/connections?company=812`, from a Tracker card), or null for anything else. */
export function companyFromQuery(value: string | string[] | null | undefined): number | null {
  const one = Array.isArray(value) ? value[0] : value;
  if (typeof one !== "string" || !/^\d{1,12}$/.test(one)) return null;
  const id = Number(one);
  return id > 0 ? id : null;
}
