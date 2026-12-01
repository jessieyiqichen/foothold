"use client";

import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { FOCUS, TAG_FACT, TAG_STATUS } from "@/components/ui/styles";
import { CONNECTIONS_COPY } from "@/lib/connections/copy";
import { monogram, type MonogramColour, type Tile } from "@/lib/connections/tiles";

/** The initial square's colours: the palette's tiles, with ink on mustard where light text would not read. */
const MONOGRAM_CLASS: Record<MonogramColour, string> = {
  red: "bg-tile-red text-tile-off",
  cobalt: "bg-tile-cobalt text-tile-off",
  green: "bg-tile-green text-tile-off",
  navy: "bg-tile-navy text-tile-off",
  mustard: "bg-tile-mustard text-ink",
};

/** A poster card that is a key: quiet at rest, lifted with the hard shadow under the pointer, and held lifted with a
 *  mustard tick while picked (docs/design-system.md: mustard is a chosen key). A company already searching above is
 *  faded and cannot be picked again. */
const CARD = `relative flex h-full w-full flex-col items-start gap-2.5 border-2 border-ink bg-surface p-3.5 text-left
  transition-[translate,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--color-ink)]
  aria-pressed:-translate-x-0.5 aria-pressed:-translate-y-0.5 aria-pressed:shadow-[4px_4px_0_var(--color-ink)]
  aria-disabled:translate-none aria-disabled:border-hairline aria-disabled:opacity-70 aria-disabled:shadow-none ${FOCUS}`;

interface Props {
  heading: string;
  tiles: readonly Tile[];
  pickedIds: ReadonlySet<number>;
  searchedIds: ReadonlySet<number>;
  onPress: (tile: Tile) => void;
  /** Show more, when there are more companies to load; null hides the key. */
  more: { loading: boolean; failed: boolean; onPress: () => void } | null;
}

/** The companies as poster cards (user, 2026-12-01, style 1): two across from a tablet up (on a wide screen they
 *  share the width with the results, user's split view), one on a phone. Each card is a key that stays pressed while
 *  picked. */
export function CompanyTiles({ heading, tiles, pickedIds, searchedIds, onPress, more }: Props) {
  return (
    <section aria-labelledby="connections-tiles" className="flex flex-col gap-4">
      <SectionHeading id="connections-tiles">{heading}</SectionHeading>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {tiles.map((tile) => (
          <li key={tile.companyId} className="flex">
            <PosterCard tile={tile} picked={pickedIds.has(tile.companyId)} searched={searchedIds.has(tile.companyId)} onPress={onPress} />
          </li>
        ))}
      </ul>
      {more && (
        <div className="flex flex-col items-start gap-2">
          {more.failed && <p role="alert" className="font-bold text-danger">{CONNECTIONS_COPY.loadFailed}</p>}
          <Button variant="secondary" onClick={more.onPress} aria-disabled={more.loading || undefined}>
            {more.loading ? CONNECTIONS_COPY.loading : more.failed ? CONNECTIONS_COPY.tryAgain : CONNECTIONS_COPY.showMore}
          </Button>
        </div>
      )}
    </section>
  );
}

function PosterCard({ tile, picked, searched, onPress }: { tile: Tile; picked: boolean; searched: boolean; onPress: (tile: Tile) => void }) {
  const { letter, colour } = monogram(tile.name);
  return (
    <button type="button" aria-pressed={picked} aria-disabled={searched || undefined} onClick={() => { if (!searched) onPress(tile); }} className={CARD}>
      {picked && (
        <span aria-hidden="true" className="absolute -top-2.5 -right-2.5 flex size-6 items-center justify-center border-2 border-ink bg-primary text-note font-black text-ink">✓</span>
      )}
      <span className="flex w-full min-w-0 items-start gap-3">
        <span aria-hidden="true" className={`flex size-10 flex-none items-center justify-center text-item font-black ${MONOGRAM_CLASS[colour]}`}>{letter}</span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-secondary font-bold break-words text-ink">{tile.name}</span>
          {tile.oneLiner && <span className="line-clamp-2 text-note leading-snug text-muted">{tile.oneLiner}</span>}
        </span>
      </span>
      <span className="mt-auto">
        {searched ? <span className={TAG_FACT}>{CONNECTIONS_COPY.searched}</span>
          : tile.stage ? <span className={TAG_STATUS}>{tile.stage}</span>
          : tile.openRoles !== null ? <span className={TAG_FACT}>{CONNECTIONS_COPY.openRoles(tile.openRoles)}</span> : null}
      </span>
    </button>
  );
}
