import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { CompaniesScreen } from "@/components/companies/CompaniesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { COMPANIES_COPY } from "@/lib/companies/copy";
import { cachedCompaniesSnapshot, cachedWithin } from "@/lib/public/cached";
import { CompaniesPageSkeleton } from "@/components/companies/CompaniesSkeleton";
import { SignedInCompanies } from "@/components/companies/SignedInCompanies";
import { serverDbForRequest } from "@/lib/db/server";
import { readFirstPageSafely } from "@/lib/companies/initial";

/** Longest the server waits for a signed-in person's first page before leaving the read to the browser. */
const FIRST_PAGE_LIMIT_MS = 3000;

export const metadata: Metadata = { title: "Companies · Foothold" };

/** Every company, open to signed-out visitors (user, 2026-11-21); fh_companies_list answers for anyone. Since
 *  2026-11-30 a signed-out visit starts without waiting for Clerk, from the server's cached first page (the filters
 *  here live in the page, not the URL, so every visit starts unfiltered). Signed in, the person's own first page (fit
 *  order, personal, never cached) is read here as them and streamed in behind a skeleton of the rows. */
export default async function CompaniesPage() {
  const { userId } = await auth();
  return (
    <AppShell>
      {userId ? (
        <Suspense fallback={<CompaniesPageSkeleton signedIn />}>
          <SignedInCompanies start={readFirstPageSafely(serverDbForRequest, FIRST_PAGE_LIMIT_MS)} />
        </Suspense>
      ) : (
        <Suspense fallback={<p className="font-mono text-note text-muted">{COMPANIES_COPY.loading}</p>}>
          <SignedOutCompanies />
        </Suspense>
      )}
    </AppShell>
  );
}

/** Inside the Suspense boundary, so a cache that has to be filled never holds back the shell (review, 2026-11-30). */
async function SignedOutCompanies() {
  return <CompaniesScreen publicStart={{ rows: await cachedWithin(cachedCompaniesSnapshot, "Companies page") }} />;
}
