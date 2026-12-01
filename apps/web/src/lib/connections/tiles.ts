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

/** A company opened as a card above the tiles: from a Tracker card's Find people (`search` false: its contacts, and
 *  alumni on a key) or from Find alumni (`search` true: the alumni search starts at once). */
export interface Opened {
  companyId: number;
  search: boolean;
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

/** The companies opened after Find alumni: the picked ones first, newest on top, each with its search on. A company
 *  already open (from Find people) moves up and starts its search; one already searching stays where it is. */
export function openForSearch(opened: readonly Opened[], picked: readonly Tile[]): Opened[] {
  const ids = new Set(picked.map((p) => p.companyId));
  const searching = new Set(opened.filter((o) => o.search).map((o) => o.companyId));
  const fresh = picked.filter((p) => !searching.has(p.companyId)).map((p) => ({ companyId: p.companyId, search: true }));
  return [...fresh, ...opened.filter((o) => !ids.has(o.companyId) || searching.has(o.companyId))];
}

/** A company a link opens (Find people): on top, its search off; nothing changes when it is open already. */
export function openOne(opened: readonly Opened[], companyId: number): Opened[] {
  return opened.some((o) => o.companyId === companyId) ? [...opened] : [{ companyId, search: false }, ...opened];
}

/** Look for alumni pressed on an open card: its search is on now, so its tile says so and cannot be picked. */
export const startSearch = (opened: readonly Opened[], companyId: number): Opened[] =>
  opened.map((o) => (o.companyId === companyId ? { ...o, search: true } : o));

/** Closing a card. */
export const closeOne = (opened: readonly Opened[], companyId: number): Opened[] => opened.filter((o) => o.companyId !== companyId);

/** A tile whose company is already searching above: it cannot be picked again (that would spend nothing new). */
export const isSearched = (opened: readonly Opened[], companyId: number): boolean => opened.some((o) => o.companyId === companyId && o.search);
