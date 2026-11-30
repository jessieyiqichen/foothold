"use client";

import { use, useState } from "react";
import { useSessionDb } from "@/components/auth/useSessionDb";
import { servedFor, takeFresh, type CompaniesStart } from "@/lib/companies/initial";
import { CompaniesScreen } from "./CompaniesScreen";

/** Server reads already shown once in this tab: one coming again is Next reusing a page's answer on Back. */
const SEEN = new WeakSet<object>();

/** Signed in: the first page the server read as this person (`start`, a promise, so the page shell is never held for
 *  it). Shown only to the person it was read for; Clerk naming someone else starts the screen afresh, reading its own. */
export function SignedInCompanies({ start }: { start: Promise<CompaniesStart | null> }) {
  const read = use(start);
  const { isLoaded, userId } = useSessionDb();
  const shown = servedFor(read, userId, isLoaded);
  // Decided once per mount: the navigation that brought this read skips the browser's first read, Back does not
  const [fresh] = useState(() => (shown ? takeFresh(SEEN, shown) : false));
  return <CompaniesScreen key={shown ? "served" : "own"} signedInStart={shown} fresh={fresh} />;
}
