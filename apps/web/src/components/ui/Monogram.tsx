import { monogram, type MonogramColour } from "@/lib/connections/tiles";

/** The initial square's colours: the palette's tiles, with ink on mustard where light text would not read. */
const COLOUR_CLASS: Record<MonogramColour, string> = {
  red: "bg-tile-red text-tile-off",
  cobalt: "bg-tile-cobalt text-tile-off",
  green: "bg-tile-green text-tile-off",
  navy: "bg-tile-navy text-tile-off",
  mustard: "bg-tile-mustard text-ink",
};

const SIZE_CLASS = { lg: "size-14 border-2 border-ink text-title shadow-[3px_3px_0_var(--color-ink)]", md: "size-10 text-item", sm: "size-7 text-secondary" } as const;

/** A company's coloured initial (user, 2026-12-01, poster cards): the same colour for a company wherever it shows.
 *  Shared by every page that names a company; `lg` is a page header's. A logo, once the data has one, goes here. */
export function Monogram({ name, size = "md" }: { name: string; size?: keyof typeof SIZE_CLASS }) {
  const { letter, colour } = monogram(name);
  return <span aria-hidden="true" className={`flex flex-none items-center justify-center font-black ${SIZE_CLASS[size]} ${COLOUR_CLASS[colour]}`}>{letter}</span>;
}
