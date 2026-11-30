"use client";

import { createContext, use, type ReactNode } from "react";
import type { InitialProfile } from "@/lib/profile/initial";

type Pending = Promise<InitialProfile | null>;

const InitialProfileContext = createContext<Pending | null>(null);

/** The server's read of the signed-in person's profile, still on its way: set by app/matches/layout.tsx, which Next
 *  does not render again when only the filters in the URL change, so a filter change never waits for it. */
export function InitialProfileProvider({ value, children }: { value: Pending; children: ReactNode }) {
  return <InitialProfileContext value={value}>{children}</InitialProfileContext>;
}

/** The server's read, or null where no layout gave one (the landing pages). Suspends until it arrives, inside the
 *  page's Suspense boundary, so the shell is shown first. */
export function useInitialProfile(): InitialProfile | null {
  const pending = use(InitialProfileContext);
  return pending ? use(pending) : null;
}
