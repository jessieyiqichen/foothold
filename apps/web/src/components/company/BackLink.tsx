"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { MATCHES_PATH } from "@/lib/matches/constants";
import { LINK_SMALL } from "@/components/ui/styles";
import { ROLE_PAGE_COPY } from "@/lib/company/pageCopy";
import { cameFromFoothold } from "@/lib/history/pages";

/** The way out of a role page (user, 2026-11-30: "no way to leave once read"). A role is reached from Today, Jobs,
 *  Companies or the Tracker, so the key goes back to wherever the person came from; opened from outside (a shared link,
 *  a new tab) it goes to Jobs. Rendered as a link to Jobs, so it works before the page's script runs. */
export function BackLink() {
  const router = useRouter();
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || !cameFromFoothold()) return;
    event.preventDefault();
    router.back();
  };
  return (
    <Link href={MATCHES_PATH} onClick={onClick} className={`inline-flex min-h-9 items-center ${LINK_SMALL}`}>
      {ROLE_PAGE_COPY.back}
    </Link>
  );
}
