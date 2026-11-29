// The graduation window a posting asks for (user, 2026-11-29, option B): "You will graduate between Fall 2026 and
// Summer 2027", "graduating in December 2027 or spring/summer 2028", "graduating by June 2027", "December 2026
// graduates", "Class of 2027". Read by rules in the browser from the posting's text, like "What they ask for".
// Only "graduate" as a verb counts ("our graduate program", "graduate students" do not), and only the dates in the
// same clause after it (review, 2026-11-29): "Graduating May 2027, with an internship in Summer 2026" is May 2027.
// The sentence comes back word for word, so the page can mark it. Pure.

import { MONTH_WORD, monthLabel, monthOf, SEASON_WORD, SEASONS, ym, type YearMonth } from "./dates";

export interface GraduationWindow {
  /** null: open at the start ("by June 2027") */
  from: YearMonth | null;
  /** null: open at the end ("December 2027 or later") */
  to: YearMonth | null;
  /** As the page shows it: "Fall 2026 to Summer 2027", "by June 2027", "December 2027 or later", "Class of 2027" */
  label: string;
  /** The posting's sentence, word for word */
  quote: string;
}

type Found = Omit<GraduationWindow, "quote">;

/** "graduate" as a verb: graduating, graduation (date), to / will / must graduate, graduate(s) in / by / between ... */
const VERB = /\b(?:graduating|graduation|(?:to|will|must|should|you(?:'|’)ll|expect(?:ed|ing)?\s+to|plan(?:ning)?\s+to)\s+graduate|graduate[sd]?\s+(?=(?:in|by|between|from|before|no later than|during|after|within)\b))/i;
const WORD = `(?:${SEASON_WORD}|${MONTH_WORD})\\.?`;
/** One date: a season or month, or two joined by "/", "or" or a dash, then a year. Groups: words, year. */
const POINT = new RegExp(`\\b(${WORD}(?:(?:\\s*/\\s*|\\s+or\\s+|\\s*[-–]\\s*)${WORD})?)\\s*(?:of\\s+)?'?(20\\d\\d)\\b`, "gi");
const JOINER = /\s*(?:\/|\bor\b|[-–])\s*/i;
/** "December 2026 graduates": the date right before the noun is the graduation (not "Graduate Program"). */
const DATED_GRADUATES = new RegExp(`\\b((?:${WORD}\\s*(?:of\\s+)?)?'?20\\d\\d(?:\\s*[–—-]\\s*(?:${WORD}\\s*)?20\\d\\d)?)\\s+graduates\\b(?!\\s+(?:program|scheme))`, "i");
/** "recent and upcoming graduates (2025/2026)": the years in brackets right after the noun. */
const GRADUATES_YEARS = /\bgraduates?\s*\(\s*(20\d\d(?:\s*[/-]\s*20\d\d)?)\s*\)/i;
const CLASS_OF = /\bclass of\s+'?(20\d\d)\b/i;
/** "Class of 2026" names a graduation only beside school words: "Enterprise Tech 30 Class of 2026" is an award. */
const SCHOOL = /\b(?:graduat(?:e|es|ing|ion)|students?|universit(?:y|ies)|college|degree|interns?|internships?|new grads?)\b/i;
/** Where the graduation clause ends: later dates are about something else (a start date, an internship). */
const CLAUSE_END = new RegExp(`,\\s|;|\\s[–—-]\\s(?!(?:${WORD}\\s*)?'?20\\d\\d)|\\s(?:with|start(?:ing|s)?|begin(?:ning|s)?|for|and\\s+(?:a|an|the))\\b`, "i");
const BARE_YEAR = /^\D{0,25}?\b(20\d\d)(?:\s*(?:[/–—-]|\bor\b|\band\b|\bto\b)\s*(20\d\d))?\b/i;
const BY = /\b(?:by|before|no later than)\s+(?:the\s+)?(?:end\s+of\s+)?$/i;
const OR_LATER = /^\s*(?:or (?:later|after|beyond)|onwards?|and (?:later|after|beyond))\b/i;
const MONTH_ABBR = "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const SENTENCE_END = new RegExp(`(?<=[.!?;])(?<!\\b(?:${MONTH_ABBR})\\.)\\s+|\\n`);
const QUOTE_MAX = 400;

interface Point {
  start: YearMonth;
  end: YearMonth;
  label: string;
  /** Where the date starts and ends in the text it was found in */
  at: number;
  stop: number;
}

const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

/** One word as a span of months in a year, with its label. */
function spanOf(word: string, year: number): { start: YearMonth; end: YearMonth; label: string } | null {
  const season = SEASONS[word.toLowerCase()];
  if (season) return { start: ym(year, season.start), end: ym(year, season.end), label: `${season.label} ${year}` };
  const month = monthOf(word);
  return month === null ? null : { start: ym(year, month), end: ym(year, month), label: monthLabel(ym(year, month)) };
}

function pointsIn(text: string): Point[] {
  const out: Point[] = [];
  for (const m of text.matchAll(POINT)) {
    const year = Number(m[2]);
    const words = m[1].split(JOINER).map((w) => w.trim().replace(/\.$/, "")).filter(Boolean);
    const spans = words.map((w) => spanOf(w, year)).filter((s) => s !== null);
    if (spans.length === 0) continue;
    const label = spans.length === 1 ? spans[0].label : `${words.map(capital).join("/")} ${year}`;
    const at = m.index ?? 0;
    out.push({ start: Math.min(...spans.map((s) => s.start)), end: Math.max(...spans.map((s) => s.end)), label, at, stop: at + m[0].length });
  }
  return out;
}

/** The dates in a clause, as one window: "by" opens the start, "or later" the end, several make a span. */
function windowOf(clause: string): Found | null {
  const points = pointsIn(clause);
  if (points.length === 0) return yearOnly(clause);
  const first = points[0];
  const last = points.reduce((a, b) => (b.end > a.end ? b : a));
  if (points.length === 1 && BY.test(clause.slice(0, first.at))) return { from: null, to: first.end, label: `by ${first.label}` };
  if (points.length === 1 && OR_LATER.test(clause.slice(first.stop))) return { from: first.start, to: null, label: `${first.label} or later` };
  const from = Math.min(...points.map((p) => p.start));
  const startPoint = points.find((p) => p.start === from) ?? first;
  return { from, to: last.end, label: startPoint === last ? startPoint.label : `${startPoint.label} to ${last.label}` };
}

/** "graduating in 2027", "in 2027 or 2028", "by end of 2027": whole years. */
function yearOnly(clause: string): Found | null {
  const bare = BARE_YEAR.exec(clause);
  if (!bare) return null;
  const [y1, y2] = [Number(bare[1]), Number(bare[2] ?? bare[1])].sort((a, b) => a - b);
  if (BY.test(clause.slice(0, bare.index + bare[0].indexOf(bare[1])))) return { from: null, to: ym(y2, 12), label: `by ${y2}` };
  return { from: ym(y1, 1), to: ym(y2, 12), label: y1 === y2 ? `${y1}` : `${y1} to ${y2}` };
}

/** The window one sentence states, or null. */
function windowIn(sentence: string): Found | null {
  const verb = VERB.exec(sentence);
  if (verb) {
    const rest = sentence.slice(verb.index + verb[0].length);
    const end = CLAUSE_END.exec(rest);
    const found = windowOf(`${verb[0]}${end ? rest.slice(0, end.index) : rest}`);
    if (found) return found;
  }
  const dated = DATED_GRADUATES.exec(sentence);
  if (dated) return windowOf(dated[1]);
  const years = GRADUATES_YEARS.exec(sentence);
  if (years) return yearOnly(years[1]);
  const classOf = CLASS_OF.exec(sentence);
  if (classOf && SCHOOL.test(sentence.replace(CLASS_OF, ""))) {
    const y = Number(classOf[1]);
    return { from: ym(y, 1), to: ym(y, 12), label: `Class of ${y}` };
  }
  return null;
}

const MAY_STATE = /graduat|class of/i;

/** The first graduation window in a posting's text, with its sentence; null when it states none. */
export function postingWindow(text: string): GraduationWindow | null {
  if (typeof text !== "string" || !MAY_STATE.test(text)) return null;
  for (const raw of text.split(SENTENCE_END)) {
    const sentence = raw.trim().replace(/^(?:[-*•·]|\d{1,2}[.)])\s+/, "");
    if (sentence.length === 0 || sentence.length > QUOTE_MAX || !MAY_STATE.test(sentence)) continue;
    const found = windowIn(sentence);
    if (found) return { ...found, quote: sentence };
  }
  return null;
}
