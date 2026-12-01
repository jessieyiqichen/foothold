// Text from postings goes to someone else's agent: no way to reach a person may ride along. The public functions take
// out plain email addresses; this also takes out written-out ones ("jane [at] acme dot com"), phone numbers and links
// inside free text (security review, 2026-12-01: a Hacker News company name is a person's free text). Links that are
// fields of their own (apply_url, website) are not passed through here. Pure.
import { ADDRESS_OR_LINK, PHONE } from "../drafts/verify";

const all = (re: RegExp) => new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
const LINKS = all(ADDRESS_OR_LINK);
const PHONES = all(PHONE);
/** "jane [at] acme dot com", "jane(at)acme.io", "jane at acme dot ai". */
const SPELLED_EMAIL = /[\w.+-]+\s*[[(<{]?\s*(?:at|@)\s*[\])>}]?\s*[\w-]+(?:\s*[[(<{]?\s*(?:dot|\.)\s*[\])>}]?\s*[\w-]+)*\s*[[(<{]?\s*(?:dot|\.)\s*[\])>}]?\s*(?:com|io|ai|co|org|net|dev|app|edu|me|us|uk)\b/gi;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

/** Free text with contacts and control characters out; null stays null. */
export function scrub(text: string): string;
export function scrub(text: string | null): string | null;
export function scrub(text: string | null): string | null {
  if (text === null) return null;
  return text.replace(CONTROL, " ").replace(SPELLED_EMAIL, "").replace(LINKS, "").replace(PHONES, "").replace(/[ \t]{2,}/g, " ").trim();
}

/** A posting's text for an agent: scrubbed, angle brackets out so it cannot close its fence, then fenced. */
export const fencedPosting = (text: string, max: number): string =>
  `<posting>\n${scrub(text).replace(/[<>]/g, " ").slice(0, max)}\n</posting>`;

/** A title or name in a one-line summary: scrubbed, on one line, capped. */
export const oneLine = (text: string, max = 160): string => scrub(text).replace(/\s+/g, " ").slice(0, max);
