// Whether a site's robots.txt lets the careers task fetch a path. Rules as Google reads them (RFC 9309): the group
// naming our product token (Foothold), else the * group; the longest matching rule wins, Allow on a tie; * is any
// run of characters and a final $ is the end of the path. And the project's own rule (add-source skill): a site whose
// robots.txt names Claude or another AI agent and keeps it off that path is not fetched, whatever it tells others.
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

/** Lines and rule lengths read; a longer file is read up to here (the worker reads at most 256 KB of it anyway). */
const LINES_MAX = 5000;
const PATTERN_MAX = 500;

interface Rule { allow: boolean; pattern: string }
interface Group { agents: string[]; rules: Rule[] }

function parse(text: string): Group[] {
  const groups: Group[] = [];
  let current: Group | null = null;
  let hadRule = false;
  for (const raw of text.split(/\r\n|\r|\n/).slice(0, LINES_MAX)) {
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
      if (value.length > 0) current.rules.push({ allow: key === "allow", pattern: value.slice(0, PATTERN_MAX) });
    }
  }
  return groups;
}

/** Whether a rule's pattern matches the start of the path (or all of it, with a final $). Two pointers, going back to
 *  the last * on a miss: at most pattern length times path length steps, both bounded. */
function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const p = anchored ? pattern.slice(0, -1) : pattern;
  let i = 0;
  let j = 0;
  let star = -1;
  let mark = 0;
  while (j < path.length) {
    if (i < p.length && p[i] !== "*" && p[i] === path[j]) { i++; j++; continue; }
    if (i < p.length && p[i] === "*") { star = i++; mark = j; continue; }
    if (i === p.length && !anchored) return true; // the whole pattern matched a prefix
    if (star < 0) return false;
    i = star + 1;
    j = ++mark;
  }
  while (i < p.length && p[i] === "*") i++;
  return i === p.length;
}

/** The verdict of one set of rules on a path: the longest match wins, Allow on a tie, no match allows. */
function allows(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    if (!matches(r.pattern, path)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return best === null || best.allow;
}

/** What robots.txt says about fetching `path` (with its query). A missing file (null) allows everything. */
export function robotsVerdict(text: string | null, path: string): Verdict {
  if (typeof text !== "string") return "allowed";
  const groups = parse(text);
  if (groups.some((g) => g.agents.some(isAi) && !allows(g.rules, path))) return "ai";
  const ours = groups.filter((g) => g.agents.includes(OUR_TOKEN));
  const chosen = ours.length > 0 ? ours : groups.filter((g) => g.agents.includes("*"));
  return allows(chosen.flatMap((g) => g.rules), path) ? "allowed" : "disallowed";
}
