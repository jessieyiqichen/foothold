// SYNTHETIC resumes and search replies shaped like the real ones; nothing here calls Brave or a database.
import { describe, expect, it } from "vitest";
import { alumniQueries, alumniQuery, QUERY_MAX, searchName, teamQuery } from "./query";
import { peopleFrom, profileUrl } from "./parse";
import { pickAcrossSchools, rankPeople } from "./rank";
import { cleanSchools, resumeSchools, MAX_SCHOOLS } from "./schools";

const resume = [
  "EXPERIENCE", "Product Intern, Acme University Partners Jul 2026 – Sep 2026",
  "EDUCATION", "The University of Chicago Chicago, IL", "M.A. in Computational Social Science — Economics Track Sep 2025 – Jul 2027 (Expected)",
  "• GPA: 4.0/4.0 | Phoenix Research Scholarship, 2025–2026",
  "The Chinese University of Hong Kong Hong Kong", "B.S.Sc. in Economics Sep 2021 – Jul 2025", "SKILLS", "SQL",
].join("\n");

describe("resumeSchools: the schools in the education section (user, 2026-11-29)", () => {
  it("reads each school once, as written, in order", () => {
    expect(resumeSchools(resume)).toEqual(["The University of Chicago", "The Chinese University of Hong Kong"]);
  });

  it("reads colleges, institutes, business schools and Chinese names", () => {
    const text = ["Education", "Massachusetts Institute of Technology, S.B. 2020 – 2024", "Columbia Business School MBA 2025 – 2027", "Experience"].join("\n");
    expect(resumeSchools(text)).toEqual(["Massachusetts Institute of Technology", "Columbia Business School"]);
    expect(resumeSchools(["教育背景", "芝加哥大学 硕士 2025.09 - 2027.07", "香港中文大学 学士"].join("\n"))).toEqual(["芝加哥大学", "香港中文大学"]);
  });

  it("keeps at most MAX_SCHOOLS and nothing outside education", () => {
    const many = ["Education", ...Array.from({ length: 9 }, (_, i) => `University of Place${String.fromCharCode(65 + i)}`)].join("\n");
    expect(resumeSchools(many)).toHaveLength(MAX_SCHOOLS);
    expect(resumeSchools("EXPERIENCE\nAnalyst at Acme University Partners")).toEqual([]);
  });
});

describe("the search queries: LinkedIn profiles at the company, from the schools or on the team", () => {
  it("drops a leading The and joins the schools with OR", () => {
    expect(searchName("The University of Chicago")).toBe("University of Chicago");
    expect(alumniQuery("Databricks", ["The University of Chicago", "The Chinese University of Hong Kong"]))
      .toBe('site:linkedin.com/in "Databricks" ("University of Chicago" OR "Chinese University of Hong Kong")');
  });

  it("looks for the team the role belongs to", () => {
    expect(teamQuery("Acme AI", "product")).toBe('site:linkedin.com/in "Acme AI" ("product manager" OR "head of product" OR "founder")');
    expect(teamQuery("Acme AI", "data")).toBe('site:linkedin.com/in "Acme AI" ("data scientist" OR "head of data" OR "analytics" OR "founder")');
    expect(teamQuery("Acme AI", null)).toBe('site:linkedin.com/in "Acme AI" ("founder" OR "head of")');
  });

  it("takes quotes out of names so a name cannot break the query", () => {
    expect(alumniQuery('Acme "AI"', ['Uni "X"'])).toBe('site:linkedin.com/in "Acme AI" ("Uni X")');
  });

  it("stays under Brave's query limit by leaving the last schools out (review, 2026-11-29)", () => {
    const long = Array.from({ length: 6 }, (_, i) => `${"Very Long School Name ".repeat(5)}${i}`);
    const q = alumniQuery("Databricks", long);
    expect(q.length).toBeLessThanOrEqual(QUERY_MAX);
    expect(q).toContain("0\"");
  });
});

describe("cleanSchools refuses names that would match anything (review, 2026-11-29)", () => {
  it("drops names with fewer than 3 letters once The and quotes are gone", () => {
    expect(cleanSchools(['""', "The A", "  ", "MIT", "LSE", "University of Chicago"])).toEqual(["MIT", "LSE", "University of Chicago"]);
    expect(cleanSchools(['""'])).toBeNull();
  });
});

