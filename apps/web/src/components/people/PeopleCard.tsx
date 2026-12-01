"use client";

import Link from "next/link";
import { useState } from "react";
import { OutLink, PersonLines } from "@/components/cards/CardParts";
import { WhoToWrite } from "@/components/company/WhoToWrite";
import { Button } from "@/components/ui/Button";
import { PRESSABLE_CARD, PRESSABLE_KEYS, PRESSABLE_LINK, TAG_STATUS } from "@/components/ui/styles";
import { contactWays } from "@/lib/cards/contact";
import type { PeopleCompany } from "@/lib/people/companies";
import { PEOPLE_COPY } from "@/lib/people/copy";

/** One company on the People page: its name opens the company page (the whole card does, docs/design-system.md),
 *  where Write my first message is. Beside it, what the company page's Reach out card holds: the person who posted the
 *  role, as they published it, with where it was found; the founders' YC page or the website; and the same alumni
 *  search, run only when the person presses Look for alumni (one search a company while the tab is open, under the
 *  route's daily limits). */
export function PeopleCard({ company }: { company: PeopleCompany }) {
  const { card, stage, family, href } = company;
  const [ask, setAsk] = useState(0);
  const ways = contactWays(card);
  return (
    <li className={`${PRESSABLE_CARD} flex flex-col gap-3 border-2 border-ink bg-surface p-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-x-10 md:p-5`}>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="text-item font-black tracking-[-0.01em] break-words">
          <Link href={href} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
        </h3>
        {stage && <span className={`${TAG_STATUS} self-start`}>{stage}</span>}
        <div className={`${PRESSABLE_KEYS} flex flex-col gap-1`}>
          <p className="font-mono text-note text-muted">{PEOPLE_COPY.contact}</p>
          {card.person ? <PersonLines person={card.person} /> : <p className="text-body text-ink">{PEOPLE_COPY.noContact}</p>}
          {ways.founders && <OutLink href={ways.founders} className="self-start text-secondary">{PEOPLE_COPY.founders} ↗</OutLink>}
          {ways.website && <OutLink href={ways.website} className="self-start text-secondary">{PEOPLE_COPY.website} ↗</OutLink>}
        </div>
      </div>
      <div className={`${PRESSABLE_KEYS} flex min-w-0 flex-col gap-2 md:border-l md:border-hairline md:pl-6`}>
        {ask === 0 ? (
          <Button variant="secondary" className="self-start" onClick={() => setAsk(1)}>
            {PEOPLE_COPY.findAlumni}<span className="sr-only"> at {card.name}</span>
          </Button>
        ) : (
          <WhoToWrite companyId={card.companyId} companyName={card.name} family={family} ask={ask} />
        )}
      </div>
    </li>
  );
}
