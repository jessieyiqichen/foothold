import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type CareersCompany, discover, FETCHES_MAX } from "./discover";
import type { Fetcher } from "./fetch-page";

// The saved pages of Linear, Vercel, Retool and Plaid and the robots.txt files of Figma and Ramp (2026-11-30), served
// by a fake fetch so no test touches the network.
const fixture = (name: string) => readFileSync(new URL(`../fixtures/careers/${name}`, import.meta.url), "utf8");
const html = (body: string) => () => new Response(body, { headers: { "content-type": "text/html" } });
const text = (body: string, status = 200) => () => new Response(body, { status, headers: { "content-type": "text/plain" } });
const moved = (location: string) => () => new Response(null, { status: 302, headers: { location } });
const OPEN = text("User-agent: *\nDisallow: /api/\n");

function site(table: Record<string, () => Response>) {
  const calls: string[] = [];
  const f: Fetcher = async (url) => {
    calls.push(url);
    const answer = table[url];
    if (!answer) return new Response("not found", { status: 404, headers: { "content-type": "text/html" } });
    return answer();
  };
  return { f, calls };
}
const company = (website: string | null, name = "Acme"): CareersCompany => ({ name, website, domain: null, slug: null });
const run = (c: CareersCompany, f: Fetcher) => discover(c, f, "Foothold-test");