describe("resumeSchools reads capitals and a campus after a comma (review, 2026-11-29)", () => {
  it("reads UNIVERSITY OF CHICAGO and University of California, Berkeley", () => {
    expect(resumeSchools(["EDUCATION", "UNIVERSITY OF CHICAGO", "University of California, Berkeley — B.A. 2019 – 2023"].join("\n")))
      .toEqual(["UNIVERSITY OF CHICAGO", "University of California, Berkeley"]);
  });
});

describe("peopleFrom: names, headlines and links from Brave's web results", () => {
  const reply = {
    web: {
      results: [
        { title: "Jane Doe - Product Manager - Databricks | LinkedIn", url: "https://www.linkedin.com/in/janedoe", description: "Experience: Databricks · Education: The <strong>University of Chicago</strong>" },
        { title: "John Roe – Data Scientist – Databricks | LinkedIn", url: "https://www.linkedin.com/in/johnroe/", description: "Databricks. The Chinese University of Hong Kong." },
        { title: "Jane Doe - Product Manager - Databricks | LinkedIn", url: "https://www.linkedin.com/in/janedoe", description: "duplicate" },
        { title: "Sam Poe - Engineer - Snowflake | LinkedIn", url: "https://www.linkedin.com/in/sampoe", description: "University of Chicago" },
        { title: "Databricks | LinkedIn", url: "https://www.linkedin.com/company/databricks", description: "Databricks company page" },
        { title: "Evil <script> - PM - Databricks", url: "javascript:alert(1)", description: "Databricks" },
      ],
    },
  };
  const schools = ["The University of Chicago", "The Chinese University of Hong Kong"];

  it("keeps profiles at the company, once each, with the school they mention", () => {
    expect(peopleFrom(reply, "Databricks", schools)).toEqual([
      { name: "Jane Doe", headline: "Product Manager - Databricks", url: "https://www.linkedin.com/in/janedoe", school: "The University of Chicago" },
      { name: "John Roe", headline: "Data Scientist – Databricks", url: "https://www.linkedin.com/in/johnroe", school: "The Chinese University of Hong Kong" },
    ]);
  });

  it("matches the company as the profile's employer, not as part of another name (review, 2026-11-29)", () => {
    const at = (title: string, description = "") => ({ web: { results: [{ title, url: "https://www.linkedin.com/in/x", description }] } });
    expect(peopleFrom(at("Ann Lee - Head of Product - Ramp Health | LinkedIn"), "Ramp", [])).toEqual([]);
    expect(peopleFrom(at("Ann Lee - Growth | LinkedIn", "Ramping up growth at Acme"), "Ramp", [])).toEqual([]);
    expect(peopleFrom(at("Bo Wu - Trader | LinkedIn", "notional value trading"), "Notion", [])).toEqual([]);
    expect(peopleFrom(at("Ann Lee - Head of Product - Ramp | LinkedIn"), "Ramp", [])).toHaveLength(1);
    expect(peopleFrom(at("Ann Lee - PM | LinkedIn", "Experience: Ramp · Education: MIT"), "Ramp", [])).toHaveLength(1);
    expect(peopleFrom(at("Jo Ng - Engineer - AT&amp;T | LinkedIn"), "AT&T", [])).toHaveLength(1);
    expect(peopleFrom(at("Jo Ng - Engineer - Acme, Inc. | LinkedIn"), "Acme", [])).toHaveLength(1);
  });

  it("matches a school as whole words, and decodes the result's text (review, 2026-11-29)", () => {
    const one = (title: string, description: string) => ({ web: { results: [{ title, url: "https://www.linkedin.com/in/x?trk=1", description }] } });
    expect(peopleFrom(one("John Smith - PM - Databricks | LinkedIn", "Databricks"), "Databricks", ["MIT"])[0].school).toBeNull();
    expect(peopleFrom(one("Jane O&#39;Neil - PM - Databricks | LinkedIn", "Education: MIT"), "Databricks", ["MIT"])[0])
      .toEqual({ name: "Jane O'Neil", headline: "PM - Databricks", url: "https://www.linkedin.com/in/x", school: "MIT" });
  });

  it("gives nothing for a reply of the wrong shape", () => {
    for (const bad of [null, {}, { web: {} }, { web: { results: "x" } }]) expect(peopleFrom(bad, "Databricks", schools)).toEqual([]);
  });
});

