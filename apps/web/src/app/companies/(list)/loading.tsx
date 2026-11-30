import { CompaniesPageSkeleton } from "@/components/companies/CompaniesSkeleton";

/** Shown the moment Companies is clicked. /companies is dynamic (it reads the session), and Next prefetches a dynamic
 *  route only up to its loading.tsx: without this file a click waited for the whole server answer, which after a
 *  deploy includes a cold start (2.3 s seen live, 2026-11-30). With it, the nav prefetches this skeleton and shows it
 *  at once. In the (list) group, so it covers the list alone and never a company's own page (review, 2026-11-30). */
export default function CompaniesLoading() {
  return <CompaniesPageSkeleton />;
}
