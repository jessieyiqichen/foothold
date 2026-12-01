import { Skeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/ui/PageHeader";
import { companiesIntro, COMPANIES_COPY } from "@/lib/companies/copy";

const ROWS = 6;

/** Grey blocks in the shape of the company rows (the initial square, the name and its sentence on the left; the count, the date and the
 *  tags on the right), so a slow answer reads as loading, not stuck (speed work, 2026-11-30). Square, no frame and no
 *  shadow: nothing here can be pressed (docs/design-system.md). The words are for screen readers. */
export function CompanyRowsSkeleton() {
  return (
    <div className="flex flex-col">
      {/* Outside the busy list: a screen reader holds back what changes inside a busy region (review, 2026-11-30) */}
      <p className="sr-only" role="status">{COMPANIES_COPY.loading}</p>
      <ul aria-hidden aria-busy="true" className="flex flex-col">
        {Array.from({ length: ROWS }, (_, i) => (
          <li key={i} className="flex min-w-0 flex-col gap-2 border-b border-hairline py-4 last:border-b-0 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] md:gap-x-10">
            <div className="flex min-w-0 items-start gap-3">
              <Skeleton className="size-10 flex-none" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="h-5 w-40 animate-pulse bg-wash motion-reduce:animate-none" />
                <span className="h-4 w-full max-w-md animate-pulse bg-wash motion-reduce:animate-none" />
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <span className="h-4 w-28 animate-pulse bg-wash motion-reduce:animate-none" />
              <span className="h-3 w-20 animate-pulse bg-wash motion-reduce:animate-none" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The whole Companies page while the signed-in first page is on its way: the same header the page shows, a block
 *  where the search and filters go, then the rows, so nothing jumps when the list arrives. */
/** `signedIn` unknown (null, in loading.tsx before the server has answered): the intro line is a grey block of its height. */
export function CompaniesPageSkeleton({ signedIn = null }: { signedIn?: boolean | null } = {}) {
  return (
    <div className="flex w-full flex-col gap-4">
      {signedIn === null ? (
        <div className="flex flex-col gap-1">
          <h1 className="text-title font-black tracking-[-0.03em] text-ink">{COMPANIES_COPY.title}</h1>
          <span aria-hidden className="h-4 w-64 max-w-full animate-pulse bg-wash motion-reduce:animate-none" />
        </div>
      ) : <PageHeader title={COMPANIES_COPY.title} intro={companiesIntro(signedIn)} back={null} shape="square" tile="mustard" />}
      <span aria-hidden className="h-10 w-full animate-pulse bg-wash motion-reduce:animate-none" />
      <span aria-hidden className="h-10 w-full max-w-md animate-pulse bg-wash motion-reduce:animate-none" />
      <span aria-hidden className="h-8 w-full border-b-2 border-ink" />
      <CompanyRowsSkeleton />
    </div>
  );
}
