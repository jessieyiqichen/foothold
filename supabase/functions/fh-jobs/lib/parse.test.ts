import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ATS_ORDER, boardUrl, clean, DETAILS, parseAshby, parseBamboo, parseBambooJob, parseGem, parseGetroCompanies, parseGreenhouse, parseLever, parseRippling, parseRipplingJob,
  parseWorkable, PARSERS, pickSystems, plain, slugCandidates, TEXT_MAX, withDetail,
} from "./parse";

// Real responses saved 2026-11-10, cut to two or three rows each: Accel's Getro board, PostHog on Ashby,
// GiveDirectly on Greenhouse, Palantir on Lever. Saved 2026-11-11: Hugging Face on Workable, Rippling's own board
// (the list, and one job's detail), Gem's own board (it had one open role) and Expedock on BambooHR (list and detail).
const json = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));

describe("parseGetroCompanies", () => {
  it("reads name, domain and whether the company has open jobs", () => {
    const rows = parseGetroCompanies(json("getro-companies.json"));
    expect(rows).toHaveLength(12); // Getro returns its own page size
    expect(rows[0]).toMatchObject({ name: "100ms", domain: "100ms.live", isHiring: true });
    expect(rows[0].oneLiner).toMatch(/live-video/);
  });
  it("drops companies with no name or no usable domain", () => {
    const raw = { results: { companies: [{ name: "x" }, { domain: "x.com" }, { name: "y", domain: "not a domain" }, null] } };
    expect(parseGetroCompanies(raw)).toEqual([]);
    expect(parseGetroCompanies({})).toEqual([]);
  });
});

describe("slugCandidates", () => {
  it("tries the slug, the domain's first label and the squashed name, without repeats", () => {
    expect(slugCandidates({ slug: "posthog", domain: "posthog.com", name: "PostHog" })).toEqual(["posthog"]);
    expect(slugCandidates({ slug: null, domain: "getstream.io", name: "Stream" })).toEqual(["getstream", "stream"]);
    expect(slugCandidates({ slug: null, domain: null, name: "Charge Robotics!" })).toEqual(["chargerobotics", "charge-robotics"]);
  });
});

describe("plain", () => {
  it("unescapes Greenhouse's escaped HTML, keeps line breaks, drops tags", () => {
    expect(plain("&lt;p&gt;Hi &amp;amp; bye&lt;/p&gt;&lt;ul&gt;&lt;li&gt;2+ years&lt;/li&gt;&lt;/ul&gt;")).toBe("Hi & bye\n2+ years");
    expect(plain("a&nbsp;b &#8217;c&#x27;")).toBe("a b ’c'");
    expect(plain("a\u00a0\u00a0b \t c")).toBe("a b c"); // a raw non-breaking space, as some boards send it
  });
  it("folds any run of white space that holds a line break into one line break, and keeps the others", () => {
    expect(plain("a \r\n \u2003\n\n b")).toBe("a\nb");
    expect(plain("a\r\rb")).toBe("a\r\rb");
    expect(plain("a\u2003b  c")).toBe("a\u2003b c");
    expect(plain("\n\n  a  \n")).toBe("a");
  });
  it("strips a tag from its first < to the next >, as the tag pattern always has", () => {
    expect(plain("<a<b>c")).toBe("c");
    expect(plain("<>x")).toBe("<>x");
    expect(plain("a < b and c > d")).toBe("a d");
    expect(plain("x < y")).toBe("x < y");
  });
  it("stays linear on long runs a board could send, each about 50,000 characters, in under 100 ms", () => {
    // The old patterns took 1.7 to 5.3 s on the \r, \u2003, " \r", "<" and "< " runs; nbsp and &nbsp; were never
    // slow and stay as a check that they do not become so.
    for (const s of ["\r".repeat(50000), "\u00a0".repeat(50000), "\u2003".repeat(50000), " \r".repeat(25000),
      "<".repeat(50000), "< ".repeat(25000), "&nbsp;".repeat(8000)]) {
      const t0 = performance.now();
      plain(s);
      expect(performance.now() - t0).toBeLessThan(100);
    }
  });
});

