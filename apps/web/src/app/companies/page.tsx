import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { CompaniesScreen } from "@/components/companies/CompaniesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { COMPANIES_COPY } from "@/lib/companies/copy";
import { cachedCompaniesSnapshot, cachedWithin } from "@/lib/public/cached";

export const metadata: Metadata = { title: "Companies · Foothold" };

/** Every company, open to signed-out visitors (user, 2026-11-21); fh_companies_list answers for anyone. Since
 *  2026-11-30 a signed-out visit starts without waiting for Clerk, from the server's cached first page (the filters
 *  here live in the page, not the URL, so every visit starts unfiltered). */
export default async function CompaniesPage() {
  const { userId } = await auth();
  return (
    <AppShell>
      {userId ? <CompaniesScreen /> : (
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
