import { TODAY_PATH, TRACKER_PATH } from "./cards/constants";
import { MATCHES_PATH } from "./matches/constants";
import { CONNECTIONS_PATH } from "./connections/constants";
import { PROFILE_PATH } from "./profile/constants";
import { LANDING_PATHS } from "./roles/constants";

/** The name in the header and on the sign-in card. */
export const WORDMARK = "Foothold";

export interface NavLink {
  href: string;
  label: string;
}

/** Today's five first (the front door), then Jobs (open to everyone since 2026-11-21), then Connections, who to write to at
 *  the companies the person cares about (user, 2026-12-01: it took the place of Companies, whose list a company card
 *  already covers; /companies stays reachable), then the tracker, then the profile. */
export const NAV_LINKS: NavLink[] = [
  { href: TODAY_PATH, label: "Today" },
  { href: MATCHES_PATH, label: "Jobs" },
  { href: CONNECTIONS_PATH, label: "Connections" },
  { href: TRACKER_PATH, label: "Tracker" },
  { href: PROFILE_PATH, label: "Profile" },
];

/** What a signed-out visitor sees; Sign in sits beside them in the header. Connections opens for them as a short page that
 *  says what it is, with a sign-in key and no data. */
export const PUBLIC_NAV_LINKS: NavLink[] = [
  { href: MATCHES_PATH, label: "Jobs" },
  { href: CONNECTIONS_PATH, label: "Connections" },
];

/** Whether a link is the page being shown; `pathname` is null while it isn't known yet (prerender fallback). */
export function isCurrentLink({ href }: NavLink, pathname: string | null): boolean {
  if (pathname === null) return false;
  // The internship, new-grad and remote pages are part of Jobs (2026-11-22)
  if (href === MATCHES_PATH && LANDING_PATHS.includes(pathname)) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}
