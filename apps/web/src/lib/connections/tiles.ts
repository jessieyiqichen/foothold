// Connections' tiles (user, 2026-12-01, layout A: "至少有很多公司，用户可以选择想要找哪些公司的校友"): every hiring
// company, the person's best fits first (fh_companies_list, sorted by fit), or the companies a name search finds. The
// person presses tiles to pick them, then Find alumni searches each one. Searches are paid for (Brave), so a person
// can pick only as many as they have searches left today (lib/connections/budget.ts). Pure.
import type { CompanyRow } from "../companies/types";
import type { FoundCompany } from "./search";

/** A company as a poster card (user, 2026-12-01, style 1): a coloured initial, its name and one-liner, and one tag:
 *  its Tracker stage when tracked, else how many roles are open (a name search does not know, so no tag). */
export interface Tile {
  companyId: number;
  name: string;
  oneLiner: string | null;
  stage: string | null;
  openRoles: number | null;
}

/** The five tile colours of the palette (docs/design-system.md), as the card's initial square uses them. */
export const MONOGRAM_COLOURS = ["red", "cobalt", "green", "navy", "mustard"] as const;
export type MonogramColour = (typeof MONOGRAM_COLOURS)[number];

/** The initial square: the name's first letter or digit, and a colour that depends only on the name, so a company
 *  keeps its colour wherever it shows. */
export function monogram(name: string): { letter: string; colour: MonogramColour } {
  const letter = name.match(/[\p{L}\p{N}]/u)?.[0]?.toLocaleUpperCase("en-US") ?? "·";
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return { letter, colour: MONOGRAM_COLOURS[hash % MONOGRAM_COLOURS.length] };
}

export const tilesFromRows = (rows: readonly CompanyRow[], stages: ReadonlyMap<number, string>): Tile[] =>
  rows.map((row) => ({ companyId: row.companyId, name: row.name, oneLiner: row.oneLiner, stage: stages.get(row.companyId) ?? null, openRoles: row.openRoles }));

export const tilesFromFound = (found: readonly FoundCompany[], stages: ReadonlyMap<number, string>): Tile[] =>
  found.map((row) => ({ companyId: row.companyId, name: row.name, oneLiner: row.oneLiner, stage: stages.get(row.companyId) ?? null, openRoles: null }));

/** The next page of companies after the ones shown, leaving out any already there (a company that moved between
 *  pages while the person read them). */
export function appendRows(shown: readonly CompanyRow[], next: readonly CompanyRow[]): CompanyRow[] {
  const seen = new Set(shown.map((row) => row.companyId));
  return [...shown, ...next.filter((row) => !seen.has(row.companyId))];
}

/** Pressing a tile: picks it, or unpicks it when it is picked. A pick past the searches left is refused (`full`), so
 *  nobody picks companies they cannot search today. */
export function togglePick(picked: readonly Tile[], tile: Tile, room: number): { picked: Tile[]; full: boolean } {
  if (picked.some((p) => p.companyId === tile.companyId)) return { picked: picked.filter((p) => p.companyId !== tile.companyId), full: false };
  if (picked.length >= room) return { picked: [...picked], full: true };
  return { picked: [...picked, tile], full: false };
}

/** The companies whose alumni are shown, newest search on top: Find alumni adds the picked ones not already there.
 *  The only way a search starts (user, 2026-12-01: one Find alumni key, not one on each result too). */
export function openForSearch(opened: readonly number[], picked: readonly Tile[]): number[] {
  const shown = new Set(opened);
  return [...picked.map((p) => p.companyId).filter((id) => !shown.has(id)), ...opened];
}

/** Closing a result. */
export const closeOne = (opened: readonly number[], companyId: number): number[] => opened.filter((id) => id !== companyId);

/** The picked companies not among the cards shown (picked from a search since cleared, or brought by Find people),
 *  kept on top of the list so a pick never goes out of sight. */
export const pickedElsewhere = (picked: readonly Tile[], shown: readonly Tile[]): Tile[] => {
  const ids = new Set(shown.map((t) => t.companyId));
  return picked.filter((p) => !ids.has(p.companyId));
};

/** A tracked company as a card to pick (Find people from the Tracker). */
export const tileFromTracked = (card: { companyId: number; name: string; oneLiner: string | null; roles: readonly unknown[] }, stage: string | null): Tile =>
  ({ companyId: card.companyId, name: card.name, oneLiner: card.oneLiner, stage, openRoles: card.roles.length });
