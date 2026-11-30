import { AppShell } from "@/components/ui/AppShell";

/** The Companies list's shell, shared by its loading skeleton and the page, so the header and the navigation stay put
 *  while the list arrives. A route group: a company's own page (`companies/[id]`) has its own shell and no skeleton
 *  of the list (review, 2026-11-30). */
export default function CompaniesListLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
