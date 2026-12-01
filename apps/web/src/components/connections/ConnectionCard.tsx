"use client";

import Link from "next/link";
import { OutLink } from "@/components/cards/CardParts";
import { WhoToWrite } from "@/components/company/WhoToWrite";
import { Button } from "@/components/ui/Button";
import { FOCUS, TAG_STATUS } from "@/components/ui/styles";
import { contactWays } from "@/lib/cards/contact";
import type { ConnectionCompany } from "@/lib/connections/lists";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { Monogram } from "@/components/ui/Monogram";

/** One company's result in Connections' right-hand column (user, 2026-12-01: "右边的卡片怎么这么大", compact, and one
 *  search key only): its initial, name and stage on one line with Close; one line of contact (the person who posted
 *  the role as they published it, or the founders' YC page, or the website); the alumni found, a row each; and Write my
 *  first message on the company page, on the first line so nothing below moves it. The search runs when the card opens: it opens only from Find alumni. */
export function ConnectionCard({ company, onClose }: { company: ConnectionCompany; onClose: () => void }) {
  const { card, stage, family, href } = company;
  const ways = contactWays(card);
  return (
    <li className="flex flex-col gap-2 border-2 border-ink bg-surface p-3">
      <div className="flex items-center gap-2.5">
        <Monogram name={card.name} size="sm" />
        <h3 className="min-w-0 flex-1 text-secondary font-bold break-words">
          <Link href={href} className={`text-ink underline-offset-4 hover:text-link hover:underline ${FOCUS}`}>{card.name}</Link>
        </h3>
        {stage && <span className={TAG_STATUS}>{stage}</span>}
        {/* On the first line, so the alumni arriving never move it (user, 2026-12-01) */}
        <Link href={href} className="text-note text-link underline-offset-4 hover:underline">{CONNECTIONS_COPY.writeFirst}<span className="sr-only"> to {card.name}</span></Link>
        <Button variant="ghost" onClick={onClose} aria-label={`${CONNECTIONS_COPY.close} ${card.name}`}>×</Button>
      </div>
      <p className="text-note leading-snug text-muted">
        <span className="font-mono">{CONNECTIONS_COPY.contactShort} </span>
        {card.person ? <OutLink href={card.person.href}>{card.person.name ?? card.person.contact}</OutLink> : <span>{CONNECTIONS_COPY.noContact}</span>}
        {ways.founders && <> · <OutLink href={ways.founders}>{CONNECTIONS_COPY.foundersShort}</OutLink></>}
        {ways.website && <> · <OutLink href={ways.website}>{CONNECTIONS_COPY.websiteShort}</OutLink></>}
      </p>
      <WhoToWrite companyId={card.companyId} companyName={card.name} family={family} ask={1} compact />
    </li>
  );
}
