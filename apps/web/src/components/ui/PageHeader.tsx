import Link from "next/link";
import { LINK_SMALL } from "./styles";

export type HeaderShape = "circle" | "square" | "triangle" | "half";
export type HeaderTile = "red" | "cobalt" | "green" | "navy" | "mustard";

interface PageHeaderProps {
  title: string;
  intro?: string;
  /** Where the back link goes; null for a page the top navigation already reaches (Goals). */
  back?: string | null;
  backLabel?: string;
  /** "h2" when the page already has its h1 (a goal shown beside the list on a desktop). */
  level?: "h1" | "h2";
  /** False when a desktop side note says the same, so the intro only shows on a phone. */
  introOnDesktop?: boolean;
  /** A small poster shape left of the title, decoration only; none unless the page asks for one. */
  shape?: HeaderShape;
  /** The shape's tile colour. */
  tile?: HeaderTile;
}

const TILE_FILL: Record<HeaderTile, string> = {
  red: "fill-tile-red",
  cobalt: "fill-tile-cobalt",
  green: "fill-tile-green",
  navy: "fill-tile-navy",
  mustard: "fill-tile-mustard",
};

/** Each shape's outline in a 28 by 28 box, drawn 1px inside so its 2px ink edge is not cut off. */
const SHAPE_PATH: Record<HeaderShape, string> = {
  circle: "M14 1a13 13 0 1 0 0 26a13 13 0 1 0 0-26Z",
  square: "M1 1H27V27H1Z",
  triangle: "M14 2L27 27H1Z",
  half: "M1 21a13 13 0 0 1 26 0Z",
};

function HeaderMark({ shape, tile }: { shape: HeaderShape; tile: HeaderTile }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" className={`size-7 shrink-0 stroke-ink stroke-2 ${TILE_FILL[tile]}`}>
      <path d={SHAPE_PATH[shape]} strokeLinejoin="miter" />
    </svg>
  );
}

export function PageHeader({ title, intro, back = "/", backLabel = "Back to Today", level = "h1", introOnDesktop = true, shape, tile = "red" }: PageHeaderProps) {
  const Heading = level;
  const heading = <Heading className="min-w-0 text-title font-black tracking-[-0.03em] text-ink">{title}</Heading>;
  return (
    <div className="flex flex-col gap-1">
      {back && <Link href={back} className={`inline-flex min-h-9 items-center ${LINK_SMALL}`}>
        {backLabel}
      </Link>}
      {shape ? <div className="flex items-center gap-2.5"><HeaderMark shape={shape} tile={tile} />{heading}</div> : heading}
      {intro && <p className={`font-mono text-note text-muted ${introOnDesktop ? "" : "lg:hidden"}`}>{intro}</p>}
    </div>
  );
}
