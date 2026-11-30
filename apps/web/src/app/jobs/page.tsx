import { redirect } from "next/navigation";
import { MATCHES_PATH } from "@/lib/matches/constants";

/** The old Assignment 5 job search lived here ("Jobs · Nudge"). Foothold's Jobs is /matches, so /jobs sends a visitor
 *  there (user, 2026-11-30: redirect, not delete). The landing pages under it (/jobs/internships, /jobs/new-grad,
 *  /jobs/remote) are Foothold's and stay. */
export default function JobsPage() {
  redirect(MATCHES_PATH);
}
