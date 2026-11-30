import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { MatchesScreen } from "@/components/matches/MatchesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { cachedJobsSnapshot } from "@/lib/public/cached";
import { isDefaultView, SNAPSHOT_DEADLINE_MS, withDeadline } from "@/lib/public/snapshot";
import type { PublicStart } from "@/lib/public/start";

export const metadata: Metadata = { title: "Jobs · Foothold" };

/** Jobs, open to signed-out visitors since 2026-11-21: they read fh_public_roles (titles, places, dates, links), a
 *  signed-in person fh_roles, which answers only for their own profile. The filters live in the URL, read with
 *  useSearchParams, so the screen sits in a Suspense boundary: the shell still renders ahead of it. Since 2026-11-30 a
 *  signed-out visit starts without waiting for Clerk, and with no filter it gets the server's cached first page and
 *  numbers (lib/public/cached.ts). */
export default async function MatchesPage({ searchParams }: PageProps<"/matches">) {
  const { userId } = await auth();
  let publicStart: PublicStart | null = null;
  if (!userId) {
    const snapshot = isDefaultView(await searchParams) ? await withDeadline(cachedJobsSnapshot(), SNAPSHOT_DEADLINE_MS) : null;
    publicStart = { roles: snapshot?.roles ?? null, stats: snapshot?.stats ?? null };
  }
  return (
    <AppShell>
      <Suspense fallback={<p className="font-mono text-note text-muted">{MATCHES_COPY.loading}</p>}>
        <MatchesScreen publicStart={publicStart} />
      </Suspense>
    </AppShell>
  );
}
