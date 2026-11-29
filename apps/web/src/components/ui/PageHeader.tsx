import Link from "next/link";
import { LINK_SMALL } from "./styles";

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
}

export function PageHeader({ title, intro, back = "/", backLabel = "Back to Today", level = "h1", introOnDesktop = true }: PageHeaderProps) {
  const Heading = level;
  return (
    <div className="flex flex-col gap-1">
      {back && <Link href={back} className={`inline-flex min-h-9 items-center ${LINK_SMALL}`}>
        {backLabel}
      </Link>}
      <Heading className="text-title font-black tracking-[-0.03em] text-ink">{title}</Heading>
      {intro && <p className={`font-mono text-note text-muted ${introOnDesktop ? "" : "lg:hidden"}`}>{intro}</p>}
    </div>
  );
}
