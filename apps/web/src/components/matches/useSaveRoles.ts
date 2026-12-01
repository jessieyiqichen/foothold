"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { loadSaved } from "@/lib/cards/remote";
import { CARDS_COPY } from "@/lib/cards/copy";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { saveRole, trackedFrom, type SaveState } from "@/lib/matches/save";

export interface SaveControl {
  stateOf: (roleId: string) => SaveState;
  save: (roleId: string) => void;
}

/** The Save keys on the Jobs cards (signed in): the Tracker is read once, so a role whose card is already there says
 *  Saved; pressing Save looks up the role's company and saves it, which never changes a company already tracked (the
 *  database ignores the insert; lib/matches/save.ts), so nothing here has to be loaded first. */
export function useSaveRoles(withDb: WithDb, enabled: boolean): SaveControl {
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [savedRoles, setSavedRoles] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CARDS_COPY.savedFailed, (db) => loadSaved(db)).then((result) => {
      // Only the starting labels depend on this; a failed read leaves every key at Save, which is still safe
      if (live && result.ok) setSavedRoles(trackedFrom(result.value).roles);
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled]);

  const stateOf = useCallback((roleId: string): SaveState => states[roleId] ?? (savedRoles.has(roleId) ? "saved" : "save"), [states, savedRoles]);

  const save = useCallback((roleId: string) => {
    setStates((now) => (now[roleId] === "saving" || now[roleId] === "saved" ? now : { ...now, [roleId]: "saving" }));
    withDb(MATCHES_COPY.saveFailed, (db) => saveRole(db, roleId)).then((result) => {
      setStates((now) => ({ ...now, [roleId]: !result.ok ? "failed" : result.value === null ? "none" : "saved" }));
    });
  }, [withDb]);

  return { stateOf, save };
}
