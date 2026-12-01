/** What a company page and the short cards say. Nudge's voice: short, no full stops; errors without "!", each with
 *  what to do next (copy.test.ts). */
export const COMPANY_COPY = {
  loading: "Opening this company…",
  loadFailed: "This company didn't load, check your connection and try again",
  notFound: "This company couldn't be found, go back to your list and try another",
  roleNoPage: "This role has no company page yet, open the posting instead",
  roleNoPageFind: "This role has no company page yet, find it on Jobs, where its title opens the posting",
  backToJobs: "Back to Jobs",
  openPosting: "Open the posting",
  tryAgain: "Try again",

  aboutRole: "About",
  noRoleChosen: "No open role listed, the message is about the company",
  noRoles: "No open roles listed right now",

  save: "Save",
  saved: "Saved",
  reachedOut: "I reached out",
  markedReached: "Reached out",
  notForMe: "Not for me",
  remove: "Remove",
  open: "Open",
  deciding: "Saving…",
  decideFailed: "That didn't save, check your connection and try again",

  todayTitle: "Today's five",
  todaySource: "picked from your resume",
  topPick: "Top pick",
  moreFive: "Show five more",
  hidden: "Hidden from today",
} as const;

export const COMPANY_ERRORS = [COMPANY_COPY.loadFailed, COMPANY_COPY.notFound, COMPANY_COPY.roleNoPage, COMPANY_COPY.decideFailed] as const;

/** The line under the message heading: which role the message is about. */
export const aboutLine = (title: string): string => `${COMPANY_COPY.aboutRole}: ${title}`;

/** Today's progress, the last part of the line under its title: how many of the companies shown are saved. */
export const savedOfLine = (saved: number, shown: number): string => `${saved} of ${shown} saved`;

/** The header's key for a signed-out visitor. */
export const SIGN_IN_LABEL = "Sign in";

/** What a page with nothing to show says (design review, 2026-12-01): a signed-out visitor who opens such a role by its
 *  address gets no posting link (fh_public_posting has none), so it is told where the role's link is instead. */
export const missingMessage = (byRole: boolean, hasPosting: boolean): string =>
  !byRole ? COMPANY_COPY.notFound : hasPosting ? COMPANY_COPY.roleNoPage : COMPANY_COPY.roleNoPageFind;
