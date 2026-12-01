"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { CompanyScreen } from "@/components/company/CompanyScreen";
import { chosenRole } from "@/lib/matches/card";
import type { Match } from "@/lib/matches/types";
import { useDesktop } from "@/lib/useDesktop";
import { MatchRow } from "./MatchRow";
import type { SaveControl } from "./useSaveRoles";
import { useFillHeight } from "./useFillHeight";

/** The URL parameter that names the role shown beside the list, so back, refresh and a shared link keep it. */
const ROLE_PARAM = "role";

/** The Jobs list (user, 2026-11-30, after Simplify). On a phone, a column of cards, each opening its role's page. From
 *  `lg`, the cards on the left and the chosen role's page on the right, the two filling the window under the filters
 *  and each scrolling on its own, while the page itself stays still (user, 2026-11-30: the page and the pane scrolling
 *  together were hard to use). Choosing a card puts it in the address (a new history entry, so back returns to the
 *  role before) and starts the pane at its top.
 *  `head`: the count and sort, at the top of the list on a wide screen. `footer`: Show more, under the cards. `save`:
 *  the Save keys, signed in only. */
export function JobsList({ matches, head, footer, save }: { matches: readonly Match[]; head?: ReactNode; footer?: ReactNode; save?: SaveControl }) {
  const desktop = useDesktop();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const chosen = desktop ? chosenRole(matches, params.get(ROLE_PARAM)) : null;
  const frame = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const height = useFillHeight(frame, desktop);
  useEffect(() => { pane.current?.scrollTo({ top: 0 }); }, [chosen?.id]);
  const select = useCallback((id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(ROLE_PARAM, id);
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }, [params, router, pathname]);

  const list = (
    <ul className="flex flex-col">
      {matches.map((m) => (
        <MatchRow key={m.id} match={m} selected={chosen?.id === m.id} onSelect={desktop ? select : undefined}
          save={save ? { state: save.stateOf(m.id), onSave: () => save.save(m.id) } : undefined} />
      ))}
    </ul>
  );
  if (!desktop) return <>{list}{footer}</>;
  return (
    <div ref={frame} style={height ? { height } : undefined} className="grid grid-cols-[24rem_minmax(0,1fr)] gap-6">
      <div className="flex min-h-0 min-w-0 flex-col border-2 border-ink bg-surface">
        {head && <div className="shrink-0 px-3 pt-2">{head}</div>}
        <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain pb-3">{list}{footer}</div>
      </div>
      {/* relative: the hidden screen-reader words inside are absolute, and would stretch the page if not held here */}
      <div ref={pane} className="relative min-h-0 min-w-0 overflow-y-auto overscroll-contain border-2 border-ink bg-surface p-5">
        {chosen && <CompanyScreen key={chosen.id} by={{ role: Number(chosen.id) }} askedRole={chosen.id} pane />}
      </div>
    </div>
  );
}
