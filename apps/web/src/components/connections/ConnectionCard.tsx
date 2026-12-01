"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { OutLink, PersonLines } from "@/components/cards/CardParts";
import { WhoToWrite } from "@/components/company/WhoToWrite";
import { Button } from "@/components/ui/Button";
import { FOCUS, PRESSABLE_CARD, PRESSABLE_KEYS, PRESSABLE_LINK, TAG_STATUS } from "@/components/ui/styles";
import { contactWays } from "@/lib/cards/contact";
import type { ConnectionCompany } from "@/lib/connections/lists";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";

/** One company on Connections: its name opens the company page (the whole card does, docs/design-system.md),
 *  where Write my first message is. Beside it, what the company page's Reach out card holds: the person who posted the
 *  role, as they published it, with where it was found; the founders' YC page or the website; and the same alumni
 *  search, run when Find alumni picked the company or the person presses Look for alumni (one search a company while
 *  the tab is open, under the route's daily limits). Only the links, keys and the person's lines sit above the card's link (review, 2026-12-01:
 *  whole columns above it left most of the card dead to a click while it still lifted under the pointer). */
export function ConnectionCard({ company, searchNow = false, onSearch, onClose }: { company: ConnectionCompany; searchNow?: boolean; onSearch?: () => void; onClose?: () => void }) {
  const { card, stage, family, href } = company;
  // searchNow: opened or picked for Find alumni, so the search runs; otherwise it waits for Look for alumni, which also
  // tells the page (onSearch) so it counts the search and the company's tile says so (review, 2026-12-01)
  const [pressed, setPressed] = useState(false);
  const ask = searchNow || pressed ? 1 : 0;
  const found = useRef<HTMLDivElement>(null);
  // The key goes away when pressed, so focus moves to what replaced it instead of falling back to the page (review).
  // Only after a press: cards opened by Find alumni never take focus
  useEffect(() => {
    if (pressed) found.current?.focus();
  }, [pressed]);
  const ways = contactWays(card);
  return (
    <li className={`${PRESSABLE_CARD} flex flex-col gap-3 border-2 border-ink bg-surface p-4 @2xl:grid @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @2xl:items-start @2xl:gap-x-10 @2xl:p-5`}>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-item font-black tracking-[-0.01em] break-words">
            <Link href={href} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
          </h3>
          {onClose && (
            <Button variant="ghost" className={PRESSABLE_KEYS} onClick={onClose}>
              {CONNECTIONS_COPY.close}<span className="sr-only"> {card.name}</span>
            </Button>
          )}
        </div>
        {stage && <span className={`${TAG_STATUS} self-start`}>{stage}</span>}
        <p className="font-mono text-note text-muted">{CONNECTIONS_COPY.contact}</p>
        {card.person ? <div className={`${PRESSABLE_KEYS} self-start`}><PersonLines person={card.person} /></div>
          : <p className="text-body text-ink">{CONNECTIONS_COPY.noContact}</p>}
        {ways.founders && <OutLink href={ways.founders} className={`${PRESSABLE_KEYS} self-start text-secondary`}>{CONNECTIONS_COPY.founders} ↗</OutLink>}
        {ways.website && <OutLink href={ways.website} className={`${PRESSABLE_KEYS} self-start text-secondary`}>{CONNECTIONS_COPY.website} ↗</OutLink>}
      </div>
      <div className="flex min-w-0 flex-col gap-2 @2xl:border-l @2xl:border-hairline @2xl:pl-6">
        {ask === 0 ? (
          <Button variant="secondary" className={`${PRESSABLE_KEYS} self-start`} onClick={() => { setPressed(true); onSearch?.(); }}>
            {CONNECTIONS_COPY.lookForAlumni}<span className="sr-only"> at {card.name}</span>
          </Button>
        ) : (
          <div ref={found} tabIndex={-1} className={`${PRESSABLE_KEYS} ${FOCUS}`}>
            <WhoToWrite companyId={card.companyId} companyName={card.name} family={family} ask={ask} />
          </div>
        )}
      </div>
    </li>
  );
}
