// The People page's words (user, 2026-12-01). Pure.
import { CARDS_COPY } from "../cards/copy";

export const PEOPLE_COPY = {
  title: "People",
  intro: "Who you could write to at the companies in your Tracker and today's five",
  tracker: "From your Tracker",
  today: "From today's five",
  loading: "Gathering who you could write to…",
  failed: "Your companies didn't load. Try again in a moment",
  todayFailed: "Today's five didn't load",
  tryAgain: CARDS_COPY.tryAgain,
  contact: CARDS_COPY.contact,
  noContact: CARDS_COPY.noContact,
  founders: CARDS_COPY.founders,
  website: CARDS_COPY.website,
  findAlumni: "Look for alumni",
  emptyTitle: "No companies yet",
  emptyLine: "Save a company from today's five and who you could write to there gathers here",
  toToday: CARDS_COPY.toToday,
  signedOutWhy: "Sign in and People gathers, for each company in your Tracker and today's five, the person who posted the role and the alumni Foothold can find there",
  signIn: "Sign in to see your people",
} as const;

/** "From your Tracker · 4". */
export const countedHeading = (heading: string, count: number): string => `${heading} · ${count}`;
