import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { careersCandidates, deniedHost, safeUrl, sameSite, siteKey, startUrl } from "./site";

// Linear's and Plaid's home pages, saved 2026-11-30 and cut to the footer that holds their Careers link.
const page = (name: string) => readFileSync(new URL(`../fixtures/careers/${name}`, import.meta.url), "utf8");

describe("deniedHost", () => {
  it("refuses LinkedIn, Wellfound, AngelList and Fast AI Jobs on any subdomain", () => {
    for (const h of ["linkedin.com", "www.linkedin.com", "uk.LinkedIn.com", "wellfound.com", "www.wellfound.com", "angel.co",
      "jobs.angel.co", "fastaijobs.com", "www.fastaijobs.com", "fastaijobs.io", "linkedin.com."]) {
      expect(deniedHost(h), h).toBe(true);
    }
  });
  it("lets other hosts through, including ones that only contain a denied name", () => {
    for (const h of ["linear.app", "notlinkedin.co", "angel.com", "wellfoundry.com", "jobs.ashbyhq.com"]) expect(deniedHost(h), h).toBe(false);
  });
});

describe("safeUrl", () => {
  it("keeps an https URL on a public host name", () => {
    expect(safeUrl("https://linear.app/careers")?.href).toBe("https://linear.app/careers");
    expect(safeUrl("https://www.brex.com:443/careers")?.href).toBe("https://www.brex.com/careers");
  });
  it("refuses http, other ports, credentials, IP addresses, local names and denied hosts", () => {
    for (const u of [
      "http://linear.app/", "ftp://linear.app/", "https://linear.app:8443/", "https://user:pw@linear.app/",
      "https://127.0.0.1/", "https://10.0.0.5/", "https://169.254.169.254/latest/meta-data/", "https://[::1]/", "https://0x7f000001/",
      "https://2130706433/", "https://localhost/", "https://db.internal/", "https://printer.local/", "https://intranet/",
      "https://metadata.google.internal/", "https://kubernetes.default.svc/", "https://a.localhost/",
      "https://www.linkedin.com/company/acme", "https://wellfound.com/company/acme/jobs", "javascript:alert(1)", "", "not a url",
    ]) expect(safeUrl(u), u).toBeNull();
  });
  it("never throws on a value that is not a string", () => {
    for (const v of [null, undefined, 3, {}]) expect(safeUrl(v as unknown as string)).toBeNull();
  });
});

describe("startUrl", () => {
  it("is the website without its query or fragment", () => {
    expect(startUrl("https://linear.app")?.href).toBe("https://linear.app/");
    expect(startUrl("https://acme.ai/en?utm_source=yc#top")?.href).toBe("https://acme.ai/en");
  });
  it("is null for a website that is not safe", () => {
    expect(startUrl("http://acme.ai")).toBeNull();
    expect(startUrl("https://www.linkedin.com/company/acme")).toBeNull();
  });
  it("is null for a website longer than 2,000 characters", () => {
    const base = "https://acme.ai/";
    expect(startUrl(base + "a".repeat(2000 - base.length))?.hostname).toBe("acme.ai");
    expect(startUrl(base + "a".repeat(2001 - base.length))).toBeNull();
  });
});

describe("siteKey and sameSite", () => {
  it("is the registrable domain: two labels, three under a known shared suffix", () => {
    expect(siteKey("www.linear.app")).toBe("linear.app");
    expect(siteKey("careers.acme.co.uk")).toBe("acme.co.uk");
    expect(siteKey("acme.github.io")).toBe("acme.github.io");
    expect(siteKey("www.acme.vercel.app")).toBe("acme.vercel.app");
    expect(siteKey("Linear.App.")).toBe("linear.app");
  });
  it("lets a site move between its own hosts, and not to another company on a shared host", () => {
    expect(sameSite("linear.app", "www.linear.app")).toBe(true);
    expect(sameSite("acme.com", "careers.acme.com")).toBe(true);
    expect(sameSite("acme.com", "acme.co")).toBe(false);
    expect(sameSite("acme.github.io", "other.github.io")).toBe(false);
    expect(sameSite("acme.co.uk", "other.co.uk")).toBe(false);
  });
});

describe("careersCandidates", () => {
  it("takes the Careers link from Linear's footer first, then the usual paths", () => {
    const home = new URL("https://linear.app/");
    expect(careersCandidates(page("linear-home.html"), home).map((u) => u.href)).toEqual([
      "https://linear.app/careers", "https://linear.app/jobs", "https://linear.app/careers/", "https://linear.app/company/careers",
    ]);
  });
  it("takes Plaid's /careers/ link and does not repeat it", () => {
    const home = new URL("https://plaid.com/");
    expect(careersCandidates(page("plaid-home.html"), home).map((u) => u.href)).toEqual([
      "https://plaid.com/careers/", "https://plaid.com/careers", "https://plaid.com/jobs", "https://plaid.com/company/careers",
    ]);
  });
  it("reads a link by its words when its path says nothing, and keeps it on the company's own site", () => {
    const html = [
      '<a href="https://www.linkedin.com/company/acme/jobs">Jobs</a>', // denied
      '<a href="https://other.com/careers">Careers</a>', // another site
      '<a href="#careers">Careers</a>', '<a href="mailto:jobs@acme.ai">Jobs</a>', '<a href="javascript:void(0)">Join us</a>',
      '<a class="x" href="/team-up">Join <b>our team</b></a>',
      '<a href=/work-with-us>Hello</a>',
      '<a href="https://careers.acme.ai/">Open roles</a>',
    ].join("");
    expect(careersCandidates(html, new URL("https://acme.ai/")).map((u) => u.href).slice(0, 3)).toEqual([
      "https://acme.ai/work-with-us", "https://careers.acme.ai/", "https://acme.ai/team-up",
    ]);
  });
  it("reads at most 1,000 links of a page", () => {
    const html = '<a href="/x">x</a>'.repeat(1000) + '<a href="/careers-late">Careers</a>';
    expect(careersCandidates(html, new URL("https://acme.ai/"))[0].href).toBe("https://acme.ai/careers");
    const early = '<a href="/x">x</a>'.repeat(999) + '<a href="/careers-late">Careers</a>';
    expect(careersCandidates(early, new URL("https://acme.ai/"))[0].href).toBe("https://acme.ai/careers-late");
  });
  it("ignores bad input and stays fast on a page of unclosed tags", () => {
    expect(careersCandidates(null as unknown as string, new URL("https://acme.ai/")).map((u) => u.href)).toEqual([
      "https://acme.ai/careers", "https://acme.ai/jobs", "https://acme.ai/careers/", "https://acme.ai/company/careers",
    ]);
    const t = Date.now();
    careersCandidates("<a href=".repeat(150_000) + "<a ".repeat(150_000), new URL("https://acme.ai/"));
    expect(Date.now() - t).toBeLessThan(1500);
  });
});
