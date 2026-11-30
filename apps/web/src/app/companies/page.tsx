import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { CompaniesScreen } from "@/components/companies/CompaniesScreen";
import { AppShell } from "@/components/ui/AppShell";
import { cachedCompaniesSnapshot } from "@/lib/public/cached";
import { SNAPSHOT_DEADLINE_MS, withDeadline } from "@/lib/public/snapshot";

export const metadata: Metadata = { title: "Companies · Foothold" };

/** Every company, open to signed-out visitors (user, 2026-11-21); fh_companies_list answers for anyone. Since
 *  2026-11-30 a signed-out visit starts without waiting for Clerk, from the server's cached first page (the filters
 *  here live in the page, not the URL, so every visit starts unfiltered). */
export default async function CompaniesPage() {
  const { userId } = await auth();
  const publicStart = userId ? null : { rows: await withDeadline(cachedCompaniesSnapshot(), SNAPSHOT_DEADLINE_MS) };
  return (
    <AppShell>
      <CompaniesScreen publicStart={publicStart} />
    </AppShell>
  );
}
