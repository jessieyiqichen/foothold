// What the tracker page says (docs/tracker.md, user 2026-11-29). Nudge's voice: short, no full stops.
import type { StageCounts } from "./stages";
import { STAGE_LABEL, TRACKER_STAGES } from "./stages";

export const TRACKER_PAGE_COPY = {
  intro: "Every company you saved, the stage it is at, and who needs a follow-up",
  needsYou: "Needs you",
  rest: "Everything else",
  stage: "Stage",
  closed: "Closed",
  filter: "Filter by stage",
  all: "All",
  draftFollowUp: "Draft a follow-up",
  theyReplied: "They replied",
  closeIt: "Close it",
  closeWhy: "Why it closed",
  remindLater: "Remind me in 7 days",
  /** Opens Connections on the company: who to write to there (user, 2026-12-01). */
  findPeople: "Find people",
  writing: "Writing a follow-up…",
  followUpTitle: "Follow-up",
  followUpNote: "A short second note, written from your first message; it counts as one of today's drafts",
  sentQuestion: "Copied. Sent it?",
  markedFollowedUp: "Mark followed up",
  notYet: "Not yet",
  followedUp: "Marked as followed up, it comes back here in 7 days if nothing changes",
  noneInStage: "Nothing at this stage",
  board: "Board",
  list: "List",
  view: "View",
  emptyColumn: "Nothing here yet",
  closedFolded: "Closed",
} as const;

/** The filter's keys in order, each with its count: "All 9", "Saved 4", … */
export const filterKeys = (counts: StageCounts): { stage: (typeof TRACKER_STAGES)[number] | null; label: string }[] => [
  { stage: null, label: `${TRACKER_PAGE_COPY.all} ${counts.all}` },
  ...TRACKER_STAGES.map((stage) => ({ stage, label: `${STAGE_LABEL[stage]} ${counts[stage]}` })),
];
