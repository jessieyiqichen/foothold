import { nudgeLine } from "../nudges";
import { sortByUrgency } from "../quota";
import type { Entry, Goal, Settings } from "../types";

export type GoalsAndEntries = { goals: Goal[]; entries: Entry[] };

/** What decides when reminders are planned, as one string a hook can compare: empty when they are off or no time is
 *  chosen, else the chosen times. */
export function reminderKey(settings: Pick<Settings, "notificationsOn" | "reminderTimes">): string {
  return settings.notificationsOn ? settings.reminderTimes.join(",") : "";
}

/** The goals the store holds, if they are the signed-in person's. The store is connected only on Nudge pages, so after
 *  a sign-out elsewhere it can still hold the last person's: those are never used for someone else. */
export function goalsFor(signedIn: string, storeUser: string | null, loaded: GoalsAndEntries | null): GoalsAndEntries | null {
  return storeUser === signedIn ? loaded : null;
}

/** The reminder's line, or null when nothing is waiting. The goals come from the store when a Nudge page loaded them;
 *  otherwise they are read now, at the reminder, so no page has to read them on load (speed work, 2026-11-29). A read
 *  that fails shows nothing and is logged: a reminder is a help, never an error on screen. */
export async function nudgeToShow(
  today: string,
  hour: number,
  loaded: GoalsAndEntries | null,
  read: () => Promise<GoalsAndEntries>,
): Promise<string | null> {
  let data = loaded;
  if (!data) {
    try {
      data = await read();
    } catch (cause) {
      console.error("Nudge: the reminder could not read the goals", cause);
      return null;
    }
  }
  const waiting = sortByUrgency(data.goals, data.entries, today).find((g) => g.plan.status === "not-started");
  return waiting ? nudgeLine(waiting.goal, waiting.plan, today, hour) : null;
}
