"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { loadCompanies } from "@/lib/companies/remote";
import type { CompanyFilters, CompanyRow } from "@/lib/companies/types";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { appendRows } from "@/lib/connections/tiles";

/** Every hiring company, the person's best fits first: the list Companies used (fh_companies_list sorted by fit;
 *  measured 2026-12-01 as authenticated with 40 rows a page: about 0.7 s, 1,350 companies hiring; the page asks
 *  for COMPANIES_PAGE_SIZE). */
const FILTERS: CompanyFilters = { query: "", stage: "", backer: "", hiring: true, sort: "fit" };

export type PagesState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; rows: CompanyRow[]; total: number; more: "idle" | "loading" | "failed" };

/** The companies hiring, a page at a time: the first when the page opens, the next on Show more. */
export function useCompanyPages(withDb: WithDb, enabled: boolean) {
  const [state, setState] = useState<PagesState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CONNECTIONS_COPY.loadFailed, (db) => loadCompanies(db, FILTERS, 0)).then((result) => {
      if (!live) return;
      setState(result.ok ? { kind: "ready", rows: result.value.rows, total: result.value.total, more: "idle" } : { kind: "failed", message: CONNECTIONS_COPY.loadFailed });
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const showMore = useCallback(async () => {
    if (state.kind !== "ready" || state.more === "loading") return;
    const offset = state.rows.length;
    setState({ ...state, more: "loading" });
    const result = await withDb(CONNECTIONS_COPY.loadFailed, (db) => loadCompanies(db, FILTERS, offset));
    setState((now) => {
      if (now.kind !== "ready") return now;
      return result.ok ? { kind: "ready", rows: appendRows(now.rows, result.value.rows), total: result.value.total, more: "idle" } : { ...now, more: "failed" };
    });
  }, [state, withDb]);

  return { state, retry, showMore };
}
