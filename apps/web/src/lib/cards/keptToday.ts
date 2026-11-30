// Today keeps a company the person saved in its place, with a Saved tag, instead of taking it off the list (user,
// 2026-11-30, option A: "Save" looked like it did nothing when the card vanished). The database's list of today's
// companies leaves out decided ones, so each new read is merged with the cards saved during this visit. Pure.

export interface Kept<C> {
  card: C;
  /** Where the card was in the list when it was saved. */
  index: number;
}

/** The newly read cards with the saved ones put back at their places, in order, never twice. */
export function keepSaved<C extends { companyId: number }>(read: readonly C[], kept: readonly Kept<C>[]): C[] {
  const keptIds = new Set(kept.map((k) => k.card.companyId));
  const out = read.filter((c) => !keptIds.has(c.companyId));
  for (const k of [...kept].sort((a, b) => a.index - b.index)) out.splice(Math.min(k.index, out.length), 0, k.card);
  return out;
}
