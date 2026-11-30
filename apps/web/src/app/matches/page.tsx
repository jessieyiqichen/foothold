import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { MatchesScreen } from "@/components/matches/MatchesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { MATCHES_COPY } from "@/lib/matches/copy";
import { cachedJobsSnapshot, cachedWithin } from "@/lib/public/cached";
import { isDefaultView } from "@/lib/public/snapshot";
import { serverDbForRequest } from "@/lib/db/server";
import { readInitialProfile } from "@/lib/profile/initial";

export const metadata: Metadata = { title: "Jobs · Foothold" };

/** Jobs, open to signed-out visitors since 2026-11-21: they read fh_public_roles (titles, places, dates, links), a
 *  signed-in person fh_roles, which answers only for their own profile. The filters live in the URL, read with
 *  useSearchParams, so the screen sits in a Suspense boundary: the shell still renders ahead of it. Since 2026-11-30 a
 *  signed-out visit starts without waiting for Clerk, and with no filter it gets the server's cached first page and
 *  numbers (lib/public/cached.ts). */
export default async function MatchesPage({ searchParams }: PageProps<"/matches">) {
  const { userId } = await auth();
  return (
    <AppShell>
      <Suspense fallback={<p className="font-mono text-note text-muted">{MATCHES_COPY.loading}</p>}>
        {userId ? <SignedInJobs /> : <SignedOutJobs searchParams={searchParams} />}
      </Suspense>
    </AppShell>
  );
}

/** Inside the Suspense boundary, so a cache that has to be filled never holds back the shell (review, 2026-11-30). */
async function SignedOutJobs({ searchParams }: Pick<PageProps<"/matches">, "searchParams">) {
  const snapshot = isDefaultView(await searchParams) ? await cachedWithin(cachedJobsSnapshot, "Jobs page") : null;
  return <MatchesScreen publicStart={{ roles: snapshot?.roles ?? null, stats: snapshot?.stats ?? null }} />;
}

/** The signed-in person's profile is read here, as them, while the browser loads Clerk, so the roles go out as soon as
 *  Clerk is ready instead of after a second read (speed work, 2026-11-30). A failed read hands nothing over and the
 *  browser reads the profile itself, as before. */
async function SignedInJobs() {
  const asked = await serverDbForRequest();
  const initialProfile = asked ? await readInitialProfile(asked.db, asked.userId) : null;
  return <MatchesScreen initialProfile={initialProfile} />;
}
