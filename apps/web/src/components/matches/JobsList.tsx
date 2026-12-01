"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, type ReactNode } from "react";
import { CompanyScreen } from "@/components/company/CompanyScreen";
import { chosenRole } from "@/lib/matches/card";
import type { Match } from "@/lib/matches/types";
import { useDesktop } from "@/lib/useDesktop";
import { MatchRow } from "./MatchRow";

/** The URL parameter that names the role shown beside the list, so back, refresh and a shared link keep it. */
const ROLE_PARAM = "role";

/** The Jobs list (user, 2026-11-30, after Simplify). On a phone, a column of cards, each opening its role's page. From
 *  `lg`, the cards on the left and the chosen role's page on the right, scrolling on its own, so the list stays where
 *  it was; choosing a card puts it in the address (a new history entry, so back returns to the role before).
 *  `footer`: Show more, under the cards. */
export function JobsList({ matches, footer }: { matches: readonly Match[]; footer?: ReactNode }) {
  const desktop = useDesktop();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const chosen = desktop ? chosenRole(matches, params.get(ROLE_PARAM)) : null;
  const select = useCallback((id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(ROLE_PARAM, id);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }, [params, router, pathname]);

  const list = (
    <ul className="flex flex-col">
      {matches.map((m) => <MatchRow key={m.id} match={m} selected={chosen?.id === m.id} onSelect={desktop ? select : undefined} />)}
    </ul>
  );
  if (!desktop) return <>{list}{footer}</>;
  return (
    <div className="grid grid-cols-[24rem_minmax(0,1fr)] items-start gap-6">
      <div className="flex min-w-0 flex-col gap-2">{list}{footer}</div>
      <div className="sticky top-4 max-h-[calc(100vh-2rem)] min-w-0 overflow-y-auto border-2 border-ink bg-surface p-5">
        {chosen && <CompanyScreen key={chosen.id} by={{ role: Number(chosen.id) }} askedRole={chosen.id} pane />}
      </div>
    </div>
  );
}
