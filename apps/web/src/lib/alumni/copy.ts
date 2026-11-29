// The words for the alumni search on the profile and beside a draft (user, 2026-11-29). Pure.

export const ALUMNI_COPY = {
  schoolsTitle: "Schools for alumni",
  schoolsFromResume: "Read from your resume. When you start a message, Foothold looks for people at the company from these schools, up to 10 companies a day",
  schoolsSetByYou: "Set by you. When you start a message, Foothold looks for people at the company from these schools, up to 10 companies a day",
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

