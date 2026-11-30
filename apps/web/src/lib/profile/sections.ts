// The Profile page's sections in the order they appear, for the "On this page" index beside them (user, 2026-11-29,
// option C: the page keeps its 768px column on the left and the index fills the right). Each id is the id the
// section's own heading already carries, so a link lands on the heading. Pure.

import { ALUMNI_COPY } from "@/lib/alumni/copy";
import { GRADUATION_COPY } from "@/lib/graduation/copy";
import { PROFILE_COPY } from "./copy";

export interface ProfileSection {
  id: string;
  label: string;
}

export const PROFILE_SECTIONS: readonly ProfileSection[] = [
  { id: "pitch-title", label: PROFILE_COPY.pitchTitle },
  { id: "graduation-title", label: GRADUATION_COPY.profileTitle },
  { id: "schools-title", label: ALUMNI_COPY.schoolsTitle },
  { id: "memory-title", label: PROFILE_COPY.memoryTitle },
  { id: "profile-direction", label: PROFILE_COPY.directionHeading },
  { id: "profile-tags", label: PROFILE_COPY.savedHeading },
];

/** The section being read: the last one whose heading has scrolled above `line` (pixels from the top of the window),
 *  or the first while none has. `tops` are the headings' distances from the top, in page order; null for one that is
 *  not on the page. */
export function currentSection(tops: readonly (number | null)[], line: number): number {
  let current = 0;
  tops.forEach((top, i) => {
    if (top !== null && top <= line) current = i;
  });
  return current;
}
