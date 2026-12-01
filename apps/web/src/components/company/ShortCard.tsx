import Link from "next/link";
import type { ReactNode } from "react";
import { roleTitle } from "@/lib/cards/copy";
import { leadSentence } from "@/lib/cards/trim";
import type { CompanyCard } from "@/lib/cards/types";
import { companyHref, roleHref } from "@/lib/company/constants";
import { levelLabel } from "@/lib/matches/copy";
import { LEVEL_TILE_CLASS } from "@/lib/matches/tiles";
import { Monogram } from "@/components/ui/Monogram";
import { PRESSABLE_CARD, PRESSABLE_KEYS, PRESSABLE_LINK, TAG_FACT } from "@/components/ui/styles";

/** Skills a short card shows. */
const SKILLS_ON_SHORT_CARD = 3;


/** A company in one screen-width block (user, 2026-11-21): its name, one sentence, three shared skills and its best
 *  role; the keys go in `children`. Everything else is on the company page. Full width from `md` (user, 2026-11-24):
 *  the company on the left, its tag, best role and keys on the right. The whole card opens the company's page
 *  (docs/design-system.md, 2026-11-29): no Open key; the name is ink and turns cobalt under the pointer. */
/** `corner` sits on the tag's line, at its right (Saved's Remove, user 2026-11-29: the right column was empty). */
export function ShortCard({ card, tag, corner, children }: { card: CompanyCard; tag?: ReactNode; corner?: ReactNode; children?: ReactNode }) {
  const best = card.roles[0] ?? null;
  // The card opens its best role at the role's own address, as a row in Jobs does (user, 2026-11-30: opening Today's
  // card at /companies/... read as going to the company, not the job); a company with no open role opens its page
  const href = best ? roleHref(best.id) : companyHref(card.companyId);
  // A card whose menu is open (Saved's Stage menu) is lifted above the cards after it: each card's keys sit in their own
  // z-10 layer, so without this the next card's keys drew over the open menu (user, 2026-11-29).
  return (
    <li className={`${PRESSABLE_CARD} has-[[aria-expanded=true]]:z-40 flex flex-col gap-2.5 border-2 border-ink bg-surface p-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-x-10 md:p-5`}>
      <div className="flex min-w-0 flex-col gap-2.5">
        {/* The company's initial square, as on Connections (user, 2026-12-01); decorative, so the name stays the link */}
        <div className="flex min-w-0 items-center gap-3">
          <Monogram name={card.name} />
          <h2 className="min-w-0 text-item font-black tracking-[-0.01em] break-words">
            <Link href={href} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
          </h2>
        </div>
        {card.oneLiner && <p className="text-body text-ink">{leadSentence(card.oneLiner).lead}</p>}
        {card.shared.length > 0 && (
          <ul aria-label="Why it fits you" className="flex flex-wrap gap-1.5">
            {card.shared.slice(0, SKILLS_ON_SHORT_CARD).map((skill) => <li key={skill} className={TAG_FACT}>{skill}</li>)}
          </ul>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5 md:border-l md:border-hairline md:pl-6">
        {(tag || corner) && <div className="flex items-center justify-between gap-3">{tag}{corner && <span className={PRESSABLE_KEYS}>{corner}</span>}</div>}
        {best && (
          <p className="flex flex-wrap items-center gap-2 text-secondary text-ink">
            <span className="font-bold break-words"><span aria-hidden="true" className="font-normal">▸ </span>{roleTitle(best)}</span>
            <span className={LEVEL_TILE_CLASS}>{levelLabel(best.level)}</span>
          </p>
        )}
        {children && <div className={`${PRESSABLE_KEYS} flex flex-wrap items-center gap-4 pt-1 md:mt-auto`}>{children}</div>}
      </div>
    </li>
  );
}
