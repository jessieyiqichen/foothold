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
 *  search, run only when the person presses Look for alumni (one search a company while the tab is open, under the
 *  route's daily limits). Only the links, keys and the person's lines sit above the card's link (review, 2026-12-01:
 *  whole columns above it left most of the card dead to a click while it still lifted under the pointer). */
export function ConnectionCard({ company }: { company: ConnectionCompany }) {
  const { card, stage, family, href } = company;
  const [ask, setAsk] = useState(0);
  const found = useRef<HTMLDivElement>(null);
  // The key goes away when pressed, so focus moves to what replaced it instead of falling back to the page (review)
  useEffect(() => {
    if (ask > 0) found.current?.focus();
  }, [ask]);
  const ways = contactWays(card);
  return (
    <li className={`${PRESSABLE_CARD} flex flex-col gap-3 border-2 border-ink bg-surface p-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-x-10 md:p-5`}>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-item font-black tracking-[-0.01em] break-words">
          <Link href={href} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
        </h3>
        {stage && <span className={`${TAG_STATUS} self-start`}>{stage}</span>}
        <p className="font-mono text-note text-muted">{CONNECTIONS_COPY.contact}</p>
        {card.person ? <div className={`${PRESSABLE_KEYS} self-start`}><PersonLines person={card.person} /></div>
          : <p className="text-body text-ink">{CONNECTIONS_COPY.noContact}</p>}
        {ways.founders && <OutLink href={ways.founders} className={`${PRESSABLE_KEYS} self-start text-secondary`}>{CONNECTIONS_COPY.founders} ↗</OutLink>}
        {ways.website && <OutLink href={ways.website} className={`${PRESSABLE_KEYS} self-start text-secondary`}>{CONNECTIONS_COPY.website} ↗</OutLink>}
      </div>
      <div className="flex min-w-0 flex-col gap-2 md:border-l md:border-hairline md:pl-6">
        {ask === 0 ? (
          <Button variant="secondary" className={`${PRESSABLE_KEYS} self-start`} onClick={() => setAsk(1)}>
            {CONNECTIONS_COPY.findAlumni}<span className="sr-only"> at {card.name}</span>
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