describe("the three job boards", () => {
  it("parses Ashby", () => {
    const jobs = parseAshby(json("ashby.json"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ id: expect.any(String), title: expect.any(String) });
    expect(jobs[0].url).toMatch(/^https:\/\/jobs\.ashbyhq\.com\/posthog\//i);
    expect(jobs[0].text.length).toBeGreaterThan(100);
    expect(jobs[0].postedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });
  it("parses Greenhouse and turns its escaped HTML into text", () => {
    const jobs = parseGreenhouse(json("greenhouse.json"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0].url).toMatch(/^https:\/\/job-boards\.greenhouse\.io\/givedirectly\//);
    expect(jobs[0].text).not.toMatch(/&lt;|<p>/);
    expect(jobs[0].location).toEqual(expect.any(String));
  });
  it("parses Lever, joining the description and its lists", () => {
    const jobs = parseLever(json("lever.json"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0].url).toMatch(/^https:\/\/jobs\.lever\.co\/palantir\//);
    expect(jobs[0].text.length).toBeGreaterThan(100);
  });
  it("drops jobs with no id, title or https link, and unlisted Ashby jobs", () => {
    expect(parseAshby({ jobs: [{ id: "1", title: "A", jobUrl: "http://x" }, { title: "B", jobUrl: "https://x" }, { id: "2", title: "C", jobUrl: "https://x", isListed: false }] })).toEqual([]);
    expect(parseGreenhouse({ jobs: [null, { id: 1 }] })).toEqual([]);
    expect(parseLever({ not: "a list" })).toEqual([]);
  });
  it("falls back to the title when a job has no description, and cuts long text", () => {
    const [job] = parseAshby({ jobs: [{ id: "1", title: "Analyst", jobUrl: "https://x.io/1" }] });
    expect(job.text).toBe("Analyst");
    const [long] = parseAshby({ jobs: [{ id: "1", title: "A", jobUrl: "https://x.io/1", descriptionPlain: "x".repeat(TEXT_MAX + 50) }] });
    expect(long.text).toHaveLength(TEXT_MAX);
  });
  it("removes characters the database refuses, including half an emoji left by the cut", () => {
    expect(clean("a\u0000b")).toBe("ab");
    expect(clean("ok \uD83D")).toBe("ok ");
    expect(clean("fine \uD83D\uDE00")).toBe("fine \uD83D\uDE00");
    const [job] = parseAshby({ jobs: [{ id: "1", title: "A", jobUrl: "https://x.io/1", descriptionPlain: "x".repeat(TEXT_MAX - 1) + "\uD83D\uDE00" }] });
    expect(job.text).toHaveLength(TEXT_MAX - 1);
    expect(() => JSON.parse(JSON.stringify(job.text))).not.toThrow();
  });
  it("builds each board's public address", () => {
    expect(boardUrl("ashby", "acme")).toBe("https://api.ashbyhq.com/posting-api/job-board/acme");
    expect(boardUrl("greenhouse", "acme")).toContain("/boards/acme/jobs?content=true");
    expect(boardUrl("lever", "acme")).toBe("https://api.lever.co/v0/postings/acme?mode=json");
  });
});

describe("Workable, Rippling and Gem", () => {
  it("parses Workable: the shortcode is the id, the place is city, region and country", () => {
    const jobs = parseWorkable(json("workable.json"));
    expect(jobs).toHaveLength(2);
    expect(jobs[0]).toMatchObject({ id: "81B46579FE", location: "Paris, Île-de-France, France" });
    expect(jobs[0].url).toBe("https://apply.workable.com/j/81B46579FE");
    expect(jobs[0].text).toMatch(/Hugging Face/);
    expect(jobs[0].text).not.toMatch(/<p>/);
    expect(jobs[0].postedAt).toMatch(/^2026-05-29T/);
  });
  it("says Remote for a Workable job with no place that allows remote work", () => {
    const [job] = parseWorkable({ jobs: [{ shortcode: "A1", title: "Engineer", url: "https://apply.workable.com/j/A1", telecommuting: true, city: "" }] });
    expect(job.location).toBe("Remote");
  });
  it("parses Rippling's list, which carries no description: the text is the title until the detail is read", () => {
    const jobs = parseRippling(json("rippling.json"));
    expect(jobs).toHaveLength(3);
    expect(jobs[0]).toMatchObject({ id: "ef0b7266-678c-4a23-a439-1a5e7362b604", title: "Account Executive, Broker Channel (Arkansas)", location: "AR" });
    expect(jobs[0].text).toBe(jobs[0].title);
    expect(jobs[0].url).toMatch(/^https:\/\/ats\.rippling\.com\/rippling\/jobs\//);
  });
  it("keeps one row for a Rippling job listed once per location", () => {
    const row = { uuid: "u1", name: "Engineer", url: "https://ats.rippling.com/acme/jobs/u1" };
    const jobs = parseRippling([{ ...row, workLocation: { label: "Austin, TX" } }, { ...row, workLocation: { label: "Remote" } }]);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].location).toBe("Austin, TX; Remote");
  });
  it("reads a Rippling job's detail: the role first, then the company, as text, with the date", () => {
    const detail = parseRipplingJob(json("rippling-job.json"));
    expect(detail.text).toMatch(/Rippling/);
    expect(detail.text).not.toMatch(/<p|style=/);
    expect(detail.postedAt).toMatch(/^2026-10-06T/);
    expect(parseRipplingJob(null)).toEqual({ text: null, postedAt: null });
    expect(parseRipplingJob({ description: "not an object", createdOn: 5n })).toEqual({ text: null, postedAt: null });
    expect(parseRipplingJob({ description: { role: 7, company: null } })).toEqual({ text: null, postedAt: null });
  });
  it("parses Gem, taking its plain text", () => {
    const jobs = parseGem(json("gem.json"));
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ title: "Engineering Manager (AI Products)", location: "San Francisco, United States" });
    expect(jobs[0].url).toMatch(/^https:\/\/jobs\.gem\.com\/gem\//);
    expect(jobs[0].text).toMatch(/^Role Details/);
    expect(jobs[0].postedAt).toMatch(/^2026-03-05T/);
  });
  it("falls back to Gem's HTML when the plain text is missing", () => {
    const [job] = parseGem([{ id: "g1", title: "Analyst", absolute_url: "https://jobs.gem.com/acme/g1", content: "<p>Two &amp; three</p>" }]);
    expect(job.text).toBe("Two & three");
  });
  it("parses BambooHR's list, which has no link and no description: the link is built from the board name and the id", () => {
    const jobs = parseBamboo(json("bamboohr.json"), "expedock");
    expect(jobs).toHaveLength(3);
    expect(jobs[0]).toMatchObject({ id: "108", title: "Pricing & Quotation Specialist (Pooling: Future Opportunities)", location: "Philippines" });
    expect(jobs[0].url).toBe("https://expedock.bamboohr.com/careers/108");
    expect(jobs[0].text).toBe(jobs[0].title);
  });
  it("drops a BambooHR row whose id could change the link, or a board name that is not a host label", () => {
    const row = { jobOpeningName: "Engineer", location: { city: "Austin", state: "Texas" } };
    expect(parseBamboo({ result: [{ ...row, id: "1/../x" }, { ...row, id: "9?a=b" }, { ...row, id: "" }] }, "acme")).toEqual([]);
    expect(parseBamboo({ result: [{ ...row, id: "7" }] }, "evil.example/x")).toEqual([]);
    expect(parseBamboo({ result: [{ ...row, id: 7 }] }, "acme")[0]).toMatchObject({ id: "7", location: "Austin, Texas", url: "https://acme.bamboohr.com/careers/7" });
  });
  it("reads a BambooHR job's detail as text, with the date", () => {
    const detail = parseBambooJob(json("bamboohr-job.json"));
    expect(detail.text).toMatch(/talent pool posting/);
    expect(detail.text).not.toMatch(/<p|<span/);
    expect(detail.postedAt).toMatch(/^2026-02-19T/);
    expect(parseBambooJob(null)).toEqual({ text: null, postedAt: null });
    expect(parseBambooJob({ result: { jobOpening: { description: 5, datePosted: {} } } })).toEqual({ text: null, postedAt: null });
  });
  it("drops rows with no id, no title, no https link, a wrong type or null, and never throws on another shape", () => {
    const bad = [
      null, 7, "row", [],
      { title: "No id", url: "https://x.io/1", absolute_url: "https://x.io/1" },
      { shortcode: "A", uuid: "A", id: "A", url: "https://x.io/1", absolute_url: "https://x.io/1" },
      { shortcode: "B", uuid: "B", id: "B", title: "No link", name: "No link" },
      { shortcode: "C", uuid: "C", id: "C", title: "Not https", name: "Not https", url: "http://x.io/1", absolute_url: "http://x.io/1" },
      { shortcode: { a: 1 }, uuid: ["u"], id: { a: 1 }, title: 5, name: 5, url: 9, absolute_url: 9 },
    ];
    expect(parseWorkable({ jobs: bad })).toEqual([]);
    expect(parseRippling(bad)).toEqual([]);
    expect(parseGem(bad)).toEqual([]);
    expect(parseBamboo({ result: bad }, "acme")).toEqual([]);
    for (const shape of [null, undefined, "Not Found", 404, {}, { jobs: "none" }, { error_code: "RESOURCE_NOT_FOUND" }]) {
      expect(parseWorkable(shape)).toEqual([]);
      expect(parseRippling(shape)).toEqual([]);
      expect(parseGem(shape)).toEqual([]);
      expect(parseBamboo(shape, "acme")).toEqual([]);
    }
  });
  it("builds each new board's public address and has a parser for every system", () => {
    expect(boardUrl("workable", "acme")).toBe("https://apply.workable.com/api/v1/widget/accounts/acme?details=true");
    expect(boardUrl("rippling", "acme")).toBe("https://api.rippling.com/platform/api/ats/v1/board/acme/jobs");
    expect(boardUrl("gem", "acme")).toBe("https://api.gem.com/job_board/v0/acme/job_posts/");
    expect(boardUrl("bamboohr", "acme")).toBe("https://acme.bamboohr.com/careers/list");
    expect(DETAILS.rippling?.url("acme", "u-1")).toBe("https://api.rippling.com/platform/api/ats/v1/board/acme/jobs/u-1");
    expect(DETAILS.bamboohr?.url("acme", "108")).toBe("https://acme.bamboohr.com/careers/108/detail");
    expect(Object.keys(PARSERS).sort()).toEqual(["ashby", "bamboohr", "gem", "greenhouse", "lever", "rippling", "workable"]);
  });
});

describe("which systems a run tries", () => {
  it("tries six by default, the three first ones first, and Workable only when asked", () => {
    expect(ATS_ORDER).toEqual(["ashby", "greenhouse", "lever", "gem", "rippling", "bamboohr"]);
    expect(pickSystems(undefined)).toEqual(ATS_ORDER);
    expect(pickSystems(null)).toEqual(ATS_ORDER);
  });
  it("keeps only known names from a request, in the usual order, without repeats", () => {
    expect(pickSystems(["workable", "gem", "gem", "nope", 7, null])).toEqual(["gem", "workable"]);
    expect(pickSystems(["workable"])).toEqual(["workable"]);
  });
  it("falls back to the six when the request names none it knows", () => {
    expect(pickSystems(["nope"])).toEqual(ATS_ORDER);
    expect(pickSystems("workable")).toEqual(ATS_ORDER);
    expect(pickSystems([])).toEqual(ATS_ORDER);
  });
});

describe("withDetail", () => {
  const job = { id: "u1", title: "Engineer", location: null, text: "Engineer", url: "https://x.io/u1", postedAt: null };
  it("returns a new job with the detail's text and date, leaving the first untouched", () => {
    const filled = withDetail(job, { text: "Build things", postedAt: "2026-10-06T23:36:07.947Z" });
    expect(filled).toMatchObject({ id: "u1", text: "Build things", postedAt: "2026-10-06T23:36:07.947Z" });
    expect(job.text).toBe("Engineer");
  });
  it("keeps what the job had when the detail is empty", () => {
    expect(withDetail(job, { text: null, postedAt: null })).toEqual(job);
  });
});

describe("the deployed files", () => {
  // A deploy made by pasting the source turned a literal non-breaking space in a pattern into a plain space, twice.
  // Every file the Edge Function runs is kept ASCII, so a pasted deploy cannot change it; write \u escapes instead.
  it("are ASCII only", () => {
    const dir = new URL("../", import.meta.url);
    const files = [...readdirSync(dir), ...readdirSync(new URL("lib/", dir)).map((f) => `lib/${f}`)]
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const bad = [...readFileSync(new URL(f, dir), "utf8")].filter((c) => c.codePointAt(0)! > 127);
      expect({ file: f, bad }).toEqual({ file: f, bad: [] });
    }
  });
});
