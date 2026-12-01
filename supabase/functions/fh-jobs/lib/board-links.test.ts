import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { boardFromUrl, boardsInHtml, chooseBoard, likeExactly, namedLike, READ_SYSTEMS } from "./board-links";
import { ATS_ORDER } from "./parse";

// Pages saved 2026-11-30 with the worker's User-Agent, after reading each site's robots.txt, cut to a few rows:
// Linear's careers page (Ashby links inside the page's JSON), Vercel's (Greenhouse, with app4.greenhouse.io opt-out
// links that are not a board), Retool's (Gem).
const page = (name: string) => readFileSync(new URL(`../fixtures/careers/${name}`, import.meta.url), "utf8");

describe("boardFromUrl: the six systems the worker reads", () => {
  const cases: [string, string, string][] = [
    ["https://jobs.ashbyhq.com/linear/6dd5500a-4bd4-4f57-ba09-7b07acefecf4", "ashby", "linear"],
    ["https://jobs.ashbyhq.com/linear/6dd5500a-4bd4-4f57-ba09-7b07acefecf4/application", "ashby", "linear"],
    ["https://jobs.ashbyhq.com/Lilac", "ashby", "Lilac"],
    ["https://jobs.ashbyhq.com/posthog/embed?version=2", "ashby", "posthog"],
    ["https://api.ashbyhq.com/posting-api/job-board/ramp?includeCompensation=true", "ashby", "ramp"],
    ["https://boards.greenhouse.io/givedirectly", "greenhouse", "givedirectly"],
    ["https://boards.greenhouse.io/givedirectly/jobs/4567890", "greenhouse", "givedirectly"],
    ["https://job-boards.greenhouse.io/vercel/jobs/6231864004", "greenhouse", "vercel"],
    ["https://job-boards.eu.greenhouse.io/wayve/jobs/123", "greenhouse", "wayve"],
    ["https://boards.greenhouse.io/embed/job_board?for=brex&b=https%3A%2F%2Fwww.brex.com%2Fcareers", "greenhouse", "brex"],
    ["https://boards.greenhouse.io/embed/job_board/js?for=figma", "greenhouse", "figma"],
    ["https://job-boards.greenhouse.io/embed/job_app?for=anthropic&token=4020350008", "greenhouse", "anthropic"],
    ["https://boards-api.greenhouse.io/v1/boards/stripe/jobs?content=true", "greenhouse", "stripe"],
    ["https://jobs.lever.co/palantir", "lever", "palantir"],
    ["https://jobs.lever.co/palantir/3c4f5a1b-8f7e-4e0a-9d1e-1b2c3d4e5f60/apply", "lever", "palantir"],
    ["https://jobs.eu.lever.co/spotify", "lever", "spotify"],
    ["https://api.lever.co/v0/postings/plaid?mode=json", "lever", "plaid"],
    ["https://jobs.gem.com/retool/4003629005", "gem", "retool"],
    ["https://api.gem.com/job_board/v0/retool/job_posts/", "gem", "retool"],
    ["https://ats.rippling.com/rippling/jobs", "rippling", "rippling"],
    ["https://ats.rippling.com/en-GB/acme-corp/jobs/7f1e", "rippling", "acme-corp"],
    ["https://api.rippling.com/platform/api/ats/v1/board/acme/jobs", "rippling", "acme"],
    ["https://expedock.bamboohr.com/careers", "bamboohr", "expedock"],
    ["https://Expedock.BambooHR.com/careers/42", "bamboohr", "expedock"],
    ["https://apply.workable.com/huggingface/", "workable", "huggingface"],
    ["https://apply.workable.com/huggingface/j/1A2B3C4D5E/", "workable", "huggingface"],
    ["https://apply.workable.com/api/v1/widget/accounts/huggingface?details=true", "workable", "huggingface"],
  ];
  it.each(cases)("%s is %s / %s", (url, system, slug) => {
    expect(boardFromUrl(url)).toEqual({ system, slug });
  });
});

describe("boardFromUrl: systems detected but not read yet", () => {
  const cases: [string, string, string][] = [
    ["https://jobs.smartrecruiters.com/Visa", "smartrecruiters", "Visa"],
    ["https://careers.smartrecruiters.com/BoschGroup/students", "smartrecruiters", "BoschGroup"],
    ["https://acme.teamtailor.com/jobs", "teamtailor", "acme"],
    ["https://career.teamtailor.com/jobs/123-x", "teamtailor", "career"],
    ["https://acme.recruitee.com/o/engineer", "recruitee", "acme"],
    ["https://acme.jobs.personio.de/job/123", "personio", "acme"],
    ["https://acme-gmbh.jobs.personio.com/", "personio", "acme-gmbh"],
    ["https://acme.breezy.hr/p/abc-engineer", "breezy", "acme"],
    ["https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite", "workday", "nvidia"],
  ];
  it.each(cases)("%s is %s / %s", (url, system, slug) => {
    expect(boardFromUrl(url)).toEqual({ system, slug });
  });
});

