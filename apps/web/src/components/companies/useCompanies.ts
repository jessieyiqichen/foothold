"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { COMPANIES_PAGE_SIZE } from "@/lib/companies/constants";
import { COMPANIES_COPY } from "@/lib/companies/copy";
import { loadCompanies } from "@/lib/companies/remote";
import { consumeServed } from "@/lib/public/snapshot";
import type { CompaniesPage, CompanyFilters } from "@/lib/companies/types";

export type CompaniesState = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; page: CompaniesPage; asked: number };

/** The companies for the filters, read again when they change (the old rows stay, dimmed, until the new ones come),
 *  and "Show more". Only the newest read's answer is shown. */
/** `initial`: a first page the server already has (a signed-out visitor's cached default view, lib/public/cached.ts, or
 *  a signed-in person's own first page, lib/companies/initial.ts); shown at once. `initialFor`: the filters it answers;
 *  the first read is skipped only when those are the filters on screen then, and null reads anyway (a server answer
 *  reused on Back is shown but read again). */
export function useCompanies(filters: CompanyFilters, withDb: WithDb, enabled: boolean, initial: CompaniesPage | null = null, initialFor: CompanyFilters | null = null) {
  const key = filtersKey(filters);
  const [state, setState] = useState<CompaniesState>(initial ? { kind: "ready", page: initial, asked: COMPANIES_PAGE_SIZE } : { kind: "loading" });
  const [shownFor, setShownFor] = useState<string | null>(initial ? (initialFor ? filtersKey(initialFor) : key) : null);
  const served = useRef(initial !== null && initialFor !== null);
  const servedKey = useRef(initialFor ? filtersKey(initialFor) : null);
  const [more, setMore] = useState<"loading" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    if (consumeServed(served) && servedKey.current === key) return;
    const mine = ++latest.current;
    withDb(COMPANIES_COPY.loadFailed, (db) => loadCompanies(db, filters, 0)).then((r) => {
      if (mine !== latest.current) return;
      setMore(null);
      setShownFor(key);
      setState(r.ok ? { kind: "ready", page: r.value, asked: COMPANIES_PAGE_SIZE } : { kind: "failed", message: r.message });
    });
    // `filters` is read through `key`, which changes whenever they do
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, withDb, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const showMore = useCallback(async () => {
    // Not before Clerk is ready: the rows can be on screen from the server by then, but a request without the session
    // would come back in the signed-out order (review, 2026-11-30)
    if (!enabled || state.kind !== "ready" || more === "loading") return;
    const { asked } = state;
    const mine = latest.current;
    setMore("loading");
    const r = await withDb(COMPANIES_COPY.moreFailed, (db) => loadCompanies(db, filters, asked));
    if (mine !== latest.current) return;
    setMore(r.ok ? null : "failed");
    if (!r.ok) return;
    setState((now) => {
      if (now.kind !== "ready") return now;
      const seen = new Set(now.page.rows.map((row) => row.companyId));
      return { kind: "ready", page: { rows: [...now.page.rows, ...r.value.rows.filter((row) => !seen.has(row.companyId))], total: r.value.total }, asked: asked + COMPANIES_PAGE_SIZE };
    });
  }, [enabled, state, more, withDb, filters]);

  return { state, more, refreshing: state.kind === "ready" && shownFor !== key, retry, showMore, canShowMore: enabled };
}

/** The filters as one string, field by field, so the same filters always give the same key. */
export const filtersKey = (f: CompanyFilters): string => JSON.stringify([f.query, f.stage, f.backer, f.hiring, f.sort]);
