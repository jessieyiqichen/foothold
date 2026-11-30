import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { MatchesScreen } from "@/components/matches/MatchesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { MATCHES_COPY } from "@/lib/matches/copy";
import type { LandingId } from "@/lib/roles/landing";

/** One landing page on Jobs (`/jobs/internships`, `/jobs/new-grad`, `/jobs/remote`): the Jobs screen with one filter
 *  locked. As on `/matches`, the filters live in the URL, so the screen sits in a Suspense boundary. A signed-out visit
 *  starts without waiting for Clerk (2026-11-30); a landing page is filtered, so it reads its own roles. */
export async function LandingRoute({ id }: { id: LandingId }) {
  const { userId } = await auth();
  return (
    <AppShell>
      <Suspense fallback={<p className="font-mono text-note text-muted">{MATCHES_COPY.loading}</p>}>
        <MatchesScreen landing={id} publicStart={userId ? null : { roles: null, stats: null }} />
      </Suspense>
    </AppShell>
  );
}
