// Connections' words (user, 2026-12-01). Pure.
import { CARDS_COPY } from "../cards/copy";

export const CONNECTIONS_COPY = {
  title: "Connections",
  intro: "Who you could write to at a company: search any, or start from your Tracker and today's five",
  tracker: "From your Tracker",
  today: "From today's five",
  loading: "Gathering who you could write to…",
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
  searchTitle: "Search any company",
  searchLabel: "Company name",
  searchPlaceholder: "Type a company's name",
  searching: "Searching…",
  searchFailed: "The search didn't work",
  found: (n: number) => `${n} ${n === 1 ? "company" : "companies"} found`,
  noMatch: "No company by that name in Foothold yet",
  opening: "Opening…",
  pickFailed: "That company didn't open",
  pickGone: "That company isn't in Foothold any more",
  signedOutWhy: "Sign in to search any company and see who you could write to there: the person who posted the role and the alumni Foothold can find. Your Tracker and today's five are gathered here too",
  signIn: "Sign in to find connections",
} as const;

/** "From your Tracker · 4". */
export const countedHeading = (heading: string, count: number): string => `${heading} · ${count}`;
