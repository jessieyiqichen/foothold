import { loadProfile, type Db } from "./store";
import type { Profile } from "./types";

/** The profile the server read for the person who sent the request, handed to the page so the browser need not read it
 *  again before asking for roles (speed work, 2026-11-30). `profile` null: they have not saved one. */
export interface InitialProfile {
  userId: string;
  profile: Profile | null;
}

/** On the server, as the signed-in person (their token, row-level security): the same read, through the same function,
 *  as the browser's. Null when it fails, and the browser then reads the profile itself, as before. */
export async function readInitialProfile(db: Db, userId: string): Promise<InitialProfile | null> {
  const result = await loadProfile(db, userId);
  return result.ok ? { userId, profile: result.value } : null;
}

/** Whether the page starts from the server's profile: only for the person it was read for. While Clerk is still
 *  loading (`signedIn` null) the request's own session is all there is, and that is whose profile it is. */
export function startsFromServer(initial: InitialProfile | null | undefined, signedIn: string | null): boolean {
  return !!initial && (signedIn === null || signedIn === initial.userId);
}

type Loaded = { kind: "loading" } | { kind: "failed"; message: string } | { kind: "ready"; profile: Profile | null };

/** Whether the roles may be asked for: a profile for the person Clerk has signed in (the request carries their
 *  session, so it waits for Clerk) and no first visit sending them to /start. `owner`: whose profile `state` holds. */
export function rolesMayStart(state: Loaded, signedIn: string | null, owner: string | null, firstVisit: boolean): boolean {
  return state.kind === "ready" && state.profile !== null && signedIn !== null && signedIn === owner && !firstVisit;
}
