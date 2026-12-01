"use client";

import { useCallback, useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { loadSearchesLeft } from "@/lib/connections/budget";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";

export type Budget =
  | { kind: "reading" }
  | { kind: "failed" }
  | { kind: "no_profile" }
  | { kind: "known"; left: number };

/** The alumni searches the person has left today (lib/connections/budget.ts). `spend` counts searches the page just
 *  started, so the number drops at once; the route still counts for real. */
export function useSearchesLeft(withDb: WithDb, enabled: boolean) {
  const [budget, setBudget] = useState<Budget>({ kind: "reading" });

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withDb(CONNECTIONS_COPY.budgetFailed, (db) => loadSearchesLeft(db)).then((result) => {
      if (!live) return;
      setBudget(!result.ok ? { kind: "failed" } : !result.value.hasProfile ? { kind: "no_profile" } : { kind: "known", left: result.value.left });
    });
    return () => {
      live = false;
    };
  }, [withDb, enabled]);

  const spend = useCallback((n: number) => setBudget((now) => (now.kind === "known" ? { kind: "known", left: Math.max(0, now.left - n) } : now)), []);
  return { budget, spend };
}
