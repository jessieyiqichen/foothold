// What each Jobs filter's button says: the filter's name and its current value, "Kind Product +1", "Experience Any"
// (Clera study, lesson 11, user 2026-11-29). Kind of work and experience start from the profile, so the button shows
// what was prefilled. Pure.
import { FAMILIES, type Family } from "../profile/roles";
import { REMOTE_PLACE, type DayChoice, type SalaryChoice } from "./constants";
import { EXPERIENCE_COPY, experienceShort, type Experience } from "./experience";
import { daysLabel } from "./filters";
import { salaryChoiceLabel } from "./signalFilters";

export interface Trigger {
  name: string;
  value: string;
}

const ANY = "Any";
const PLACE_MAX = 16;

/** The first picked value by name, then how many more: "Product +1"; Any when nothing is picked. */
function firstAndMore(labels: readonly string[]): string {
  if (labels.length === 0) return ANY;
  return labels.length === 1 ? labels[0] : `${labels[0]} +${labels.length - 1}`;
}

export const kindTrigger = (families: readonly Family[]): Trigger =>
  ({ name: "Kind", value: firstAndMore(families.map((id) => FAMILIES.find((f) => f.id === id)?.label ?? id)) });

export const experienceTrigger = (picked: readonly Experience[]): Trigger =>
  ({ name: EXPERIENCE_COPY.name, value: firstAndMore(picked.map(experienceShort)) });

export const postedTrigger = (days: DayChoice): Trigger => ({ name: "Posted", value: daysLabel(days) });

export function placeTrigger(place: string): Trigger {
  const t = place.trim();
  const value = !t ? "Anywhere" : t.toLowerCase() === REMOTE_PLACE ? "Remote" : t.length > PLACE_MAX ? `${t.slice(0, PLACE_MAX)}…` : t;
  return { name: "Location", value };
}

export const salaryFloorTrigger = (n: SalaryChoice): Trigger => ({ name: "Salary", value: n === null ? ANY : `${salaryChoiceLabel(n)}+` });

/** The button's accessible name: the filter, then its value; the value alone for a key with no name ("Close it"). */
export const triggerText = ({ name, value }: Trigger): string => (name ? `${name}: ${value}` : value);
