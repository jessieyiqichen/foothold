"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CARDS_COPY } from "@/lib/cards/copy";
import { loadSaved, loadToday } from "@/lib/cards/remote";
import { TODAY_STEP } from "@/lib/company/today";
import { peopleState, type PeopleState } from "@/lib/people/companies";

/** The People page's companies: the same two reads as the Tracker (fh_saved) and Today (fh_today, the first five),
 *  run together as the signed-in person, read again on Try again. */
export function usePeople(withDb: WithDb, enabled: boolean) {
  const [state, setState] = useState<PeopleState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    Promise.all([
      withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)),
      withDb(CARDS_COPY.loadFailed, (db) => loadToday(db, TODAY_STEP)),
    ]).then(([saved, today]) => {
      if (live) setState(peopleState(saved, today));
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  return { state, retry };
}
