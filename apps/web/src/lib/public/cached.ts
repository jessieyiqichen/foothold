// The server's copy of the signed-out default views (lib/public/snapshot.ts), kept SNAPSHOT_SECONDS and read again in
// the background after that. Server only: it runs with no Clerk token, as the anonymous role, so only public functions
// answer and nothing personal can be kept. A failed read throws inside the cache and is never stored.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { loadCompaniesSnapshot, loadJobsSnapshot, SNAPSHOT_DEADLINE_MS, SNAPSHOT_SECONDS, withDeadline } from "./snapshot";

const TAG = "public-default-views";

function anonDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("the Supabase address or publishable key is not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const cachedJobsSnapshot = unstable_cache(() => loadJobsSnapshot(anonDb()), ["public-jobs-default-v1"], { revalidate: SNAPSHOT_SECONDS, tags: [TAG] });

export const cachedCompaniesSnapshot = unstable_cache(() => loadCompaniesSnapshot(anonDb()), ["public-companies-default-v1"], { revalidate: SNAPSHOT_SECONDS, tags: [TAG] });

/** A cached view if it is ready within SNAPSHOT_DEADLINE_MS, else null (the page then reads it itself). `after()` keeps
 *  the server working until the read ends, so a slow first read still fills the cache for the next visitor (review,
 *  2026-11-30: without it the function could stop before the write). */
export function cachedWithin<T>(read: () => Promise<T>, label: string): Promise<T | null> {
  const work = read();
  after(() => work.then(() => undefined, () => undefined));
  return withDeadline(work, SNAPSHOT_DEADLINE_MS, label);
}
