// The words for the alumni search on the profile and beside a draft (user, 2026-11-29). Pure.

/** Companies a person may search a UTC day, and on their account's first day (the profile's first 24 hours): the
 *  same numbers as fh_take_alumni_run (20261201100000_foothold_budget_guard.sql). */
export const ALUMNI_PER_DAY = 10;
export const ALUMNI_FIRST_DAY = 2;
const LIMIT_LINE = `up to ${ALUMNI_PER_DAY} companies a day, ${ALUMNI_FIRST_DAY} on your first day`;

export const ALUMNI_COPY = {
  schoolsTitle: "Schools for alumni",
  schoolsFromResume: `Read from your resume. When you start a message, Foothold looks for people at the company from these schools, ${LIMIT_LINE}`,
  schoolsSetByYou: `Set by you. When you start a message, Foothold looks for people at the company from these schools, ${LIMIT_LINE}`,
  noSchools: "No school found in your resume. Add one to look for alumni",
  remove: "Remove",
  addLabel: "Add a school",
  addPlaceholder: "University of Chicago Booth",
  add: "Add",
  schoolInvalid: "Enter a school name of 2 to 120 characters that isn't on the list yet",
  useResume: "Use my resume's schools",
  // Beside the draft
  title: "Who to write to",
  searching: "Looking for alumni…",
  alumniAt: (company: string) => `Alumni at ${company}`,
  teamAt: (company: string) => `People at ${company}, not alumni`,
  noAlumni: "No alumni found by web search",
  nobody: "Nobody found by web search. Try the company's own pages below",
  found: "Found by web search, not checked. Open the link and confirm before you write",
  noSchoolsYet: "Add your schools on your profile to look for alumni",
  failed: "The search didn't work, try again later",
  tryAgain: "Try again",
  profile: "LinkedIn",
  showMore: (n: number) => `Show ${n} more`,
} as const;

