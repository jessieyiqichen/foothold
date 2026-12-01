"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { loadSaved } from "@/lib/cards/remote";
import { CARDS_COPY } from "@/lib/cards/copy";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { saveRole, trackedFrom, type SaveState } from "@/lib/matches/save";

export interface SaveControl {
  stateOf: (roleId: string) => SaveState;
  save: (roleId: string) => void;
}

/** The Save keys on the Jobs cards (signed in): the Tracker is read once, so a role whose company is already there says
 *  Saved; pressing Save looks up the role's company and saves it unless it is tracked already (lib/matches/save.ts). */
export function useSaveRoles(withDb: WithDb, enabled: boolean): SaveControl {
  const companies = useRef<Set<number>>(new Set());
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [savedRoles, setSavedRoles] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)).then((result) => {
      if (!live || !result.ok) return;
      const tracked = trackedFrom(result.value);
      companies.current = tracked.companies;
      setSavedRoles(tracked.roles);
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled]);

  const stateOf = useCallback((roleId: string): SaveState => states[roleId] ?? (savedRoles.has(roleId) ? "saved" : "save"), [states, savedRoles]);

  const save = useCallback((roleId: string) => {
    setStates((now) => ({ ...now, [roleId]: "saving" }));
    withDb(MATCHES_COPY.saveFailed, (db) => saveRole(db, roleId, companies.current)).then((result) => {
      if (result.ok && result.value !== null) companies.current = new Set([...companies.current, result.value]);
      setStates((now) => ({ ...now, [roleId]: result.ok && result.value !== null ? "saved" : "failed" }));
    });
  }, [withDb]);

  return { stateOf, save };
}
