import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { ConnectionsScreen } from "@/components/connections/ConnectionsScreen";
import { ConnectionsSignedOut } from "@/components/connections/ConnectionsSignedOut";
import { AppShell } from "@/components/ui/AppShell";

export const metadata: Metadata = { title: "Connections · Foothold" };

/** Many companies as poster cards; the person picks where to find alumni (user, 2026-12-01). Open to a signed-out visitor
 *  (`lib/auth/routes.ts`), who gets a short page and a sign-in key; signed in, the page reads fh_saved as the person,
 *  as the Tracker does. `?company=` opens it on one company (a Tracker card's Find people), read once on the
 *  client when the page opens (components/connections/ConnectionsScreen.tsx). */
export default async function ConnectionsPage() {
  const { userId } = await auth();
  return <AppShell>{userId ? <ConnectionsScreen /> : <ConnectionsSignedOut />}</AppShell>;
}
