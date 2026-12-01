// Whether a site's robots.txt lets the careers task fetch a path. Rules as Google reads them (RFC 9309): the group
// naming our product token (Foothold), else the * group; the longest matching rule wins, Allow on a tie; * is any
// run of characters and a final $ is the end of the path. And the project's own rule (add-source skill): a site whose
// robots.txt names Claude or another AI agent and keeps it off that path is not fetched, whatever it tells others.
// A file is parsed once per site (parseRobots) and then asked about each path (verdictOf). A hostile file cannot
// make that slow (review, 2026-11-30): at most RULES_MAX rules that concern us (more shuts us out), patterns cut to
// PATTERN_MAX characters and STARS_MAX stars, paths checked up to PATH_MAX characters. Every cut errs towards
// "disallowed": a cut Disallow matches more, a cut Allow is dropped.
// No Deno or Node imports.

export type Verdict = "allowed" | "disallowed" | "ai";

const OUR_TOKEN = "foothold";
/** User-agent names of AI crawlers and AI training opt-outs. A name containing "claude" or "anthropic" always counts. */
const AI_AGENTS = new Set([
  "gptbot", "chatgpt-user", "oai-searchbot", "ccbot", "google-extended", "perplexitybot", "perplexity-user", "bytespider",
  "cohere-ai", "cohere-training-data-crawler", "meta-externalagent", "meta-externalfetcher", "applebot-extended",
  "ai2bot", "diffbot", "youbot", "amazonbot", "facebookbot", "omgilibot", "img2dataset", "timpibot", "mistralai-user",
]);
const isAi = (agent: string) => agent.includes("claude") || agent.includes("anthropic") || AI_AGENTS.has(agent);

const LINES_MAX = 5000;
export const RULES_MAX = 200;
export const PATTERN_MAX = 100;
export const STARS_MAX = 5;
export const PATH_MAX = 512;

/** A rule's pattern split at its stars: the first part must start the path, the others follow in order. */
interface Rule { allow: boolean; length: number; parts: string[]; anchored: boolean }
interface Group { agents: string[]; rules: Rule[] }
export interface Robots { ai: Rule[][]; ours: Rule[]; tooMany: boolean }

/** A pattern as a rule, or null for an Allow too long to keep. A Disallow is cut instead, so it matches more. */
function toRule(allow: boolean, raw: string): Rule | null {
  let p = raw.replace(/\*+/g, "*");
  let anchored = p.endsWith("$");
  if (anchored) p = p.slice(0, -1);
  const starAt = [...p].reduce<number[]>((at, ch, i) => (ch === "*" ? [...at, i] : at), []);
  const cut = Math.min(PATTERN_MAX, starAt.length > STARS_MAX ? starAt[STARS_MAX] : Infinity);
  if (p.length > cut) {
    if (allow) return null;
    p = p.slice(0, cut);
    anchored = false;
  }
  return { allow, length: p.length + (anchored ? 1 : 0), parts: p.split("*"), anchored };
}

function groupsOf(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let hadRule = false;
  for (const raw of text.split(/\r\n|\r|\n/, LINES_MAX)) {
    const line = raw.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || hadRule) {
        current = { agents: [], rules: [] };
        groups.push(current);
        hadRule = false;
      }
      current.agents.push(value.toLowerCase().split("/")[0].trim());
    } else if ((key === "allow" || key === "disallow") && current) {
      hadRule = true;
      const rule = value.length > 0 ? toRule(key === "allow", value) : null;
      if (rule && current.rules.length <= RULES_MAX) current.rules.push(rule);
    }
  }
  return groups;
}

/** The rules that concern us, read once: each AI agent's group, and ours (Foothold's, else *). */
export function parseRobots(text: string | null): Robots {
  const groups = typeof text === "string" ? groupsOf(text) : [];
  const ai = groups.filter((g) => g.agents.some(isAi)).map((g) => g.rules);
  const named = groups.filter((g) => g.agents.includes(OUR_TOKEN));
  const ours = (named.length > 0 ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const tooMany = ours.length + ai.reduce((n, r) => n + r.length, 0) > RULES_MAX;
  return { ai, ours, tooMany };
}

/** Whether a rule matches the path: its first part starts the path, each later part is found after the one before,
 *  leftmost first (enough for * alone), and with $ the last part ends the path. Each step is one indexOf. */
function matches(r: Rule, path: string): boolean {
  if (!path.startsWith(r.parts[0])) return false;
  let at = r.parts[0].length;
  const last = r.parts.length - 1;
  for (let i = 1; i <= last; i++) {
    if (r.anchored && i === last) return path.length - r.parts[i].length >= at && path.endsWith(r.parts[i]);
    const found = path.indexOf(r.parts[i], at);
    if (found < 0) return false;
    at = found + r.parts[i].length;
  }
  return !r.anchored || at === path.length;
}

/** The longest match wins, Allow on a tie; no match allows. */
function allows(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    if (!matches(r, path)) continue;
    if (!best || r.length > best.length || (r.length === best.length && r.allow)) best = r;
  }
  return best === null || best.allow;
}

/** What parsed robots.txt says about fetching `path` (with its query), checked up to PATH_MAX characters. */
export function verdictOf(robots: Robots, path: string): Verdict {
  if (robots.tooMany) return "disallowed";
  const p = path.slice(0, PATH_MAX);
  if (robots.ai.some((rules) => !allows(rules, p))) return "ai";
  return allows(robots.ours, p) ? "allowed" : "disallowed";
}

/** Parses and asks once. A missing file (null) allows everything. */
export const robotsVerdict = (text: string | null, path: string): Verdict => verdictOf(parseRobots(text), path);