describe("rankPeople: people in the role's direction first, then by the order of the person's schools (user, 2026-11-29, option A)", () => {
  const p = (name: string, headline: string, school: string | null) => ({ name, headline, url: `https://www.linkedin.com/in/${name}`, school });
  const schools = ["The University of Chicago", "The Chinese University of Hong Kong"];

  it("puts product people first for a product role, keeping the search's order otherwise", () => {
    const people = [p("a", "Engineer - Acme", "The Chinese University of Hong Kong"), p("b", "Senior Product Manager - Acme", "The Chinese University of Hong Kong"), p("c", "Sales - Acme", "The University of Chicago")];
    expect(rankPeople(people, "product", schools).map((x) => x.name)).toEqual(["b", "c", "a"]);
  });

  it("knows data roles and leaves an unknown family to the school order", () => {
    const people = [p("a", "Engineer - Acme", null), p("b", "Data Scientist - Acme", null)];
    expect(rankPeople(people, "data", schools).map((x) => x.name)).toEqual(["b", "a"]);
    expect(rankPeople(people, null, schools).map((x) => x.name)).toEqual(["a", "b"]);
  });
});

describe("pickAcrossSchools: every school gets a turn before the list is cut (review, 2026-11-29)", () => {
  const p = (name: string, school: string) => ({ name, headline: "Engineer - Acme", url: `https://www.linkedin.com/in/${name}`, school });
  const schools = ["UChicago", "CUHK", "LSE"];

  it("takes people from each school in turn up to the cap", () => {
    const people = [...["a1", "a2", "a3", "a4", "a5"].map((n) => p(n, "UChicago")), ...["b1", "b2", "b3", "b4", "b5"].map((n) => p(n, "CUHK")), p("c1", "LSE")];
    const kept = pickAcrossSchools(people, null, schools, 6);
    expect(kept).toHaveLength(6);
    expect(new Set(kept.map((x) => x.school))).toEqual(new Set(schools));
  });

  it("lists them by turns, so the first three show more than one school (user, 2026-11-29, option B)", () => {
    const people = [p("a1", "UChicago"), p("a2", "UChicago"), p("b1", "CUHK"), p("b2", "CUHK")];
    expect(pickAcrossSchools(people, null, schools, 6).map((x) => x.name)).toEqual(["a1", "b1", "a2", "b2"]);
    // Within a turn, someone in the role's direction comes first
    const pm = { ...p("b1", "CUHK"), headline: "Product Manager - Acme" };
    expect(pickAcrossSchools([p("a1", "UChicago"), p("a2", "UChicago"), pm], "product", schools, 6).map((x) => x.name)).toEqual(["b1", "a1", "a2"]);
  });
});

describe("alumniQueries: one search a school, never the same school twice (review, 2026-11-29)", () => {
  it("asks the first three alone and the rest together", () => {
    const qs = alumniQueries("Databricks", ["A School", "B School", "C School", "D School", "E School"]);
    expect(qs).toHaveLength(4);
    expect(qs[3]).toContain('"D School" OR "E School"');
  });
  it("searches a school written two ways once", () => {
    expect(alumniQueries("Databricks", ["The University of Chicago", "University of Chicago"])).toHaveLength(1);
  });
});

describe("profileUrl: one link a profile (review, 2026-11-29)", () => {
  it("drops a trailing slash and letter case", () => {
    expect(profileUrl("https://www.linkedin.com/in/JaneDoe/")).toBe(profileUrl("https://linkedin.com/in/janedoe"));
  });
});

describe("the alumni limit as the profile says it (budget guard, 2026-12-01)", () => {
  it("names the first day's smaller limit beside the daily one, the same numbers as fh_take_alumni_run", async () => {
    const { ALUMNI_COPY, ALUMNI_PER_DAY, ALUMNI_FIRST_DAY } = await import("./copy");
    expect([ALUMNI_PER_DAY, ALUMNI_FIRST_DAY]).toEqual([10, 2]);
    expect(ALUMNI_COPY.schoolsFromResume).toContain("up to 10 companies a day, 2 on your first day");
    expect(ALUMNI_COPY.schoolsSetByYou).toContain("up to 10 companies a day, 2 on your first day");
  });
});
