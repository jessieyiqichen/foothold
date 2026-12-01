"use client";

import { useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CARDS_COPY } from "@/lib/cards/copy";
import { loadSaved } from "@/lib/cards/remote";
import { trackedStages } from "@/lib/connections/lists";

const NONE: ReadonlyMap<number, string> = new Map();

/** The person's Tracker stages (fh_saved, as the Tracker page reads it), so a tile says "Saved" or "Reached out"
 *  instead of its open roles. Only labels depend on it: a failed read leaves the tiles as they are. */
export function useTracked(withDb: WithDb, enabled: boolean): ReadonlyMap<number, string> {
  const [stages, setStages] = useState<ReadonlyMap<number, string>>(NONE);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)).then((saved) => {
      if (live && saved.ok) setStages(trackedStages(saved.value));
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled]);
  return stages;
}
