import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { PeopleScreen } from "@/components/people/PeopleScreen";
import { PeopleSignedOut } from "@/components/people/PeopleSignedOut";
import { AppShell } from "@/components/ui/AppShell";

export const metadata: Metadata = { title: "People · Foothold" };

/** Who a person could write to at the companies they care about (user, 2026-12-01). Open to a signed-out visitor
 *  (`lib/auth/routes.ts`), who gets a short page and a sign-in key; signed in, the page reads fh_saved and fh_today as
 *  the person, as the Tracker and Today do. */
export default async function PeoplePage() {
  const { userId } = await auth();
  return <AppShell>{userId ? <PeopleScreen /> : <PeopleSignedOut />}</AppShell>;
}
