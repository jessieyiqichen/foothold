"use client";

import { useCallback, useEffect, useState } from "react";
import { useSessionDb, type WithDb } from "@/components/auth/useSessionDb";
import { PROFILE_COPY } from "@/lib/profile/copy";
import type { Family, Level } from "@/lib/profile/roles";
import { deleteProfile, loadProfile, saveFamilies, saveGraduation, saveLevels, saveSchools, savePitch, saveProfile, saveTagEdits, type Db } from "@/lib/profile/store";
import { startsFromServer, type InitialProfile } from "@/lib/profile/initial";
import { editsOf, type TagEdits } from "@/lib/profile/tagEdits";
import { fail, type Profile, type Result } from "@/lib/profile/types";

export type ProfileState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; profile: Profile | null };

/** One change to the saved row: given the database, the person and the row this page loaded. */
type Change = (db: Db, userId: string, loaded: Profile) => Promise<Result<Profile>>;

/** The profile as the database holds it, read once the person is known and again whenever asked. With `initial`, the
 *  server's read for this person, it starts ready, and the browser's read replaces it; `owner` says whose it is. */
function useLoadedProfile(isLoaded: boolean, userId: string | null, withDb: WithDb, initial?: InitialProfile | null) {
  const fromServer = startsFromServer(initial, userId);
  const [state, setState] = useState<ProfileState>(() => (fromServer && initial ? { kind: "ready", profile: initial.profile } : { kind: "loading" }));
  const [owner, setOwner] = useState<string | null>(fromServer && initial ? initial.userId : null);
  // Bumped to read the row once more
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!isLoaded || !userId) return;
    // Read in the browser even when the server already read it: the server's copy can be old (Next reuses a page's
    // server answer on Back), and a newer row then replaces it (review, 2026-11-30). Nothing waits for this read.
    let live = true;
    withDb(PROFILE_COPY.loadFailed, (db) => loadProfile(db, userId)).then((result) => {
      if (!live) return;
      setOwner(userId);
      // A failed first read keeps the server's copy on screen rather than replacing a good profile with an error
      setState((shown) => (result.ok ? { kind: "ready", profile: result.value }
        : attempt === 0 && shown.kind === "ready" ? shown : { kind: "failed", message: result.message }));
    });
    return () => {
      live = false;
    };
  }, [isLoaded, userId, attempt, withDb]);

  /** Reads again without clearing the screen. */
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  /** "Try again" after a failed load. */
  const retry = useCallback(() => {
    setState({ kind: "loading" });
    reload();
  }, [reload]);
  return { state, setState, reload, retry, owner };
}

/** The signed-in person's profile. Each change is saved first and shown after; a failure comes back as a line to
 *  show, never as a silent no. */
export function useProfile(initial?: InitialProfile | null) {
  const { isLoaded, userId, withDb } = useSessionDb();
  const { state, setState, reload, retry, owner } = useLoadedProfile(isLoaded, userId, withDb, initial);

  const saved = state.kind === "ready" ? state.profile : null;
  /** A first resume, or a replacement: the new text is tagged afresh and the person's tag edits are kept, or replaced
   *  by `edits` when the first visit gives its own. */
  const save = useCallback(async (draft: { text: string; name: string | null }, edits?: TagEdits): Promise<Result<Profile>> => {
    if (!userId) return fail(PROFILE_COPY.signedOut);
    const result = await withDb(PROFILE_COPY.saveFailed, (db) => saveProfile(db, userId, draft, edits ?? editsOf(saved)));
    if (result.ok) setState({ kind: "ready", profile: result.value });
    return result;
  }, [userId, withDb, saved, setState]);

  /** A change to the row this page loaded: only its own columns are written, never the resume. */
  const change = useCallback(async (failed: string, run: Change): Promise<Result<Profile>> => {
    if (!userId || !saved) return fail(failed);
    const result = await withDb(failed, (db) => run(db, userId, saved));
    if (result.ok) setState({ kind: "ready", profile: result.value });
    // The row was deleted or replaced in another tab: read it again, so the page shows what the database holds
    else if (result.message === PROFILE_COPY.changedElsewhere) reload();
    return result;
  }, [userId, withDb, saved, setState, reload]);

  const saveEdits = useCallback((edits: TagEdits) => change(PROFILE_COPY.editFailed, (db, id, row) => saveTagEdits(db, id, row, edits)), [change]);
  const pickFamilies = useCallback((families: Family[]) => change(PROFILE_COPY.familiesFailed, (db, id, row) => saveFamilies(db, id, row, families)), [change]);
  const filterLevels = useCallback((levels: Level[]) => change(PROFILE_COPY.levelsFailed, (db, id, row) => saveLevels(db, id, row, levels)), [change]);
  const keepPitch = useCallback((pitch: string) => change(PROFILE_COPY.pitchFailed, (db, id, row) => savePitch(db, id, row, pitch)), [change]);
  const keepSchools = useCallback((schools: string[] | null) => change(PROFILE_COPY.schoolsFailed, (db, id, row) => saveSchools(db, id, row, schools)), [change]);
  const keepGraduation = useCallback((month: string | null) => change(PROFILE_COPY.graduationFailed, (db, id, row) => saveGraduation(db, id, row, month)), [change]);

  const remove = useCallback(async (): Promise<Result<null>> => {
    if (!userId) return fail(PROFILE_COPY.signedOut);
    const result = await withDb(PROFILE_COPY.deleteFailed, (db) => deleteProfile(db, userId));
    if (result.ok) setState({ kind: "ready", profile: null });
    return result;
  }, [userId, withDb, setState]);

  // The proxy sends a signed-out visitor to sign in before this page; this covers a session that ended while it was open
  // A profile read for someone other than whoever Clerk now names is never shown or acted on while theirs is read
  const shown: ProfileState = isLoaded && !userId ? { kind: "failed", message: PROFILE_COPY.signedOut }
    : userId && owner && owner !== userId ? { kind: "loading" } : state;
  return { state: shown, userId, owner, retry, save, saveEdits, pickFamilies, filterLevels, keepPitch, keepGraduation, keepSchools, remove, withDb };
}
