import { COMPANY_COPY, savedOfLine } from "@/lib/company/copy";

interface Shown {
  companyId: number;
}

/** How many of the companies shown are saved: a save whose card is no longer on the list is not counted. */
export const savedAmong = (shown: readonly Shown[], keptIds: ReadonlySet<number>): number =>
  shown.filter((card) => keptIds.has(card.companyId)).length;

/** The day as the header says it: "Tue, Dec 1". The person's own time zone unless one is given. */
export const todayDate = (now: Date, timeZone?: string): string =>
  now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone });

/** The line under Today's title (user, 2026-12-01, layout A): the day, where the picks come from, and how far along
 *  the person is, "Tue, Dec 1 · picked from your resume · 1 of 5 saved". With nothing shown there is no progress to
 *  report, so that part is left off. */
export function todayLine(now: Date, shown: readonly Shown[], keptIds: ReadonlySet<number>, timeZone?: string): string {
  const parts = [todayDate(now, timeZone), COMPANY_COPY.todaySource];
  return (shown.length > 0 ? [...parts, savedOfLine(savedAmong(shown, keptIds), shown.length)] : parts).join(" · ");
}
