// Connections' lists (user, 2026-12-01): the companies a person cares about, their Tracker first, then today's
// five, each with what Foothold already holds about who to write to there. Read from the same fh_saved and fh_today
// answers the Tracker and Today pages use: no new query and nothing stored. Pure.
import type { CompanyCard, SavedCard } from "../cards/types";
import { companyHref } from "../company/constants";
import type { Family } from "../profile/roles";
import type { Result } from "../profile/types";
import { stageLabel } from "../tracker/stages";

export interface ConnectionCompany {
  card: CompanyCard;
  /** The tracker stage in words ("Reached out"); null for a company from today's five. */
  stage: string | null;
  /** The family of the role the page opens on, for the alumni search's team fallback, as on the company page. */
  family: Family | null;
  /** The company page on its newest role, where Write my first message is. */
  href: string;
}

export interface ConnectionLists {
  tracker: ConnectionCompany[];
  today: ConnectionCompany[];
}

export type ConnectionsState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; lists: ConnectionLists; todayFailed: string | null };

function entry(card: CompanyCard, stage: string | null): ConnectionCompany {
  const best = card.roles[0] ?? null;
  return { card, stage, family: best?.family ?? null, href: companyHref(card.companyId, best?.id) };
}

/** Tracked companies in the Tracker's order (newest decision first), leaving out closed ones: nobody to write to
 *  there now. Then today's five, leaving out any company already tracked. */
export function connectionLists(saved: readonly SavedCard[], today: readonly CompanyCard[]): ConnectionLists {
  const tracked = saved.filter((card) => card.decision !== "closed");
  const seen = new Set(saved.map((card) => card.companyId));
  return {
    tracker: tracked.map((card) => entry(card, stageLabel(card))),
    today: today.filter((card) => !seen.has(card.companyId)).map((card) => entry(card, null)),
  };
}

/** The page's state from the two reads. The Tracker comes first, so it failing fails the page; today's five failing
 *  only says so in its own place. */
export function connectionsState(saved: Result<SavedCard[]>, today: Result<CompanyCard[]>): ConnectionsState {
  if (!saved.ok) return { kind: "failed", message: saved.message };
  return {
    kind: "ready",
    lists: connectionLists(saved.value, today.ok ? today.value : []),
    todayFailed: today.ok ? null : today.message,
  };
}

/** Nothing to show at all: no tracked company that is still open and nothing in today's five. */
export const isEmpty = (lists: ConnectionLists): boolean => lists.tracker.length === 0 && lists.today.length === 0;
