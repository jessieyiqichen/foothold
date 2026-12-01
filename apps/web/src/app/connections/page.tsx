import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { ConnectionsScreen } from "@/components/connections/ConnectionsScreen";
import { ConnectionsSignedOut } from "@/components/connections/ConnectionsSignedOut";
import { AppShell } from "@/components/ui/AppShell";

export const metadata: Metadata = { title: "Connections · Foothold" };

/** Who a person could write to at any company they search, and at the companies they care about (user, 2026-12-01). Open to a signed-out visitor
 *  (`lib/auth/routes.ts`), who gets a short page and a sign-in key; signed in, the page reads fh_saved and fh_today as
 *  the person, as the Tracker and Today do. */
export default async function ConnectionsPage() {
  const { userId } = await auth();
  return <AppShell>{userId ? <ConnectionsScreen /> : <ConnectionsSignedOut />}</AppShell>;
}
