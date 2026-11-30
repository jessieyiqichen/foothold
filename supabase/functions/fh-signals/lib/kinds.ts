// The model task's kinds option (lead, 2026-11-29, the user's words: "only run the visa part"): send the model only
// the pending sentences of the kinds asked for, and leave every other kind's sentences, values and quotes as they are.
// No Deno or Node imports.

import type { Pending, Signals } from "./extract.ts";
import { applyDecisions, type Decision } from "./model.ts";
import { REQ_KINDS } from "./requirements.ts";

/** Every kind a pending sentence can have, as the rules write them. */
export const PENDING_KINDS = ["years", ...REQ_KINDS] as const;
export type PendingKind = (typeof PENDING_KINDS)[number];

/** The kinds option: null when not given (every pending sentence, as before); the known kinds asked for, once each;
 *  "invalid" for anything else, so the call is refused rather than run on a guess (the same rule as families). */
export function pickKinds(value: unknown): PendingKind[] | null | "invalid" {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length === 0 || value.length > PENDING_KINDS.length * 2) return "invalid";
  if (!value.every((v) => typeof v === "string" && (PENDING_KINDS as readonly string[]).includes(v))) return "invalid";
  return [...new Set(value as PendingKind[])];
}

const chosen = (p: Pending, kinds: readonly string[]) => kinds.includes(p.kind);

/** True when at least one pending sentence is of a kind asked for: only such rows are worth a model call. */
export function hasKinds(pending: readonly Pending[], kinds: readonly string[]): boolean {
  return pending.some((p) => chosen(p, kinds));
}

/** The sentences to send and the ones to keep untouched; without kinds everything is sent. */
export function splitPending(pending: readonly Pending[], kinds: readonly string[] | null): { send: Pending[]; keep: Pending[] } {
  if (kinds === null) return { send: [...pending], keep: [] };
  return { send: pending.filter((p) => chosen(p, kinds)), keep: pending.filter((p) => !chosen(p, kinds)) };
}

/** applyDecisions on the chosen kinds only. The model's step sees a row whose pending holds just the sent sentences,
 *  so it cannot touch another kind (years keep their value, an unsent requirement keeps its value and quote), and a
 *  decision about an unsent sentence is ignored. The kept sentences go back into pending, still waiting. visa is
 *  derived again from the requirements by applyDecisions, so it agrees with them as the table's check requires. */
export function applyDecisionsFor(
  row: Signals, decisions: readonly Decision[], kinds: readonly string[] | null,
): { signals: Signals; settled: boolean } {
  const { send, keep } = splitPending(row.pending, kinds);
  const own = decisions.filter((d) => send.some((p) => p.kind === d.pending.kind && p.sentence === d.pending.sentence));
  const { signals, settled } = applyDecisions({ ...row, pending: send }, own);
  return { signals: { ...signals, pending: keep }, settled };
}

/** Which of a failed request's rows spend a model try. A try counts against the whole row, and the third clears all of
 *  its pending (fh_signals_model_failed), so in a kinds run only rows with nothing else waiting may spend one: then a
 *  reply that always fails still leaves the queue after three tries, and no other kind's sentences are ever cleared by
 *  it. Rows that also hold other kinds spend none (such a batch is sent again on the next kinds call). */
export function countableOnFailure(
  rows: ReadonlyArray<{ id: number; pending: readonly Pending[] }>, ids: readonly number[], kinds: readonly string[] | null,
): number[] {
  if (kinds === null) return [...ids];
  return ids.filter((id) => {
    const row = rows.find((r) => r.id === id);
    return row !== undefined && splitPending(row.pending, kinds).keep.length === 0;
  });
}
