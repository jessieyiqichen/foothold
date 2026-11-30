"use client";

import { use, useEffect, useState, useSyncExternalStore } from "react";
import { useSessionDb } from "@/components/auth/useSessionDb";
import { servedFor, takeFresh, type CompaniesStart } from "@/lib/companies/initial";
import { revealPath, type PromiseStatus } from "@/lib/companies/reveal";
import { CompaniesPageSkeleton } from "./CompaniesSkeleton";
import { CompaniesScreen } from "./CompaniesScreen";

/** Server reads already shown once in this tab: one coming again is Next reusing a page's answer on Back. */
const SEEN = new WeakSet<object>();

const noSubscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

/** Signed in: the first page the server read as this person (`start`, a promise, so the page shell is never held for
 *  it). After a click it waits in an effect, not through Suspense, so the rows show the moment they arrive rather than
 *  on React's next reveal (lib/companies/reveal.ts); hydrating a full page load reads it with use(), as before. */
export function SignedInCompanies({ start }: { start: Promise<CompaniesStart | null> }) {
  // False while hydrating a server-rendered page, true from then on and on every client navigation
  const hydrated = useSyncExternalStore(noSubscribe, onClient, onServer);
  const [arrived, setArrived] = useState<{ value: CompaniesStart | null } | null>(null);
  useEffect(() => {
    let live = true;
    // A cut-off answer (the connection dropped) is no read: the screen then reads the list itself, rather than leaving
    // the skeleton up for good (review, 2026-11-30)
    start.then(
      (value) => {
        if (live) setArrived({ value });
      },
      () => {
        if (live) setArrived({ value: null });
      },
    );
    return () => {
      live = false;
    };
  }, [start]);

  const path = revealPath({ hydrated, status: (start as { status?: PromiseStatus }).status, arrived: arrived !== null });
  if (path === "skeleton") return <CompaniesPageSkeleton signedIn />;
  return <Served read={path === "arrived" && arrived ? arrived.value : use(start)} />;
}

/** Shown only to the person it was read for; Clerk naming someone else starts the screen afresh, reading its own. */
function Served({ read }: { read: CompaniesStart | null }) {
  const { isLoaded, userId } = useSessionDb();
  const shown = servedFor(read, userId, isLoaded);
  // Decided once per mount: the navigation that brought this read skips the browser's first read, Back does not
  const [fresh] = useState(() => (shown ? takeFresh(SEEN, shown) : false));
  return <CompaniesScreen key={shown ? "served" : "own"} signedInStart={shown} fresh={fresh} />;
}
