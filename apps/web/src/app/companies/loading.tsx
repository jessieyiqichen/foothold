import { CompaniesPageSkeleton } from "@/components/companies/CompaniesSkeleton";
import { AppShell } from "@/components/ui/AppShell";

/** Shown the moment Companies is clicked. /companies is dynamic (it reads the session), and Next prefetches a dynamic
 *  route only up to its loading.tsx: without this file a click waited for the whole server answer, which after a
 *  deploy includes a cold start (2.3 s seen live, 2026-11-30). With it, the nav prefetches this skeleton and shows it
 *  at once. */
export default function CompaniesLoading() {
  return (
    <AppShell>
      <CompaniesPageSkeleton />
    </AppShell>
  );
}
