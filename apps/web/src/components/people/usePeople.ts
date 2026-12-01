"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CARDS_COPY } from "@/lib/cards/copy";
import { loadSaved, loadToday } from "@/lib/cards/remote";
import type { SavedCard } from "@/lib/cards/types";
import { TODAY_STEP } from "@/lib/company/today";
import { peopleState, type PeopleState } from "@/lib/people/companies";
import { ok } from "@/lib/profile/types";

/** The People page's companies: the same two reads as the Tracker (fh_saved) and Today (fh_today, the first five),
 *  run together as the signed-in person. `retry` reads both again; `retryToday` reads only today's five, so the
 *  Tracker's cards (and any alumni they show) stay as they are (review, 2026-12-01). */
export function usePeople(withDb: WithDb, enabled: boolean) {
  const [state, setState] = useState<PeopleState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const saved = useRef<SavedCard[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    Promise.all([
      withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)),
      withDb(CARDS_COPY.loadFailed, (db) => loadToday(db, TODAY_STEP)),
    ]).then(([tracked, today]) => {
      if (!live) return;
      if (tracked.ok) saved.current = tracked.value;
      setState(peopleState(tracked, today));
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const retryToday = useCallback(async () => {
    const today = await withDb(CARDS_COPY.loadFailed, (db) => loadToday(db, TODAY_STEP));
    setState(peopleState(ok(saved.current), today));
  }, [withDb]);
  return { state, retry, retryToday };
}
