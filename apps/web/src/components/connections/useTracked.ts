"use client";

import { useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CARDS_COPY } from "@/lib/cards/copy";
import { loadSaved } from "@/lib/cards/remote";
import type { SavedCard } from "@/lib/cards/types";
import { trackedStages } from "@/lib/connections/lists";

export interface Tracked {
  stages: ReadonlyMap<number, string>;
  /** The tracked companies, once read (null before, or when the read failed): Find people picks one of them. */
  saved: readonly SavedCard[] | null;
  /** The read is over, whatever its answer. */
  done: boolean;
}

/** The person's Tracker (fh_saved, as the Tracker page reads it), so a card says "Saved" or "Reached out" instead of
 *  its open roles, and Find people can pick a tracked company. A failed read leaves the cards as they are. */
export function useTracked(withDb: WithDb, enabled: boolean): Tracked {
  const [tracked, setTracked] = useState<Tracked>({ stages: new Map(), saved: null, done: false });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)).then((saved) => {
      if (live) setTracked(saved.ok ? { stages: trackedStages(saved.value), saved: saved.value, done: true } : { stages: new Map(), saved: null, done: true });
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled]);
  return tracked;
}