describe("boardFromUrl: not a board", () => {
  const urls = [
    "http://app4.greenhouse.io/ai_opt_out_request/job_post/6231864004/ai_opt_out", // a Greenhouse app page, and http
    "http://jobs.lever.co/palantir", // http is never kept
    "https://www.greenhouse.io/careers", // the vendor's own site
    "https://boards.greenhouse.io/", "https://boards.greenhouse.io/embed/job_board", // no board name
    "https://jobs.ashbyhq.com/", "https://jobs.lever.co",
    "https://www.bamboohr.com/careers", "https://api.bamboohr.com/x", "https://help.bamboohr.com/",
    "https://www.workable.com/", "https://jobs.workable.com/search", "https://apply.workable.com/j/1A2B3C4D5E",
    "https://www.teamtailor.com/en/", "https://app.recruitee.com/", "https://www.breezy.hr/", "https://www.myworkdayjobs.com/",
    "https://jobs.ashbyhq.com/a%2Fb", "https://jobs.ashbyhq.com/..", "https://jobs.ashbyhq.com/bad%20name",
    // reserved path words are not board names (review 2026-11-30)
    "https://jobs.ashbyhq.com/embed", "https://jobs.ashbyhq.com/api/x", "https://jobs.lever.co/jobs", "https://jobs.lever.co/Careers",
    "https://boards.greenhouse.io/job-boards", "https://boards.greenhouse.io/embed/job_board?for=embed", "https://jobs.gem.com/job_board",
    "https://ats.rippling.com/jobs", "https://apply.workable.com/apply/", "https://jobs.smartrecruiters.com/search",
    "https://jobs.lever.co/" + "x".repeat(120),
    "https://jobs.ashbyhq.com.evil.example/linear", "https://evil.example/jobs.ashbyhq.com/linear",
    "https://user:pw@jobs.lever.co/palantir", "https://jobs.lever.co:8443/palantir",
    "not a url", "", "//jobs.lever.co/palantir",
  ];
  it.each(urls)("%s", (url) => {
    expect(boardFromUrl(url)).toBeNull();
  });
  it("never throws on a value that is not a string", () => {
    for (const v of [null, undefined, 42, {}, []]) expect(boardFromUrl(v as unknown as string)).toBeNull();
  });
});

describe("READ_SYSTEMS", () => {
  it("is the six systems board discovery reads, plus Workable, which the guessing loop leaves out", () => {
    expect([...READ_SYSTEMS].sort()).toEqual([...ATS_ORDER, "workable"].sort());
    expect(ATS_ORDER).not.toContain("workable");
  });
});

