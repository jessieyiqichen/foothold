import { Button } from "@/components/ui/Button";
import { TAG_STATUS } from "@/components/ui/styles";
import type { Decision } from "@/lib/cards/constants";
import { COMPANY_COPY } from "@/lib/company/copy";
import { actionsView } from "@/lib/tracker/sent";

/** The person's decision on the company, under its name: Save and I reached out; once kept, its tracker stage shows
 *  as a tile with Remove to take it back, and I reached out stays until it is reached out (lib/tracker/sent.ts). A skipped company can be saved again. `quiet`: Save as a secondary
 *  key, where another key on the screen is the primary one (the role page's action card). */
export function CompanyActions({ decision, busy, error, onDecide, quiet = false }: { decision: Decision | null; busy: boolean; error: string | null; onDecide: (decision: Decision | null) => void; quiet?: boolean }) {
  const { kept, tag, offerReached } = actionsView(decision);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        {kept && (
          // A status is a green tile everywhere (docs/design-system.md, "Tags"); mustard is the primary key's alone. The v2
          // walkthrough (2026-11-30) found it mustard here and green on Saved
          <span className={TAG_STATUS}>{tag}</span>
        )}
        {!kept && <Button variant={quiet ? "secondary" : "primary"} onClick={() => onDecide("saved")} disabled={busy}>{busy ? COMPANY_COPY.deciding : COMPANY_COPY.save}</Button>}
        {offerReached && <Button variant="secondary" onClick={() => onDecide("reached_out")} disabled={busy}>{COMPANY_COPY.reachedOut}</Button>}
        {kept && <Button variant="ghost" onClick={() => onDecide(null)} disabled={busy}>{COMPANY_COPY.remove}</Button>}
      </div>
      {error && <p role="alert" className="text-secondary font-bold text-danger">{error}</p>}
    </div>
  );
}
