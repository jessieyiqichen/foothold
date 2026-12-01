import { redirect } from "next/navigation";
import { jobsRedirectHref } from "@/lib/matches/jobsRedirect";

/** The old Assignment 5 job search lived here ("Jobs · Nudge"). Foothold's Jobs is /matches, so /jobs sends a visitor
 *  there (user, 2026-11-30: redirect, not delete), with its query, so an old link keeps its filters (2026-12-01). The
 *  landing pages under it (/jobs/internships, /jobs/new-grad, /jobs/remote) are Foothold's and stay. */
export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  redirect(jobsRedirectHref(await searchParams));
}