describe("boardsInHtml", () => {
  it("finds Linear's Ashby board in the JSON of its careers page, counted once per link", () => {
    expect(boardsInHtml(page("linear-careers.html"))).toEqual([{ system: "ashby", slug: "linear", count: 3 }]);
  });
  it("finds Vercel's Greenhouse board and not the app4 opt-out links", () => {
    expect(boardsInHtml(page("vercel-careers.html"))).toEqual([{ system: "greenhouse", slug: "vercel", count: 2 }]);
  });
  it("finds Retool's Gem board", () => {
    expect(boardsInHtml(page("retool-careers.html"))).toEqual([{ system: "gem", slug: "retool", count: 2 }]);
  });
  it("reads href and src attributes, protocol-relative links, entity-escaped and JSON-escaped ones", () => {
    const html = [
      '<iframe src="https://boards.greenhouse.io/embed/job_board?for=acme&amp;b=x"></iframe>',
      '<script src="//boards.greenhouse.io/embed/job_board/js?for=acme"></script>',
      '{"url":"https:\\/\\/jobs.lever.co\\/acme\\/123"}',
      "<a href='https://jobs.lever.co/acme'>Jobs</a>",
    ].join("\n");
    expect(boardsInHtml(html)).toEqual([{ system: "greenhouse", slug: "acme", count: 2 }, { system: "lever", slug: "acme", count: 2 }]);
  });
  it("groups the same board written in different cases, keeping the first spelling", () => {
    const html = "https://jobs.ashbyhq.com/Acme https://jobs.ashbyhq.com/acme/1 https://jobs.ashbyhq.com/acme/2";
    expect(boardsInHtml(html)).toEqual([{ system: "ashby", slug: "Acme", count: 3 }]);
  });
  it("finds nothing on a page with no board link, and nothing in a value that is not a string", () => {
    expect(boardsInHtml(page("linear-home.html"))).toEqual([]);
    expect(boardsInHtml(null as unknown as string)).toEqual([]);
  });
  it("takes linear time on hostile input", () => {
    const hostile = "//".repeat(200_000) + "https://" + "a.".repeat(200_000);
    const t = Date.now();
    boardsInHtml(hostile);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

describe("namedLike (second review, 2026-11-30)", () => {
  const like = (name: string, slug: string) => namedLike(slug, { name, domain: null, slug: null });
  it("rejects the reviewer's four wrong boards", () => {
    expect(like("Linear", "linearb")).toBe(false);
    expect(like("Scale AI", "scale")).toBe(false);
    expect(like("Open Co", "openai")).toBe(false);
    expect(like("Labelbox", "lab")).toBe(false);
  });
  it("takes the true ones", () => {
    expect(like("Linear", "linear")).toBe(true);
    expect(like("Notion", "notionhq")).toBe(true);
    expect(like("Ramp", "ramp")).toBe(true);
    expect(like("Mercury", "mercury")).toBe(true);
  });
  it("allows one prefix and/or one suffix from fixed lists, and nothing else around the name", () => {
    for (const s of ["getacme", "joinacme", "tryacme", "useacme", "withacme", "heyacme", "acme-ai", "AcmeHQ", "acmelabs", "acme_jobs",
      "acmecareers", "acmeteam", "acmeio", "acmetech", "acmehealth", "acmebio", "acmeapp", "useacmehq"]) expect(like("Acme", s), s).toBe(true);
    for (const s of ["acmerobotics", "myacme", "acmeai2", "getgetacme", "acmehqhq", "acm", "cme", "xacme", "acmex"]) expect(like("Acme", s), s).toBe(false);
  });
  it("drops legal suffixes on both sides, and a name that had one may not swap it for another suffix", () => {
    expect(like("Acme, Inc.", "acme")).toBe(true);
    expect(like("Acme LLC", "acme-llc")).toBe(true);
    expect(like("Acme Corp", "getacme")).toBe(true);
    expect(like("Acme Ltd", "acmehq")).toBe(false);
    expect(like("Scale AI", "scaleai")).toBe(true);
  });
  it("counts a legal suffix kept joined as the same name (third review)", () => {
    expect(like("Open Co", "openco")).toBe(true);
    expect(like("Acme Inc", "acmeinc")).toBe(true);
    expect(like("Acme Inc", "acme-inc")).toBe(true);
    expect(like("Open Co", "openai")).toBe(false);
  });
  it("folds accents before comparing (third review)", () => {
    expect(like("Café", "cafe")).toBe(true);
    expect(like("Pléo", "pleo")).toBe(true);
    expect(like("Zoë Health", "zoehealth")).toBe(true);
  });
  it("takes a two-letter name only exactly or with a prefix, never with a suffix (third review)", () => {
    expect(like("Ro", "ro")).toBe(true);
    expect(like("Ro", "getro")).toBe(true);
    expect(like("Ro", "joinro")).toBe(true);
    for (const s of ["roai", "rohq", "rohealth", "getroai", "rob"]) expect(like("Ro", s), s).toBe(false);
  });
  it("takes the name with a board number of one to three digits (podium81, 2026-11-30 dry run)", () => {
    expect(like("Podium", "podium81")).toBe(true);
    for (const s of ["podium1234", "podiumai2", "getpodium81x", "pod81"]) expect(like("Podium", s), s).toBe(false);
    expect(like("Ro", "ro2")).toBe(false);
    expect(like("Open Co", "open2")).toBe(false);
    expect(like("Acme Inc", "acme2")).toBe(false);
    expect(like("Acme 2", "acme21")).toBe(false);
  });
  it("takes the name inside a bracket only when it starts with the name outside (review: parents, places, batches)", () => {
    expect(like("Shape (ShapeScale)", "shapescale")).toBe(true);
    expect(like("Shape (ShapeScale)", "shape")).toBe(true);
    expect(like("Shape (ShapeScale)", "scale")).toBe(false);
    expect(like("Clad (YC W23)", "clad")).toBe(true);
    for (const [n, s] of [["Clad (YC W23)", "ycw23"], ["Clad (S21)", "s21"], ["Instagram (Meta)", "meta"], ["Copilot (GitHub)", "github"],
      ["Acme (AI)", "ai"], ["Acme (AI)", "getai"], ["Acme (US)", "us"], ["Acme (Remote)", "remote"], ["Acme (Health)", "healthhq"],
      ["Acme (Y Combinator)", "ycombinator"], ["Acme (X25)", "x25"], ["Acme (Summer 2024)", "summer2024"]]) expect(like(n, s), `${n} ${s}`).toBe(false);
  });
  it("takes an uncommon first word with the short form of a last word Technology or Laboratories, in three words or more", () => {
    expect(like("Bloom Institute of Technology", "BloomTech")).toBe(true);
    expect(like("Acme Research Laboratories", "acmelabs")).toBe(true);
    for (const [n, s] of [["Bloom Institute of Technology", "bloom"], ["Bloom Institute of Technology", "institutetech"],
      ["Go Institute of Technology", "gotech"], ["Bloom Institute of Design", "bloomtech"], ["Global Technologies", "globaltech"],
      ["New Age Technologies", "newtech"], ["United Laboratories", "unitedlabs"], ["The Boring Technology", "thetech"],
      ["Bloom Technology", "bloomtech"]]) expect(like(n, s), `${n} ${s}`).toBe(false);
  });
  it("never takes a name shorter than two characters, or a board name that is only part of it", () => {
    expect(like("A", "a")).toBe(false);
    expect(like("", "acme")).toBe(false);
    expect(like("Acme Robotics", "acme")).toBe(false);
  });
});

describe("chooseBoard", () => {
  const company = { name: "Acme", domain: "acme.ai", slug: "acme" };
  it("takes the one board the worker reads when it is named like the company", () => {
    expect(chooseBoard([{ system: "lever", slug: "acmehq", count: 1 }], company)).toEqual({ kind: "read", system: "lever", slug: "acmehq" });
    expect(chooseBoard([{ system: "ashby", slug: "Acme", count: 1 }], company)).toEqual({ kind: "read", system: "ashby", slug: "Acme" });
  });
  it("never takes a board not named like the company, even the only one: it is named for a person to look at", () => {
    expect(chooseBoard([{ system: "greenhouse", slug: "stripe", count: 4 }], company)).toEqual({ kind: "unnamed", system: "greenhouse", slug: "stripe" });
    const strangers = [{ system: "greenhouse" as const, slug: "foo", count: 5 }, { system: "lever" as const, slug: "bar", count: 1 }];
    expect(chooseBoard(strangers, company)).toEqual({ kind: "unnamed", system: "greenhouse", slug: "foo" });
  });
  it("prefers a readable board to a detection-only one", () => {
    const refs = [{ system: "workday" as const, slug: "acme", count: 9 }, { system: "ashby" as const, slug: "acmehq", count: 1 }];
    expect(chooseBoard(refs, company)).toEqual({ kind: "read", system: "ashby", slug: "acmehq" });
  });
  it("among several readable boards takes the one named like the company, and refuses when two are", () => {
    const refs = [{ system: "greenhouse" as const, slug: "partnerco", count: 5 }, { system: "ashby" as const, slug: "acme", count: 1 }];
    expect(chooseBoard(refs, company)).toEqual({ kind: "read", system: "ashby", slug: "acme" });
    const twins = [{ system: "greenhouse" as const, slug: "acme", count: 5 }, { system: "lever" as const, slug: "ACME", count: 1 }];
    expect(chooseBoard(twins, company)).toEqual({ kind: "several", count: 2 });
    const health = [{ system: "greenhouse" as const, slug: "linearhealth", count: 3 }, { system: "ashby" as const, slug: "linear", count: 1 }];
    expect(chooseBoard(health, { name: "Linear", domain: "linear.app", slug: null })).toEqual({ kind: "read", system: "ashby", slug: "linear" });
  });
  it("does not call a board named by two letters of the company named like it", () => {
    expect(chooseBoard([{ system: "lever", slug: "ac", count: 1 }], company)).toEqual({ kind: "unnamed", system: "lever", slug: "ac" });
    expect(chooseBoard([{ system: "lever", slug: "acme", count: 1 }], { name: "AI", domain: null, slug: null })).toMatchObject({ kind: "unnamed" });
  });
  it("reads a Workable board named like the company, and names a detection-only system without reading it", () => {
    expect(chooseBoard([{ system: "workable", slug: "acme", count: 1 }], company)).toEqual({ kind: "read", system: "workable", slug: "acme" });
    expect(chooseBoard([{ system: "teamtailor", slug: "acme", count: 2 }], company)).toEqual({ kind: "unread", system: "teamtailor", slug: "acme" });
    expect(chooseBoard([{ system: "smartrecruiters", slug: "Acme", count: 1 }], company)).toEqual({ kind: "unread", system: "smartrecruiters", slug: "Acme" });
  });
  it("finds nothing in an empty list", () => {
    expect(chooseBoard([], company)).toEqual({ kind: "none" });
  });
});

describe("likeExactly", () => {
  it("escapes LIKE's wildcards and its escape, so an ilike matches the board name in any case and nothing else", () => {
    expect(likeExactly("acme")).toBe("acme");
    expect(likeExactly("acme_ai")).toBe("acme\\_ai");
    expect(likeExactly("a%b\\c*")).toBe("a\\%b\\\\c\\*");
  });
});
