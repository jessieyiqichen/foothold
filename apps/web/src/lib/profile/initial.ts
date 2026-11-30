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

/** The layout's read: never throws and never waits past `limitMs`, so a missing setting, a Clerk error or a slow
 *  database only means the browser reads the profile itself, as before (review, 2026-11-30). */
export async function readInitialProfileSafely(
  ask: () => Promise<{ db: Db; userId: string } | null>,
  limitMs: number,
): Promise<InitialProfile | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.error(`Foothold: the server's profile read took over ${limitMs} ms; the browser reads it instead`);
      resolve(null);
    }, limitMs);
  });
  const read = (async () => {
    try {
      const asked = await ask();
      return asked ? await readInitialProfile(asked.db, asked.userId) : null;
    } catch (cause) {
      console.error(`Foothold: the server could not read the profile: ${cause instanceof Error ? cause.message : String(cause)}`);
      return null;
    }
  })();
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the signed-in Jobs page shows. Nothing but the loading line until Clerk names the person (the roles request
 *  needs their session, and the first visit needs to know who it is), so a new person never sees "add your resume"
 *  before being sent to /start (review, 2026-11-30). */
export function jobsView(state: Loaded, signedIn: string | null, owner: string | null, firstVisit: boolean): "loading" | "failed" | "no-resume" | "roles" {
  if (state.kind === "failed") return "failed";
  if (rolesMayStart(state, signedIn, owner, firstVisit)) return "roles";
  if (state.kind === "ready" && state.profile === null && signedIn !== null && signedIn === owner && !firstVisit) return "no-resume";
  return "loading";
}

/** What a browser read of `reader`'s profile leaves on screen, and whose it then is. A failed first read keeps what is
 *  shown only when it is the reader's own (the server's copy); someone else's profile is never kept, so after an
 *  account switch a failed read shows the failure, not the last person's profile (review, 2026-11-30). */
export function afterRead(
  shown: Loaded,
  shownOwner: string | null,
  result: { ok: true; value: Profile | null } | { ok: false; message: string },
  reader: string,
  attempt: number,
): { state: Loaded; owner: string } {
  if (result.ok) return { state: { kind: "ready", profile: result.value }, owner: reader };
  if (attempt === 0 && shown.kind === "ready" && shownOwner === reader) return { state: shown, owner: reader };
  return { state: { kind: "failed", message: result.message }, owner: reader };
}
