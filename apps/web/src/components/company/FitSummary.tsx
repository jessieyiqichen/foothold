import type { CardRole } from "@/lib/cards/types";
import type { FitWarning } from "@/lib/company/fit";
import { LineIcon } from "./Icons";
import { reasonSentence, topTags } from "@/lib/company/fit";

/** The top of the action card, as the mockup (user, 2026-11-23): one short line of why, from the role's shared
 *  skills, rarest first; then at most one warning, the most serious. `warnings` come from fitWarnings, so the posting
 *  marks the same sentence when it is read in full. */
interface FitSummaryProps {
  role: CardRole | null;
  companyShared: readonly string[];
  warnings: readonly FitWarning[];
  /** Shown in green when there is no warning: the role's graduation window fits (2026-11-29) */
  fitsNote?: string | null;
}

export function FitSummary({ role, companyShared, warnings, fitsNote = null }: FitSummaryProps) {
  const shared = role ? topTags(role.shared, companyShared) : [...companyShared];
  const top = warnings[0];
  // A graduation a little after the window is worth asking about, not a stop: dark mustard, not red
  const tone = top?.kind === "graduation_close" ? "text-caution" : "text-danger";
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-body leading-snug text-ink">{reasonSentence(shared)}</p>
      {top && <p className={`text-secondary leading-snug font-bold ${tone}`}>{top.label}</p>}
      {!top && fitsNote && <p className="flex items-center gap-1.5 text-secondary leading-snug font-bold text-tile-green"><LineIcon name="fit" />{fitsNote}</p>}
    </div>
  );
}
