import type { CardRole } from "@/lib/cards/types";
import type { FitWarning } from "@/lib/company/fit";
import type { MustHaveRow } from "@/lib/company/mustHaves";
import { LineIcon } from "./Icons";
import { MustHaveList } from "./MustHaveList";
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
  /** The person's must-haves against this role (lib/company/mustHaves); when there are some they replace the one
   *  warning line, and only a warning no row covers (a visa answer, until the profile has a visa row) stays */
  checks?: readonly MustHaveRow[];
}

export function FitSummary({ role, companyShared, warnings, fitsNote = null, checks = [] }: FitSummaryProps) {
  const shared = role ? topTags(role.shared, companyShared) : [...companyShared];
  if (checks.length > 0) {
    const covered = new Set<string>(checks.map((row) => (row.key === "graduation" ? "graduation_any" : row.key)));
    const left = warnings.find((w) => !covered.has(w.kind === "graduation" || w.kind === "graduation_close" ? "graduation_any" : w.kind));
    return (
      <div className="flex flex-col gap-2">
        <p className="text-body leading-snug text-ink">{reasonSentence(shared)}</p>
        <MustHaveList rows={checks} />
        {left && <p className="text-secondary leading-snug font-bold text-danger">{left.label}</p>}
      </div>
    );
  }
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
