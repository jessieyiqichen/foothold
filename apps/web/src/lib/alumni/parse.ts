// People from a Brave web search reply (user, 2026-11-29): name, headline and link, read from each result's title as
// LinkedIn writes it ("Jane Doe - Product Manager - Databricks | LinkedIn"). Everything in a reply is a stranger's
// text: a result is kept only when its link is a LinkedIn profile (https, linkedin.com/in/...) and the company is its
// employer as a whole name (review, 2026-11-29: "Ramp" is not "Ramp Health", "Notion" is not "notional"); a school
// counts only as whole words ("MIT" is not "Smith"). Nothing is ever stored. Pure.

import { searchName } from "./query";
import { hasWords, normalName, plain } from "./text";

export const MAX_PEOPLE = 5;
const TEXT_MAX = 160;

export interface Person {
  name: string;
  /** What the title says after the name: "Product Manager - Databricks" */
  headline: string;
  /** The profile's link, rebuilt from its path only: no query, no user part */
  url: string;
  /** The school of the person's list this result names, or null */
  school: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A LinkedIn profile link, rebuilt as https://www.linkedin.com/in/...; null for anything else. */
export function profileUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    const onLinkedIn = url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com");
    // One form a profile, so a link with a trailing slash or other capitals is the same person (review, 2026-11-29)
    return url.protocol === "https:" && onLinkedIn && /^\/in\/[^/]+\/?$/.test(url.pathname) ? `https://www.linkedin.com${url.pathname.replace(/\/$/, "").toLowerCase()}` : null;
  } catch {
    return null;
  }
}

/** "Jane Doe - Product Manager - Databricks | LinkedIn" as a name and the rest. */
function split(title: string): { name: string; headline: string } | null {
  const bare = title.replace(/\s*\|\s*LinkedIn\s*$/i, "");
  const at = bare.search(/\s[-–—]\s/);
  const name = (at === -1 ? bare : bare.slice(0, at)).trim();
  if (name.length < 2 || name.length > 80 || /linkedin/i.test(name)) return null;
  return { name, headline: at === -1 ? "" : bare.slice(at + 3).trim().slice(0, TEXT_MAX) };
}

/** Where a result names its employer: the title's last part ("... - Databricks"), "at X" in either text, and
 *  "Experience: X" in the description; each split at "·", "," and "|". */
function employers(headline: string, description: string): string[] {
  const lastPart = headline.split(/\s[-–—]\s/).pop() ?? "";
  const fromAt = [...`${headline} · ${description}`.matchAll(/\b(?:at|@)\s+([^·|,;()]+)/gi)].map((m) => m[1]);
  const fromExperience = [...description.matchAll(/experience:\s*([^·|;]+)/gi)].map((m) => m[1]);
  return [lastPart, ...fromAt, ...fromExperience].flatMap((s) => s.split(/\s*[·|,]\s*/)).map((s) => s.trim()).filter(Boolean);
}

export function peopleFrom(reply: unknown, company: string, schools: readonly string[]): Person[] {
  const results = isRecord(reply) && isRecord(reply.web) && Array.isArray(reply.web.results) ? reply.web.results : [];
  const target = normalName(company);
  const out: Person[] = [];
  for (const r of results) {
    if (!isRecord(r)) continue;
    const url = profileUrl(r.url);
    const parts = split(plain(r.title));
    const description = plain(r.description);
    if (!url || !parts || !target || out.some((p) => p.url === url)) continue;
    if (!employers(parts.headline, description).some((e) => normalName(e) === target)) continue;
    const text = `${parts.headline} · ${description}`;
    const school = schools.find((s) => hasWords(text, searchName(s))) ?? null;
    out.push({ ...parts, url, school });
    if (out.length === MAX_PEOPLE) break;
  }
  return out;
}
