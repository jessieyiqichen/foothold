import { Skeleton } from "@/components/ui/Skeleton";
import { CARDS_COPY } from "@/lib/cards/copy";
import { COMPANY_COPY } from "@/lib/company/copy";
import { TODAY_STEP } from "@/lib/company/today";

const FRAME = "border-2 border-hairline bg-surface";
/** The cards under the top pick while they load: the rest of today's five. */
const SMALL_CARDS = Array.from({ length: TODAY_STEP - 1 }, (_, i) => i);

/** Today while its companies load (user, 2026-12-01: a line of "Loading" read as rigid): the title, then blocks in the
 *  shapes the cards will take, so nothing jumps when they arrive. A screen reader hears the one status line. */
export function TodaySkeleton() {
  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-title font-black tracking-[-0.03em] text-ink">{COMPANY_COPY.todayTitle}</h1>
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <p role="status" className="sr-only">{CARDS_COPY.loading}</p>
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className={`${FRAME} flex flex-col sm:col-span-2 sm:flex-row`}>
          <Skeleton className="h-14 w-full flex-none sm:h-auto sm:min-h-48 sm:w-40" />
          <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
            <Skeleton className="h-6 w-48 max-w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="mt-auto h-10 w-20" />
          </div>
        </div>
        {SMALL_CARDS.map((i) => (
          <div key={i} className={`${FRAME} flex flex-col gap-3 p-4`}>
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 flex-none" />
              <Skeleton className="h-5 w-36 max-w-full" />
            </div>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-10 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
