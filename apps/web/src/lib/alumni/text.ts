// Text from search results and names, made comparable (review, 2026-11-29): HTML entities decoded, tags gone, and
// names matched as whole words, so "Ramp" is not "Ramping" or "Ramp Health", and "MIT" is not "Smith". Pure.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Tags out, the common entities decoded, spaces collapsed. */
export function plain(s: unknown): string {
  if (typeof s !== "string") return "";
  return s.replace(/<[^>]*>/g, "")
    .replace(/&#(\d{1,6});/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name: string) => ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\s+/g, " ").trim();
}

const LEGAL = /\s+(?:inc|llc|ltd|limited|corp|corporation|co|gmbh|plc|sa|ag)$/;

/** A company name as compared: lower case, punctuation but "&" gone, a legal suffix ("Inc.", "LLC") dropped. */
export function normalName(name: string): string {
  return plain(name).toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, " ").trim().replace(LEGAL, "").trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether `phrase` occurs in `text` as whole words (both compared through normalName). */
export function hasWords(text: string, phrase: string): boolean {
  const p = normalName(phrase);
  if (!p) return false;
  return new RegExp(`(?:^|[^\\p{L}\\p{N}&])${escape(p)}(?:$|[^\\p{L}\\p{N}&])`, "u").test(normalName(text));
}

/** Letters in a name, to refuse names too short to mean one school ("A", '""'). */
export const letterCount = (s: string): number => (s.match(/\p{L}/gu) ?? []).length;
