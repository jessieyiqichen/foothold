"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { addPage } from "@/lib/matches/remote";
import type { MatchesPage } from "@/lib/matches/types";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { ROLES_PAGE_SIZE } from "@/lib/roles/constants";
import type { Facets } from "@/lib/roles/facets";
import type { RoleFilters } from "@/lib/roles/filters";
import { loadFacets, loadRoles } from "@/lib/roles/remote";
import { loadPublicRoles } from "@/lib/public/remote";
import { consumeServed } from "@/lib/public/snapshot";

export type RolesState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; page: MatchesPage; asked: number; version: string };

/** The roles for the filters, and the counts beside each option. `version` names what they are for (the filters'
 *  query and the profile's `updated_at`): when it changes, the first page is read again while the old rows stay on
 *  screen, dimmed, so a filter change never empties or moves the page. */
/** `mode` "public": a signed-out visitor's list (fh_public_roles, newest first, no counts beside the options, which need
 *  a profile). */
/** `levels`: the profile's, which decide whether roles needing years are hidden by default (the server reads a missing
 *  p_hide_years as off). A signed-out visitor has none. */
/** `initial`: the first page the server already has (a signed-out visitor's unfiltered Jobs, lib/public/cached.ts); it is
 *  shown at once and not read again until the filters change. */
export function useRoles(filters: RoleFilters, version: string, withDb: WithDb, mode: "mine" | "public" = "mine", levels: readonly string[] = [], initial: MatchesPage | null = null) {
  const load = useCallback(
    (db: Parameters<typeof loadRoles>[0], f: RoleFilters, offset: number) => (mode === "public" ? loadPublicRoles(db, f, offset) : loadRoles(db, f, offset, levels)),
    [mode, levels],
  );
  const [state, setState] = useState<RolesState>(initial ? { kind: "ready", page: initial, asked: ROLES_PAGE_SIZE, version } : { kind: "loading" });
  const served = useRef(initial !== null);
  const [facets, setFacets] = useState<Facets | null>(null);
  const [more, setMore] = useState<"loading" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    if (consumeServed(served)) return;
    withDb(MATCHES_COPY.loadFailed, (db) => load(db, filters, 0)).then((result) => {
      if (!live) return;
      setMore(null);
      setState(result.ok ? { kind: "ready", page: result.value, asked: ROLES_PAGE_SIZE, version } : { kind: "failed", message: result.message });
    });
    // The counts are a help, not the list: without them the options simply show no number
    if (mode === "mine") {
      withDb(MATCHES_COPY.loadFailed, (db) => loadFacets(db, filters, levels)).then((result) => {
        if (live) setFacets(result.ok ? result.value : null);
      });
    }
    return () => {
      live = false;
    };
    // `filters` is read through `version`, which changes whenever they do
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, attempt, withDb]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const showMore = useCallback(async () => {
    if (state.kind !== "ready" || more === "loading") return;
    const { asked, version: shownFor } = state;
    setMore("loading");
    const result = await withDb(MATCHES_COPY.moreFailed, (db) => load(db, filters, asked));
    setMore(result.ok ? null : "failed");
    if (!result.ok) return;
    setState((now) => (now.kind === "ready" && now.version === shownFor && now.asked === asked
      ? { ...now, page: addPage(now.page, result.value), asked: asked + ROLES_PAGE_SIZE }
      : now));
  }, [state, more, withDb, filters, load]);

  const refreshing = state.kind === "ready" && state.version !== version;
  return { state, facets, more, refreshing, retry, showMore };
}
