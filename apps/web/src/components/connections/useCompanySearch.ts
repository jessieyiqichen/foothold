"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { loadCompany } from "@/lib/company/remote";
import type { ConnectionCompany } from "@/lib/connections/lists";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { connectionFromPage, readyToSearch, searchCompanies, searchWords, type FoundCompany } from "@/lib/connections/search";
import { fail } from "@/lib/profile/types";
import { SEARCH_DEBOUNCE_MS } from "@/lib/roles/constants";

export type SearchState =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; rows: FoundCompany[] };

export type PickState =
  | { kind: "none" }
  | { kind: "opening"; name: string }
  | { kind: "failed"; message: string; row: FoundCompany }
  | { kind: "ready"; company: ConnectionCompany };

/** The search box's reads, as the signed-in person: names after a pause in typing (a read nobody waits for any more is
 *  abandoned), then one company when it is picked. Nothing is looked up about people here: the picked company's card
 *  shows what fh_company already holds, and the alumni search waits for its own key. */
export function useCompanySearch(withDb: WithDb, enabled: boolean) {
  const [typed, setTyped] = useState("");
  const [attempt, setAttempt] = useState(0);
  // Each answer keeps the words (and the try) it answered: shown only while those are still what is typed
  const [answer, setAnswer] = useState<{ key: string; value: SearchState } | null>(null);
  const [pick, setPick] = useState<PickState>({ kind: "none" });
  const picking = useRef(0);
  const words = searchWords(typed);
  const key = `${words}#${attempt}`;

  useEffect(() => {
    if (!enabled || !readyToSearch(words)) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      withDb(CONNECTIONS_COPY.searchFailed, (db) => searchCompanies(db, words, CONNECTIONS_COPY.searchFailed, abort.signal)).then((result) => {
        if (abort.signal.aborted) return;
        setAnswer({ key, value: result.ok ? { kind: "ready", rows: result.value } : { kind: "failed", message: result.message } });
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [words, key, enabled, withDb]);

  /** A failure is dropped as soon as anything is typed, so it never shows again for words being searched afresh. */
  const type = useCallback((next: string) => {
    setTyped(next);
    setAnswer((now) => (now?.value.kind === "failed" ? null : now));
  }, []);
  const retrySearch = useCallback(() => setAttempt((n) => n + 1), []);

  const choose = useCallback(async (row: FoundCompany) => {
    const mine = ++picking.current;
    setPick({ kind: "opening", name: row.name });
    const result = await withDb(CONNECTIONS_COPY.pickFailed, (db) => loadCompany(db, { company: row.companyId }))
      .catch(() => fail(CONNECTIONS_COPY.pickFailed));
    if (mine !== picking.current) return;
    if (!result.ok || !result.value) setPick({ kind: "failed", message: CONNECTIONS_COPY.pickFailed, row });
    else setPick({ kind: "ready", company: connectionFromPage(result.value) });
  }, [withDb]);

  const search: SearchState = !enabled || !readyToSearch(words) ? { kind: "idle" }
    : answer?.key === key ? answer.value : { kind: "searching" };
  return { typed, type, search, retrySearch, pick, choose };
}
