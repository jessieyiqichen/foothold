"use client";

import { useEffect, useState } from "react";
import type { WithDb } from "@/components/auth/useSessionDb";
import { Button } from "@/components/ui/Button";
import { loadCompany } from "@/lib/company/remote";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { connectionFromPage, type ConnectionCompany } from "@/lib/connections/lists";
import { fail } from "@/lib/profile/types";
import { ConnectionCard } from "./ConnectionCard";

type Load = { kind: "opening" } | { kind: "failed"; message: string; canRetry: boolean } | { kind: "ready"; company: ConnectionCompany };

/** One company opened above the tiles: read through the company page's reader (fh_company), which holds who to
 *  contact there, then shown as a card. `searchNow` starts its alumni search at once (Find alumni). */
export function OpenedCompany({ withDb, companyId, searchNow, onSearch, onClose }: { withDb: WithDb; companyId: number; searchNow: boolean; onSearch: () => void; onClose: () => void }) {
  const [load, setLoad] = useState<Load>({ kind: "opening" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    withDb(CONNECTIONS_COPY.pickFailed, (db) => loadCompany(db, { company: companyId }))
      .catch(() => fail(CONNECTIONS_COPY.pickFailed))
      .then((result) => {
        if (!live) return;
        if (!result.ok) setLoad({ kind: "failed", message: CONNECTIONS_COPY.pickFailed, canRetry: true });
        else if (!result.value) setLoad({ kind: "failed", message: CONNECTIONS_COPY.pickGone, canRetry: false });
        else setLoad({ kind: "ready", company: connectionFromPage(result.value) });
      });
    return () => {
      live = false;
    };
  }, [withDb, companyId, attempt]);

  if (load.kind === "ready") return <ConnectionCard company={load.company} searchNow={searchNow} onSearch={onSearch} onClose={onClose} />;
  return (
    <li className="flex flex-col items-start gap-3 border-2 border-hairline bg-surface p-4">
      {load.kind === "opening" ? <p role="status" className="text-body text-muted">{CONNECTIONS_COPY.opening}</p> : (
        <>
          <p role="alert" className="font-bold text-danger">{load.message}</p>
          <div className="flex gap-3">
            {load.canRetry && <Button variant="secondary" onClick={() => { setLoad({ kind: "opening" }); setAttempt((n) => n + 1); }}>{CONNECTIONS_COPY.tryAgain}</Button>}
            <Button variant="ghost" onClick={onClose}>{CONNECTIONS_COPY.close}</Button>
          </div>
        </>
      )}
    </li>
  );
}
