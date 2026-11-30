"use client";

import { useSession } from "@clerk/nextjs";
import { useEffect, useRef } from "react";
import { createBrowserDb } from "@/lib/db/client";
import { loadRemote } from "@/lib/db/remote";
import { toISODate } from "@/lib/dates";
import { NUDGE_PATH, planNotifications } from "@/lib/notify";
import { goalsFor, nudgeToShow } from "@/lib/reminders/fire";
import { currentData, currentUserId, forgetUnlessSignedIn, useReminderKey } from "@/lib/store";

/** Shows a nudge at each reminder time while a tab is open, but only if nothing has been started today. The goals are
 *  read at the reminder unless a Nudge page already loaded them, so no page reads them just to plan (2026-11-29). */
async function fire(hour: number, userId: string, read: () => Promise<Awaited<ReturnType<typeof loadRemote>>>) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const loaded = goalsFor(userId, currentUserId(), currentData());
  const body = await nudgeToShow(toISODate(new Date()), hour, loaded, read);
  if (!body) return;
  const notification = new Notification("Nudge", { body, tag: "nudge" });
  // Opens Today as a nudge visit (a fresh load, so the visit is read as coming from the nudge), not just the tab as it
  // was (reviewer, user 2026-10-19: the reward should lead straight back to the task)
  notification.onclick = () => {
    window.focus();
    notification.close();
    window.location.assign(NUDGE_PATH);
  };
}

export function Notifier() {
  const times = useReminderKey();
  const { isLoaded, session } = useSession();
  // As before: no reminders while signed out (the store then held no goals, so nothing was planned)
  const userId = session?.user.id ?? null;
  // The timers read the session when they fire, not the one they were planned with
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  // Notifier is on every page, so it is where a sign-out or a change of person outside the Nudge pages reaches the store
  useEffect(() => {
    if (isLoaded) forgetUnlessSignedIn(userId);
  }, [isLoaded, userId]);

  useEffect(() => {
    if (!times || !userId) return;
    const read = async () => {
      if (!sessionRef.current) throw new Error("signed out");
      return loadRemote(createBrowserDb(async () => (await sessionRef.current?.getToken()) ?? null));
    };
    const timers = planNotifications(new Date(), times.split(",")).map(({ at }) =>
      window.setTimeout(() => void fire(at.getHours(), userId, read), at.getTime() - Date.now()),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [times, userId]);

  return null;
}
