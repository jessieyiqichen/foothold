"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { afterTyping, readyToSearch, searchCompanies, searchWords, shownSearch, type SearchAnswer, type SearchState } from "@/lib/connections/search";
import { SEARCH_DEBOUNCE_MS } from "@/lib/roles/constants";

export type { SearchState };

/** The search box's reads, as the signed-in person: names after a pause in typing (a read nobody waits for any more is
 *  abandoned). While there is enough typed, the tiles show what it found instead of the companies hiring. */
export function useCompanySearch(withDb: WithDb, enabled: boolean) {
  const [typed, setTyped] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Each answer keeps the words (and the try) it answered: shown only while those are still what is typed
  const [answer, setAnswer] = useState<SearchAnswer | null>(null);
  const words = searchWords(typed);

  useEffect(() => {
    if (!enabled || !readyToSearch(words)) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      withDb(CONNECTIONS_COPY.searchFailed, (db) => searchCompanies(db, words, CONNECTIONS_COPY.searchFailed, abort.signal)).then((result) => {
        if (abort.signal.aborted) return;
        setAnswer({ words, attempt, value: result.ok ? { kind: "ready", rows: result.value } : { kind: "failed", message: result.message } });
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [words, attempt, enabled, withDb]);

  const type = useCallback((next: string) => {
    setTyped(next);
    setAnswer((now) => afterTyping(now, next));
  }, []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { typed, type, search: shownSearch(enabled, typed, attempt, answer), retry };
}
