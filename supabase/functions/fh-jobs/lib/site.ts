// Which addresses the careers task may fetch on a company's own site, and which link on its home page leads to its
// careers page. Only https on port 443, only a public host name (never an IP address, a local or internal name), and
// never LinkedIn, Wellfound, AngelList or Fast AI Jobs (docs/data.md: never crawled).
// No Deno or Node imports.

/** Sites never fetched, on any subdomain. Fast AI Jobs is matched on any domain that carries its name. */
const DENIED_DOMAINS = ["linkedin.com", "wellfound.com", "angel.co"];
const DENIED_NAMES = ["fastaijobs"];

/** Top-level names that never reach a public site. */
const PRIVATE_TLDS = new Set(["local", "localhost", "internal", "intranet", "lan", "home", "corp", "test", "invalid", "example", "arpa", "svc", "localdomain"]);
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** Two-label suffixes under which each registrable domain belongs to someone else: country second levels and shared
 *  hosts. A short list, not the Public Suffix List: a suffix missing here only makes two companies on it look like one
 *  site, and both are still public https sites. */
const SHARED_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp", "co.kr", "co.in", "co.il",
  "co.za", "com.br", "com.cn", "com.hk", "com.sg", "com.tw", "com.mx", "com.ar", "com.tr", "com.co", "com.my", "com.ph",
  "github.io", "gitlab.io", "vercel.app", "netlify.app", "herokuapp.com", "pages.dev", "workers.dev", "web.app",
  "firebaseapp.com", "webflow.io", "framer.website", "framer.app", "framer.ai", "notion.site", "super.site", "carrd.co",
  "wixsite.com", "myshopify.com", "azurewebsites.net", "onrender.com", "fly.dev", "replit.app", "bubbleapps.io",
  "wordpress.com", "blogspot.com", "substack.com", "squarespace.com", "typedream.app", "softr.app", "glitch.me",
]);

const bare = (host: string) => host.toLowerCase().replace(/\.$/, "");

export function deniedHost(host: string): boolean {
  const h = bare(host);
  return DENIED_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) || DENIED_NAMES.some((n) => h.split(".").some((l) => l.includes(n)));
}

function publicHost(host: string): boolean {
  const h = bare(host);
  if (h.length > 253 || h.startsWith("[") || /^[0-9.]+$/.test(h)) return false; // IPv6, IPv4 (the parser turns 0x7f000001 into one)
  const labels = h.split(".");
  const tld = labels[labels.length - 1];
  return labels.length >= 2 && labels.every((l) => LABEL.test(l)) && TLD.test(tld) && !PRIVATE_TLDS.has(tld);
}

/** The URL when it is one the careers task may fetch, else null. Never throws. */
export function safeUrl(raw: string | URL, base?: URL): URL | null {
  if (typeof raw !== "string" && !(raw instanceof URL)) return null;
  let u: URL;
  try { u = new URL(raw, base); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port !== "" && u.port !== "443")) return null;
  if (!publicHost(u.hostname) || deniedHost(u.hostname)) return null;
  return u;
}

/** Where the careers task starts: the company's website, without its query and fragment. */
/** Longest website accepted (review, 2026-11-30). */
export const WEBSITE_MAX = 2000;

export function startUrl(website: string): URL | null {
  if (typeof website !== "string" || website.length > WEBSITE_MAX) return null;
  const u = safeUrl(website);
  return u ? new URL(`${u.origin}${u.pathname}`) : null;
}

/** The registrable domain of a host: its last two labels, or three under a shared suffix (SHARED_SUFFIXES). */
export function siteKey(host: string): string {
  const labels = bare(host).split(".");
  const n = SHARED_SUFFIXES.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.slice(-n).join(".");
}

export const sameSite = (a: string, b: string): boolean => siteKey(a) === siteKey(b);

/** A path segment that names a careers page, and a host's first label that does. */
const CAREERS_SEGMENT = /^(?:careers?(?:-[a-z0-9-]+)?|jobs|join|join-us|join-the-team|join-our-team|hiring|we-are-hiring|work-with-us|open-positions|open-roles|openings|vacancies)$/i;
const CAREERS_LABEL = /^(?:careers?|jobs|join|hiring)$/i;
const CAREERS_WORDS = /\b(?:careers?|jobs|join (?:us|the team|our team)|we(?:'re| are) hiring|hiring|open (?:roles|positions)|work with us)\b/i;
/** The paths tried after the home page's own careers links, in this order. */
export const CAREERS_PATHS = ["/careers", "/jobs", "/careers/", "/company/careers"];
/** Anchors read on one page, and how far a tag or its text may run; past these a page is treated as having no more. */
const ANCHORS_MAX = 1000;
const TAG_MAX = 2000;
const TEXT_MAX = 500;

const pathSaysCareers = (u: URL) =>
  CAREERS_LABEL.test(u.hostname.split(".")[0]) || u.pathname.split("/").some((s) => CAREERS_SEGMENT.test(s));

interface Anchor { href: string; text: string }

/** Each <a> tag's href and text, in page order. Linear in the page's length: the next ">" is found once and reused. */
function anchors(html: string): Anchor[] {
  const out: Anchor[] = [];
  const open = /<a\s/gi;
  let gt = -1;
  for (let m = open.exec(html); m && out.length < ANCHORS_MAX; m = open.exec(html)) {
    if (gt < m.index) gt = html.indexOf(">", m.index);
    if (gt < 0) break; // no ">" after this tag, so none after any later one
    if (gt - m.index > TAG_MAX) continue;
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(html.slice(m.index, gt));
    if (!href) continue;
    const inner = html.slice(gt + 1, gt + 1 + TEXT_MAX);
    const end = inner.search(/<\/a\s*>/i);
    const text = (end >= 0 ? inner.slice(0, end) : "").replace(/<[^>]{0,200}>/g, " ").replace(/\s+/g, " ").trim();
    out.push({ href: (href[1] ?? href[2] ?? href[3] ?? "").replace(/&amp;/gi, "&").trim(), text });
  }
  return out;
}

/** The pages that may be the careers page, best first: the home page's links on the company's own site whose address
 *  names careers or jobs, then those whose words do, then CAREERS_PATHS. Each once, without fragments. */
export function careersCandidates(html: string, home: URL): URL[] {
  const byAddress: URL[] = [];
  const byWords: URL[] = [];
  for (const a of typeof html === "string" ? anchors(html) : []) {
    if (!a.href || a.href.startsWith("#")) continue;
    const u = safeUrl(a.href, home);
    if (!u || !sameSite(u.hostname, home.hostname)) continue;
    u.hash = "";
    if (u.href === home.href) continue;
    if (pathSaysCareers(u)) byAddress.push(u);
    else if (CAREERS_WORDS.test(a.text)) byWords.push(u);
  }
  const fixed = CAREERS_PATHS.map((p) => new URL(p, home.origin));
  const seen = new Set<string>();
  return [...byAddress, ...byWords, ...fixed].filter((u) => !seen.has(u.href) && seen.add(u.href) !== undefined);
}
