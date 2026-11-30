import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { domainOf, htmlToText, parseHeader, parseHnThread, parseYcCompanies } from "./parse";

// Real rows saved 2026-11-10: three YC companies (two hiring, one acquired) and three HN comments from the
// November 2026 "Who is hiring" thread (one with "junior welcome", one with an email, one with "new grads").
const json = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));

describe("parseYcCompanies", () => {
  const rows = parseYcCompanies(json("yc-sample.json"));

  it("keeps Active companies and drops acquired ones", () => {
    expect(rows.map((r) => r.name)).toEqual(["CircuitHub", "Rescale"]);
    expect(rows.every((r) => r.status === "Active")).toBe(true);
  });

  it("reads the fields a card needs and the domain for merging", () => {
    const [circuithub] = rows;
    expect(circuithub).toMatchObject({ source: "yc", sourceId: expect.any(String), isHiring: true, batch: "Winter 2012", teamSize: 58 });
    expect(circuithub.domain).toBe("circuithub.com");
    expect(circuithub.sourceUrl).toMatch(/^https:\/\/www\.ycombinator\.com\/companies\//);
    expect(circuithub.tags.length).toBeGreaterThan(0);
  });

  it("drops rows that are not objects or have no name or id", () => {
    expect(parseYcCompanies([null, 3, { name: "x", status: "Active" }, { id: 1, status: "Active" }])).toEqual([]);
    expect(parseYcCompanies("nope")).toEqual([]);
  });
});

describe("domainOf", () => {
  it("strips www and the path, lowercases, and refuses junk", () => {
    expect(domainOf("https://www.Example.com/about?x=1")).toBe("example.com");
    expect(domainOf("http://sub.example.org")).toBe("sub.example.org");
    expect(domainOf("localhost")).toBeNull();
    expect(domainOf(null)).toBeNull();
  });
});

describe("htmlToText", () => {
  it("turns paragraphs into lines, strips tags, decodes entities", () => {
    expect(htmlToText('A &amp; B<p>See <a href="https://x.io">x.io</a> &#x27;now&#x27;')).toBe("A & B\nSee x.io 'now'");
  });
  it("folds a run of white space that holds a line break into one line break, and keeps the others", () => {
    expect(htmlToText("a \r\n \u2003\n\n b")).toBe("a\nb");
    expect(htmlToText("a\r\rb")).toBe("a\r\rb");
    expect(htmlToText("a\u00a0\u00a0b  c")).toBe("a\u00a0\u00a0b c");
  });
  it("strips a tag from its first < to the next >", () => {
    expect(htmlToText("<a<b>c")).toBe("c");
    expect(htmlToText("<>x")).toBe("<>x");
    expect(htmlToText("a < b and c > d")).toBe("a d");
    expect(htmlToText("x < y")).toBe("x < y");
  });
  it("stays linear on long runs a comment could hold, each about 50,000 characters, in under 100 ms", () => {
    // The old patterns took 1.8 to 5.3 s on each of these.
    for (const s of ["\r".repeat(50000), "\u00a0".repeat(50000), "\u2003".repeat(50000), " \r".repeat(25000),
      "<".repeat(50000), "< ".repeat(25000)]) {
      const t0 = performance.now();
      htmlToText(s);
      expect(performance.now() - t0).toBeLessThan(100);
    }
  });
});

describe("parseHeader", () => {
  it("splits Company | Role | Place", () => {
    expect(parseHeader("Acme | Data Analyst | NYC | Full-time\nWe build...")).toEqual({
      companyName: "Acme", title: "Data Analyst", location: "NYC | Full-time",
    });
  });
  it("falls back to 'Company is hiring', 'Company - …' and 'Company (batch) - …' first lines", () => {
    expect(parseHeader("DuckDuckGo - we are looking for candidates")).toMatchObject({ companyName: "DuckDuckGo", title: null });
    expect(parseHeader("Duranta ( https://getduranta.com/ ) is hiring a computer vision engineer")).toMatchObject({ companyName: "Duranta" });
    expect(parseHeader("telli (YF F24) - customer-facing agents - is hiring in Berlin")).toMatchObject({ companyName: "telli" });
    expect(parseHeader("Rapiscan Systems and its parent company OSI are hiring for service techs.")).toMatchObject({ companyName: "Rapiscan Systems and its parent company OSI" });
  });
  it("is null when the first line is not a header", () => {
    expect(parseHeader("Just a reply saying thanks")).toBeNull();
    expect(parseHeader("Apply here: https://tally.so/r/x")).toBeNull();
    expect(parseHeader("Location: Huntington Beach, CA, USA")).toBeNull();
    expect(parseHeader("India")).toBeNull();
    expect(parseHeader("We are hiring for several roles at StudyTurtle")).toBeNull();
  });
  it("cuts the name at the first ' is hiring', dash or bracket, whatever white space surrounds it", () => {
    expect(parseHeader("Acme   is   hiring a dev")).toMatchObject({ companyName: "Acme" });
    expect(parseHeader("Acme \u2014 we build")).toMatchObject({ companyName: "Acme" });
    expect(parseHeader("Acme\t(YC W24) is hiring")).toMatchObject({ companyName: "Acme" });
    expect(parseHeader("Acme-Corp - things")).toMatchObject({ companyName: "Acme-Corp" });
    expect(parseHeader("Acme is hiringly")).toBeNull();
    expect(parseHeader("  (x) Acme")).toBeNull();
  });
  it("reads a first line of 20,000 white-space characters in under 100 ms", () => {
    for (const first of [`x${" ".repeat(20000)}y`, `x${"\r".repeat(20000)}y`, `x${"\t".repeat(20000)}y(`]) {
      const t0 = performance.now();
      parseHeader(first);
      expect(performance.now() - t0).toBeLessThan(100);
    }
  });
});

describe("parseHnThread: emails and speed", () => {
  const emails = (body: string) => parseHnThread({ id: 1, children: [{ id: 2, text: `Acme | Eng<p>${body}` }] })[0]?.emails;
  it("finds every address, lower-cased and once, as the address pattern always has", () => {
    expect(emails("Mail JOBS@Acme.IO or ops+hn@acme.io, or jobs@acme.io again.")).toEqual(["jobs@acme.io", "ops+hn@acme.io"]);
    expect(emails("a@b.co.uk-x@y.com")).toEqual(["a@b.co.uk", "-x@y.com"]);
    expect(emails("a.b-c_d%e+f@sub.acme.co")).toEqual(["a.b-c_d%e+f@sub.acme.co"]);
    expect(emails(`${"a".repeat(70)}@acme.io`)).toEqual([`${"a".repeat(70)}@acme.io`]);
    expect(emails("x@y and @acme.io and a@ and a@b.")).toEqual([]);
  });
  it("reads a comment with long runs of address characters in under 100 ms", () => {
    for (const body of ["a".repeat(50000), "a.".repeat(25000), `a@${"b".repeat(50000)}`]) {
      const t0 = performance.now();
      emails(body);
      expect(performance.now() - t0).toBeLessThan(100);
    }
  });
  it("parses a comment of 20,000 \\r between two words in under 100 ms", () => {
    const t0 = performance.now();
    parseHnThread({ id: 1, children: [{ id: 2, text: `x${"\r".repeat(20000)}y` }] });
    expect(performance.now() - t0).toBeLessThan(100);
  });
});

describe("parseHnThread", () => {
  const thread = json("hn-thread-sample.json");
  const postings = parseHnThread(thread);

  it("makes one posting per comment, linked to the thread", () => {
    expect(postings).toHaveLength(3);
    expect(postings.every((p) => p.threadId === String(thread.id) && p.source === "hn")).toBe(true);
    expect(postings[0].url).toBe(`https://news.ycombinator.com/item?id=${thread.children[0].id}`);
  });

  it("reads the company from the header and the emails from the text", () => {
    const voluntas = postings.find((p) => p.companyName === "Voluntas");
    expect(voluntas).toMatchObject({ title: "Remote", emails: ["jobs@voluntas.io"], author: "thechairman12" });
    const diffusion = postings.find((p) => p.companyName === "Diffusion");
    expect(diffusion?.emails).toEqual(["hello@diffusion.io"]);
    expect(diffusion?.text).toContain("including new grads");
  });

  it("keeps the links out of the html and the posting time", () => {
    const charly = postings.find((p) => p.companyName === "Charly");
    expect(charly?.links).toEqual(["https://hallocharly.de/en/careers/account-executive-govtech"]);
    expect(charly?.postedAt).toMatch(/^2026-11-/);
  });

  it("returns nothing for a thread without children or with junk children", () => {
    expect(parseHnThread({ id: 1 })).toEqual([]);
    expect(parseHnThread({ id: 1, children: [null, { id: 2 }, { id: 3, text: "no header here" }] })).toEqual([]);
  });
});
