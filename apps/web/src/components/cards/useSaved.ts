"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CARDS_COPY } from "@/lib/cards/copy";
import type { ClosedReason, Stage } from "@/lib/cards/constants";
import { loadSaved, undecide } from "@/lib/cards/remote";
import { remindLater, restoreDecision, setStage, TRACKER_COPY } from "@/lib/tracker/remote";
import { applyReminder, applyStage, remindAt } from "@/lib/tracker/stages";
import type { SavedCard } from "@/lib/cards/types";

export type SavedState = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; cards: SavedCard[] };
type Removed = { card: SavedCard; index: number };

/** The saved list as loaded, read again on Try again. */
function useSavedList(withDb: WithDb, enabled: boolean) {
  const [state, setState] = useState<SavedState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)).then((result) => {
      if (live) setState(result.ok ? { kind: "ready", cards: result.value } : { kind: "failed", message: result.message });
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return { state, setState, retry };
}

/** The person's tracked companies. Each change is saved first and shown after; a row keeps its place when its stage
 *  changes, so nothing jumps; Remove offers Undo, which puts the decision back as it was. */
export function useSaved(withDb: WithDb, enabled: boolean) {
  const { state, setState, retry } = useSavedList(withDb, enabled);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<{ companyId: number | null; message: string } | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);

  /** A stage set by hand on the row (or from Needs you). The row keeps its place, so nothing jumps. */
  const changeStage = useCallback(async (card: SavedCard, stage: Stage, reason: ClosedReason | null = null) => {
    setBusy(card.companyId);
    setError(null);
    const result = await withDb(TRACKER_COPY.changeFailed, (db) => setStage(db, card.companyId, stage, reason));
    setBusy(null);
    if (!result.ok) return setError({ companyId: card.companyId, message: result.message });
    const next = applyStage(card, stage, reason, new Date());
    setState((now) => (now.kind === "ready" ? { kind: "ready", cards: now.cards.map((c) => (c.companyId === card.companyId ? next : c)) } : now));
  }, [withDb, setState]);

  /** "Remind me in 7 days" (and after a follow-up goes out): the role leaves Needs you until then. */
  const remind = useCallback(async (card: SavedCard) => {
    setBusy(card.companyId);
    setError(null);
    const at = remindAt(new Date());
    const result = await withDb(TRACKER_COPY.changeFailed, (db) => remindLater(db, card.companyId, at));
    setBusy(null);
    if (!result.ok) return setError({ companyId: card.companyId, message: result.message });
    setState((now) => (now.kind === "ready" ? { kind: "ready", cards: now.cards.map((c) => (c.companyId === card.companyId ? applyReminder(c, at) : c)) } : now));
  }, [withDb, setState]);

  const remove = useCallback(async (card: SavedCard) => {
    if (state.kind !== "ready") return;
    setBusy(card.companyId);
    setError(null);
    const result = await withDb(CARDS_COPY.changeFailed, (db) => undecide(db, card.companyId));
    setBusy(null);
    if (!result.ok) return setError({ companyId: card.companyId, message: result.message });
    setRemoved({ card, index: state.cards.findIndex((c) => c.companyId === card.companyId) });
    setState({ kind: "ready", cards: state.cards.filter((c) => c.companyId !== card.companyId) });
  }, [state, withDb, setState]);

  /** Puts the removed company back, with its stage, reason and dates (so the 7-day clock does not restart), in its old
   *  place. */
  const undoRemove = useCallback(async () => {
    if (!removed) return;
    const { card, index } = removed;
    setRemoved(null);
    const result = await withDb(CARDS_COPY.undoFailed, (db) => restoreDecision(db, card));
    if (!result.ok) return setError({ companyId: null, message: result.message });
    setState((now) => (now.kind === "ready" ? { kind: "ready", cards: [...now.cards.slice(0, index), card, ...now.cards.slice(index)] } : now));
  }, [removed, withDb, setState]);

  const dismissUndo = useCallback(() => setRemoved(null), []);
  return { state, busy, error, removed, retry, changeStage, remind, remove, undoRemove, dismissUndo };
}
