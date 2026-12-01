import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Monogram } from "@/components/ui/Monogram";
import { LINK, PRESSABLE, PRESSABLE_CARD, PRESSABLE_KEYS, PRESSABLE_LINK, TAG_FACT, TAG_STATUS } from "@/components/ui/styles";
import { TRACKER_PATH } from "@/lib/cards/constants";
import { CARDS_COPY, roleTitle } from "@/lib/cards/copy";
import { leadSentence } from "@/lib/cards/trim";
import type { CardRole, CompanyCard } from "@/lib/cards/types";
import { companyHref, roleHref } from "@/lib/company/constants";
import { COMPANY_COPY } from "@/lib/company/copy";
import { monogram, type MonogramColour } from "@/lib/connections/tiles";
import { levelLabel } from "@/lib/matches/copy";
import { LEVEL_TILE_CLASS } from "@/lib/matches/tiles";

/** Skills the top pick shows. */
const SKILLS_ON_TOP_PICK = 3;

// A text action on its own: cobalt, underline under the pointer (docs/design-system.md)
const QUIET = `text-secondary ${LINK} disabled:opacity-50`;

/** The top pick's band takes the company's own colour, the one its initial square has everywhere else (Monogram). */
const BAND_CLASS: Record<MonogramColour, string> = {
  red: "bg-tile-red text-tile-off",
  cobalt: "bg-tile-cobalt text-tile-off",
  green: "bg-tile-green text-tile-off",
  navy: "bg-tile-navy text-tile-off",
  mustard: "bg-tile-mustard text-ink",
};

/** The top pick is the one card raised at rest (user, 2026-12-01, layout A): it keeps its hard shadow and lifts a
 *  little further under the pointer. Every other card is quiet at rest (PRESSABLE_CARD). */
const TOP_PICK_CARD = `${PRESSABLE} shadow-[4px_4px_0_var(--color-ink)] transition-[translate,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--color-ink)]`;

export interface CardActions {
  /** The company a decision is being sent for; every key waits while one is. */
  busy: number | null;
  onSave: (card: CompanyCard) => void;
  onSkip: (card: CompanyCard) => void;
  onRemove: (card: CompanyCard) => void;
}

interface CardProps {
  card: CompanyCard;
  saved: boolean;
  actions: CardActions;
}

/** A card opens its best role at the role's own address, as a row in Jobs does (user, 2026-11-30); a company with no
 *  open role opens its page. The same rule as ShortCard. */
const cardHref = (card: CompanyCard, best: CardRole | null): string => (best ? roleHref(best.id) : companyHref(card.companyId));

function BestRole({ role }: { role: CardRole }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-secondary text-ink">
      <span className="font-bold break-words"><span aria-hidden="true" className="font-normal">▸ </span>{roleTitle(role)}</span>
      <span className={LEVEL_TILE_CLASS}>{levelLabel(role.level)}</span>
    </p>
  );
}

/** A card's keys. Saved here: it stays, as on the company page (user, 2026-11-30, option A), with the Saved tag, the
 *  way to the Tracker and Remove. `primary` makes Save the screen's one mustard key (the top pick's). */
function CardKeys({ card, saved, actions, primary = false }: CardProps & { primary?: boolean }) {
  const waiting = actions.busy !== null;
  return (
    <div className={`${PRESSABLE_KEYS} mt-auto flex flex-wrap items-center gap-4 pt-1`}>
      {saved ? (
        <>
          <span className={TAG_STATUS}>{CARDS_COPY.savedTag}</span>
          <Link href={TRACKER_PATH} className={`text-secondary ${LINK}`}>{CARDS_COPY.openTracker}</Link>
          <button type="button" onClick={() => actions.onRemove(card)} disabled={waiting} className={QUIET}>{COMPANY_COPY.remove}</button>
        </>
      ) : (
        <>
          <Button variant={primary ? "primary" : "secondary"} onClick={() => actions.onSave(card)} disabled={waiting}>
            {actions.busy === card.companyId ? COMPANY_COPY.deciding : COMPANY_COPY.save}
          </Button>
          <button type="button" onClick={() => actions.onSkip(card)} disabled={waiting} className={QUIET}>{COMPANY_COPY.notForMe}</button>
        </>
      )}
    </div>
  );
}

/** Today's first company, large (user, 2026-12-01, layout A): a band in the company's colour with its initial, then
 *  its name, one sentence, three shared skills, its best role and the keys. The whole card opens the role. */
export function TopPickCard({ card, saved, actions }: CardProps) {
  const best = card.roles[0] ?? null;
  const { letter, colour } = monogram(card.name);
  return (
    <li className={`${TOP_PICK_CARD} flex flex-col border-2 border-ink bg-surface sm:col-span-2 sm:flex-row`}>
      <div className={`flex flex-none items-center justify-between gap-3 border-b-2 border-ink px-4 py-3 sm:w-40 sm:flex-col sm:items-start sm:border-r-2 sm:border-b-0 sm:p-5 ${BAND_CLASS[colour]}`}>
        <p className="font-mono text-note font-bold tracking-[0.08em] uppercase">{COMPANY_COPY.topPick}</p>
        <span aria-hidden="true" className="text-title leading-none font-black sm:text-[4.5rem]">{letter}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <h2 className="text-section font-black tracking-[-0.02em] break-words">
          <Link href={cardHref(card, best)} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
        </h2>
        {card.oneLiner && <p className="text-body text-ink">{leadSentence(card.oneLiner).lead}</p>}
        {card.shared.length > 0 && (
          <ul aria-label={CARDS_COPY.why} className="flex flex-wrap gap-1.5">
            {card.shared.slice(0, SKILLS_ON_TOP_PICK).map((skill) => <li key={skill} className={TAG_FACT}>{skill}</li>)}
          </ul>
        )}
        {best && <BestRole role={best} />}
        <CardKeys card={card} saved={saved} actions={actions} primary />
      </div>
    </li>
  );
}

/** One of today's other companies as a poster card (the Connections look): its initial square and name, the lead
 *  sentence kept to two lines, its best role and the keys. Quiet at rest, lifted under the pointer. */
export function PickCard({ card, saved, actions }: CardProps) {
  const best = card.roles[0] ?? null;
  return (
    <li className={`${PRESSABLE_CARD} flex flex-col gap-3 border-2 border-ink bg-surface p-4`}>
      <div className="flex min-w-0 items-center gap-3">
        <Monogram name={card.name} />
        <h2 className="min-w-0 text-item font-black tracking-[-0.01em] break-words">
          <Link href={cardHref(card, best)} data-whole className={PRESSABLE_LINK}>{card.name}</Link>
        </h2>
      </div>
      {card.oneLiner && <p className="line-clamp-2 text-secondary text-ink">{leadSentence(card.oneLiner).lead}</p>}
      {best && <BestRole role={best} />}
      <CardKeys card={card} saved={saved} actions={actions} />
    </li>
  );
}
