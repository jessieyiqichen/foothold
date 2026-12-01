"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { COMPANIES_COPY } from "@/lib/companies/copy";
import { loadCompanies } from "@/lib/companies/remote";
import type { CompanyRow } from "@/lib/companies/types";
import { loadCompany } from "@/lib/company/remote";
import type { ConnectionCompany } from "@/lib/connections/lists";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { connectionFromPage, rankByName, readyToSearch, SEARCH_FETCH, searchFilters } from "@/lib/connections/search";
import { fail } from "@/lib/profile/types";
import { SEARCH_DEBOUNCE_MS } from "@/lib/roles/constants";

export type SearchState =
  | { kind: "idle" }
  | { kind: "searching" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; rows: CompanyRow[] };

export type PickState =
  | { kind: "none" }
  | { kind: "opening"; name: string }
  | { kind: "failed"; message: string }
  | { kind: "ready"; company: ConnectionCompany };

/** The search box's reads, as the signed-in person: the names after a pause in typing (a read nobody waits for any
 *  more is abandoned), then one company when it is picked. Nothing is looked up about people here: the picked
 *  company's card shows what fh_company already holds, and the alumni search waits for its own key. */
export function useCompanySearch(withDb: WithDb, enabled: boolean) {
  const [typed, setTyped] = useState("");
  // Each answer keeps the words it answered: the box shows it only while those are still the words typed
  const [answer, setAnswer] = useState<{ query: string; value: SearchState } | null>(null);
  const [pick, setPick] = useState<PickState>({ kind: "none" });
  const picking = useRef(0);

  useEffect(() => {
    if (!enabled || !readyToSearch(typed)) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      withDb(COMPANIES_COPY.loadFailed, (db) => loadCompanies(db, searchFilters(typed), 0, { retry: false, signal: abort.signal, limit: SEARCH_FETCH }))
        .then((result) => {
          if (abort.signal.aborted) return;
          setAnswer({ query: typed, value: result.ok ? { kind: "ready", rows: rankByName(result.value.rows, typed) } : { kind: "failed", message: result.message } });
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [typed, enabled, withDb]);

  const choose = useCallback(async (row: CompanyRow) => {
    const mine = ++picking.current;
    setPick({ kind: "opening", name: row.name });
    const result = await withDb(CONNECTIONS_COPY.pickFailed, (db) => loadCompany(db, { company: row.companyId }))
      .catch(() => fail(CONNECTIONS_COPY.pickFailed));
    if (mine !== picking.current) return;
    if (!result.ok || !result.value) setPick({ kind: "failed", message: CONNECTIONS_COPY.pickFailed });
    else setPick({ kind: "ready", company: connectionFromPage(result.value) });
  }, [withDb]);

  const search: SearchState = !enabled || !readyToSearch(typed) ? { kind: "idle" }
    : answer?.query === typed ? answer.value : { kind: "searching" };
  return { typed, setTyped, search, pick, choose };
}
