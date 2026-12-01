// Whether a company's host name resolves only to public addresses, checked before each request the careers task makes
// (review, 2026-11-30): a website from a list could name a host that resolves into the worker's own network. Fails
// closed: no resolver, a resolver that throws, or an address it cannot read all refuse the site. The resolver is passed
// in (Deno.resolveDns in index.ts), so this runs under vitest.
// Known gap: fetch resolves the name again, so a host that answers differently the second time (DNS rebinding) is not
// caught here; the runtime's own network rules are the only guard against that.
// No Deno or Node imports.

export type Lookup = (host: string) => Promise<string[]>;
export type HostCheck = "ok" | "private address" | "dns-unchecked";

/** IPv4 ranges never fetched: [first octets as a number, prefix length]. */
const V4_BLOCKED: [number, number][] = [
  [0x00000000, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8], [0xa9fe0000, 16], [0xac100000, 12],
  [0xc0000000, 24], [0xc0000200, 24], [0xc0a80000, 16], [0xc6120000, 15], [0xc6336400, 24], [0xcb007100, 24],
  [0xe0000000, 4], [0xf0000000, 4],
];

function v4Number(ip: string): number | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const bytes = m.slice(1).map(Number);
  return bytes.every((b) => b <= 255) ? ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0 : null;
}

const v4Blocked = (n: number) =>
  V4_BLOCKED.some(([base, bits]) => (n >>> (32 - bits)) === (base >>> (32 - bits)));

/** An IPv6 address as eight 16-bit groups, or null. A trailing dotted IPv4 becomes the last two groups. */
function v6Groups(raw: string): number[] | null {
  let s = raw.toLowerCase().replace(/%.*$/, "");
  const last = s.lastIndexOf(":");
  if (s.slice(last + 1).includes(".")) {
    const n = v4Number(s.slice(last + 1));
    if (n === null) return null;
    s = `${s.slice(0, last + 1)}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const read = (part: string) => (part === "" ? [] : part.split(":"));
  const head = read(halves[0]);
  const tail = halves.length === 2 ? read(halves[1]) : [];
  if (![...head, ...tail].every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  return [...head, ...Array(fill).fill("0"), ...tail].map((g) => parseInt(g, 16));
}

const v4In = (hi: number, lo: number) => v4Blocked(((hi << 16) | lo) >>> 0);

function v6Blocked(g: number[]): boolean {
  const zeros = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
  if (zeros(0, 5) && g[5] === 0xffff) return v4In(g[6], g[7]); // ::ffff:a.b.c.d
  if (zeros(0, 6)) return v4In(g[6], g[7]); // ::, ::1 and ::a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return zeros(2, 6) ? v4In(g[6], g[7]) : true; // NAT64, and its local-use /48
  if (g[0] >>> 13 !== 1) return true; // outside 2000::/3: ULA, link-local, multicast, reserved
  if (g[0] === 0x2002) return v4In(g[1], g[2]); // 6to4
  if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8 || (g[1] === 2 && g[2] === 0))) return true; // Teredo, docs, benchmarks
  return false;
}

/** True for any address the worker must not reach, and for anything that is not an address. */
export function isPrivateIp(ip: string): boolean {
  if (typeof ip !== "string") return true;
  const v4 = v4Number(ip);
  if (v4 !== null) return v4Blocked(v4);
  const v6 = ip.includes(":") ? v6Groups(ip) : null;
  return v6 === null ? true : v6Blocked(v6);
}

/** A lookup from a resolver that answers one record type at a time (Deno.resolveDns). A host with only A or only AAAA
 *  records is fine; it throws when both fail or no address comes back. */
export const lookupWith = (resolve: (host: string, type: "A" | "AAAA") => Promise<string[]>): Lookup => async (host) => {
  const answers = await Promise.allSettled([resolve(host, "A"), resolve(host, "AAAA")]);
  const addresses = answers.flatMap((a) => (a.status === "fulfilled" && Array.isArray(a.value) ? a.value : []));
  if (addresses.length === 0) throw new Error(`no address for ${host}`);
  return addresses;
};

/** Checks hosts with one lookup each (cached for this checker's life: one company). */
export function hostChecker(lookup: Lookup | undefined): (host: string) => Promise<HostCheck> {
  const seen = new Map<string, Promise<HostCheck>>();
  const check = async (host: string): Promise<HostCheck> => {
    if (!lookup) return "dns-unchecked";
    try {
      const addresses = await lookup(host);
      return addresses.length > 0 && addresses.every((a) => !isPrivateIp(a)) ? "ok" : "private address";
    } catch {
      return "dns-unchecked";
    }
  };
  return (host) => {
    const key = host.toLowerCase();
    const known = seen.get(key) ?? check(key);
    seen.set(key, known);
    return known;
  };
}
