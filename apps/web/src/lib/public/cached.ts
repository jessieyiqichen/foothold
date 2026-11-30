// The server's copy of the signed-out default views (lib/public/snapshot.ts), kept SNAPSHOT_SECONDS and read again in
// the background after that. Server only: it runs with no Clerk token, as the anonymous role, so only public functions
// answer and nothing personal can be kept. A failed read throws inside the cache and is never stored.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { loadCompaniesSnapshot, loadJobsSnapshot, SNAPSHOT_SECONDS } from "./snapshot";

const TAG = "public-default-views";

function anonDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("the Supabase address or publishable key is not set");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export const cachedJobsSnapshot = unstable_cache(() => loadJobsSnapshot(anonDb()), ["public-jobs-default-v1"], { revalidate: SNAPSHOT_SECONDS, tags: [TAG] });

export const cachedCompaniesSnapshot = unstable_cache(() => loadCompaniesSnapshot(anonDb()), ["public-companies-default-v1"], { revalidate: SNAPSHOT_SECONDS, tags: [TAG] });