describe("discover", () => {
  it("Linear: robots.txt, the home page's Careers link, then the Ashby board on the careers page", async () => {
    const { f, calls } = site({
      "https://linear.app/robots.txt": OPEN, "https://linear.app/": html(fixture("linear-home.html")),
      "https://linear.app/careers": html(fixture("linear-careers.html")),
    });
    expect(await run(company("https://linear.app", "Linear"), f)).toEqual({
      result: { kind: "read", system: "ashby", slug: "linear", where: "careers" }, fetches: 3,
    });
    expect(calls).toEqual(["https://linear.app/robots.txt", "https://linear.app/", "https://linear.app/careers"]);
  });
  it("stops at the home page when it already links the board", async () => {
    const { f, calls } = site({ "https://vercel.com/robots.txt": OPEN, "https://vercel.com/": html(fixture("vercel-careers.html")) });
    expect(await run(company("https://vercel.com"), f)).toEqual({ result: { kind: "read", system: "greenhouse", slug: "vercel", where: "home" }, fetches: 2 });
    expect(calls).toHaveLength(2);
  });
  it("Plaid: follows /careers/ from the home page and reports no link found on a page that has none", async () => {
    const { f, calls } = site({
      "https://plaid.com/robots.txt": OPEN, "https://plaid.com/": html(fixture("plaid-home.html")), "https://plaid.com/careers/": html("<p>Open roles</p>"),
    });
    expect(await run(company("https://plaid.com"), f)).toEqual({ result: { kind: "none", reason: "no link found" }, fetches: 3 });
    expect(calls[2]).toBe("https://plaid.com/careers/");
  });
  it("takes a careers page that redirects to a board, without fetching the board's page", async () => {
    const { f, calls } = site({
      "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": html("<a href='/careers'>Careers</a>"), "https://acme.ai/careers": moved("https://jobs.lever.co/acme"),
    });
    expect(await run(company("https://acme.ai"), f)).toEqual({ result: { kind: "read", system: "lever", slug: "acme", where: "careers" }, fetches: 3 });
    expect(calls).not.toContain("https://jobs.lever.co/acme");
  });
  it("reads a website that is itself a board address with no request at all", async () => {
    const { f, calls } = site({});
    expect(await run(company("https://jobs.ashbyhq.com/acme"), f)).toEqual({ result: { kind: "read", system: "ashby", slug: "acme", where: "website" }, fetches: 0 });
    expect(calls).toEqual([]);
  });
  it("Figma: robots.txt keeps AI agents out, so nothing more is fetched", async () => {
    const { f, calls } = site({ "https://figma.com/robots.txt": text(fixture("figma-robots.txt")) });
    expect(await run(company("https://figma.com"), f)).toEqual({ result: { kind: "none", reason: "robots-ai" }, fetches: 1 });
    expect(calls).toHaveLength(1);
  });
  it("a robots.txt that shuts us out of the home page stops there; one that shuts /careers tries the next path", async () => {
    const shut = site({ "https://acme.ai/robots.txt": text("User-agent: *\nDisallow: /\n") });
    expect(await run(company("https://acme.ai"), shut.f)).toEqual({ result: { kind: "none", reason: "robots" }, fetches: 1 });
    const partly = site({
      "https://acme.ai/robots.txt": text("User-agent: *\nDisallow: /careers\n"), "https://acme.ai/": html("<p>home</p>"),
      "https://acme.ai/jobs": html("<a href='https://acme.bamboohr.com/careers'>Jobs</a>"),
    });
    expect(await run(company("https://acme.ai"), partly.f)).toEqual({ result: { kind: "read", system: "bamboohr", slug: "acme", where: "careers" }, fetches: 3 });
    expect(partly.calls).not.toContain("https://acme.ai/careers");
  });
  it("a missing robots.txt allows; one the site cannot serve means no answer", async () => {
    const missing = site({ "https://acme.ai/": html("<a href='https://jobs.gem.com/acme'>Jobs</a>") });
    expect((await run(company("https://acme.ai"), missing.f)).result).toEqual({ kind: "read", system: "gem", slug: "acme", where: "home" });
    const broken = site({ "https://acme.ai/robots.txt": text("down", 503) });
    expect(await run(company("https://acme.ai"), broken.f)).toEqual({ result: { kind: "none", reason: "no site answer" }, fetches: 1 });
  });
  it("a home page that does not answer is no site answer", async () => {
    const { f } = site({ "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": text("oops", 500) });
    expect(await run(company("https://acme.ai"), f)).toEqual({ result: { kind: "none", reason: "no site answer" }, fetches: 2 });
  });
  it("names a detection-only system without reading it, and refuses to pick among strangers' boards", async () => {
    const tailor = site({ "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": html("<a href='https://acme.teamtailor.com/jobs'>Jobs</a>") });
    expect((await run(company("https://acme.ai"), tailor.f)).result).toEqual({ kind: "unread", system: "teamtailor", slug: "acme", where: "home" });
    const portfolio = site({
      "https://acme.vc/robots.txt": OPEN, "https://acme.vc/": html("https://jobs.lever.co/one https://jobs.ashbyhq.com/two https://boards.greenhouse.io/three"),
    });
    expect((await run(company("https://acme.vc"), portfolio.f)).result).toEqual({ kind: "none", reason: "several boards" });
  });
  it("does not fetch a careers link on another subdomain, whose robots.txt it has not read", async () => {
    const { f, calls } = site({
      "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": html("<a href='https://careers.acme.ai/'>Careers</a>"),
    });
    await run(company("https://acme.ai"), f);
    expect(calls).toEqual(["https://acme.ai/robots.txt", "https://acme.ai/", "https://acme.ai/careers"]);
  });
  it("a home page that moved to another subdomain leaves no careers page it may fetch, and says so", async () => {
    const { f, calls } = site({
      "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": moved("https://app.acme.ai/"), "https://app.acme.ai/": html("<a href='/careers'>Careers</a>"),
    });
    expect(await run(company("https://acme.ai"), f)).toEqual({ result: { kind: "none", reason: "no careers page" }, fetches: 2 });
    expect(calls).toHaveLength(3); // robots.txt, the home page and its one same-site redirect
  });
  it("refuses a website that is not safe or is a denied site, before any request", async () => {
    for (const w of [null, "", "http://acme.ai", "https://www.linkedin.com/company/acme", "https://wellfound.com/company/acme", "https://10.0.0.1/"]) {
      const { f, calls } = site({});
      expect(await run(company(w), f), String(w)).toEqual({ result: { kind: "none", reason: "bad website" }, fetches: 0 });
      expect(calls).toEqual([]);
    }
  });
  it(`never makes more than ${FETCHES_MAX} page requests, whatever the site answers`, async () => {
    const { f, calls } = site({
      "https://acme.ai/robots.txt": OPEN, "https://acme.ai/": html("<a href='/careers'>Careers</a><a href='/jobs'>Jobs</a><a href='/join'>Join us</a>"),
    });
    const r = await run(company("https://acme.ai"), f);
    expect(r.fetches).toBe(FETCHES_MAX);
    expect(calls).toHaveLength(FETCHES_MAX);
  });
});
