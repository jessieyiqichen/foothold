import { describe, expect, it } from "vitest";
import { graduationCheck, GRADUATION_CLOSE_MONTHS } from "./check";
import { checkLine, glanceLabel } from "./copy";
import { parseStored, personGraduation, toStored } from "./person";
import { monthLabel, ym } from "./dates";
import { resumeGraduation } from "./resume";
import { postingWindow } from "./window";

const posting = (...lines: string[]) => lines.join("\n");

describe("postingWindow: the graduation window a posting asks for, with its sentence (real postings, 2026-11-29)", () => {
  it("reads a season range", () => {
    const w = postingWindow(posting("About you", "- You will graduate between Fall 2026 and Summer 2027 with a bachelors or masters degree in computer science"));
    expect(w).toMatchObject({ from: ym(2026, 9), to: ym(2027, 8) });
    expect(w?.quote).toBe("You will graduate between Fall 2026 and Summer 2027 with a bachelors or masters degree in computer science");
    expect(w!.label).toBe("Fall 2026 to Summer 2027");
  });

  it("reads two seasons joined by or", () => {
    const w = postingWindow("You will graduate in Fall 2026 or Spring 2027 with a bachelors or masters degree.");
    expect(w).toMatchObject({ from: ym(2026, 9), to: ym(2027, 5) });
    expect(w!.label).toBe("Fall 2026 to Spring 2027");
  });

  it("reads months and a season pair", () => {
    expect(postingWindow("Must have a graduation date from December 2027 to December 2028")).toMatchObject({ from: ym(2027, 12), to: ym(2028, 12) });
    expect(postingWindow("Currently enrolled (BS/MS) with the expectation of graduating in December 2027 or spring/summer 2028"))
      .toMatchObject({ from: ym(2027, 12), to: ym(2028, 8) });
  });

  it("reads by as an upper bound and class of as a whole year", () => {
    expect(postingWindow("Candidates must be graduating by June 2027.")).toMatchObject({ from: null, to: ym(2027, 6) });
    expect(postingWindow("This program is for university students in the Class of 2027.")).toMatchObject({ from: ym(2027, 1), to: ym(2027, 12) });
  });

  it("reads the cases a run over 80 real postings missed (2026-11-29)", () => {
    expect(postingWindow("Degree or higher in Computer Science, graduating December 2027 or later"))
      .toMatchObject({ from: ym(2027, 12), to: null, label: "December 2027 or later" });
    expect(postingWindow("***This role is specifically for December 2026 graduates for start dates from January 2027-April 2027."))
      .toMatchObject({ from: ym(2026, 12), to: ym(2026, 12), label: "December 2026" });
    expect(postingWindow("Enrolled in a CS degree program with an expected graduation date in Winter 2026/Spring 2027."))
      .toMatchObject({ from: ym(2026, 12), to: ym(2027, 5), label: "Winter 2026 to Spring 2027" });
    expect(postingWindow("Pursuing a degree in a quantitative field, graduating 2027 (potentially 2028)")).toMatchObject({ from: ym(2027, 1), to: ym(2027, 12) });
    expect(postingWindow("Currently enrolled with the expectation of graduating in December 2027 or spring/summer 2028")?.label)
      .toBe("December 2027 to Spring/Summer 2028");
    expect(postingWindow("Robotics or related fields; recent and upcoming graduates (2025/2026) welcome"))
      .toMatchObject({ from: ym(2025, 1), to: ym(2026, 12), label: "2025 to 2026" });
    expect(postingWindow("Enterprise Tech 30 Class of 2026, Nasdaq & Wing VC")).toBeNull();
  });

  it("does not read graduate as a noun or adjective (review, 2026-11-29)", () => {
    for (const s of [
      "Our graduate program begins in September 2027.", "Join our Summer 2027 Graduate Program in London.",
      "Graduate students starting September 2026 are welcome.", "Named to the Forbes Class of 2026 for international growth.",
      "Enterprise Tech 30 Class of 2026 and hiring engineers now.",
    ]) expect(postingWindow(s), s).toBeNull();
    expect(postingWindow("We are hiring new grads from the Class of 2027.")).toMatchObject({ label: "Class of 2027" });
  });

  it("stops at the clause: later dates about something else do not widen the window (review, 2026-11-29)", () => {
    expect(postingWindow("Graduating May 2027, with a GPA of 3.5+ and an internship in Summer 2026")).toMatchObject({ from: ym(2027, 5), to: ym(2027, 5) });
    expect(postingWindow("graduating summer 2027 – start September 2027")).toMatchObject({ from: ym(2027, 6), to: ym(2027, 8) });
    expect(postingWindow("Graduating by June 2027, with a start date in September 2027")).toMatchObject({ from: null, to: ym(2027, 6) });
  });

  it("reads date ranges with a dash and years before the noun (real postings 13927 and 17251)", () => {
    expect(postingWindow("The intern program is open to students graduating December 2027 - June 2028")).toMatchObject({ from: ym(2027, 12), to: ym(2028, 6) });
    expect(postingWindow("Bachelor’s degree in Chemistry, or a related field (2024–2026 graduates welcome)")).toMatchObject({ from: ym(2024, 1), to: ym(2026, 12) });
  });

  it("reads the wider phrasings (review, 2026-11-29)", () => {
    expect(postingWindow("You will graduate in May or June 2027.")).toMatchObject({ from: ym(2027, 5), to: ym(2027, 6), label: "May/June 2027" });
    expect(postingWindow("Candidates graduating in 2027 or 2028.")).toMatchObject({ from: ym(2027, 1), to: ym(2028, 12) });
    expect(postingWindow("Masters graduates from June 2025 onwards.")).toMatchObject({ from: ym(2025, 6), to: null });
    expect(postingWindow("Graduating by end of 2027.")).toMatchObject({ from: null, to: ym(2027, 12), label: "by 2027" });
    expect(postingWindow("Students graduating in Dec. 2026 or later.")).toMatchObject({ from: ym(2026, 12), to: null });
  });

  it("ignores dates before the graduation words and postings without them", () => {
    expect(postingWindow("This Summer 2027 internship is for students expected to graduate between Fall 2027 and Summer 2028."))
      .toMatchObject({ from: ym(2027, 9), to: ym(2028, 8) });
    expect(postingWindow("Start date: Summer 2027. Recent graduates welcome.")).toBeNull();
    expect(postingWindow("5+ years of experience. A graduate degree is a plus.")).toBeNull();
    expect(postingWindow("")).toBeNull();
  });
});

describe("resumeGraduation: the latest end date in the education section", () => {
  const resume = posting(
    "EXPERIENCE", "Product Intern, Acme Jul 2026 – Sep 2026", "Analyst, Beta Jun 2026 – Present",
    "EDUCATION", "The University of Chicago Chicago, IL", "M.A. in Computational Social Science — Economics Track Sep 2025 – Jul 2027 (Expected)",
    "The Chinese University of Hong Kong", "B.S.Sc. in Economics Sep 2021 – Jul 2025", "SKILLS", "SQL, Python",
  );

  it("takes the latest degree end, with its words", () => {
    expect(resumeGraduation(resume)).toEqual({ month: ym(2027, 7), quote: "Sep 2025 – Jul 2027 (Expected)" });
  });

  it("reads dotted dates and an expected line", () => {
    expect(resumeGraduation(posting("教育背景", "芝加哥大学 硕士 2025.09 - 2027.07"))).toEqual({ month: ym(2027, 7), quote: "2025.09 - 2027.07" });
    expect(resumeGraduation(posting("Education", "MIT, B.S. Computer Science", "Expected graduation: May 2026"))).toEqual({ month: ym(2026, 5), quote: "Expected graduation: May 2026" });
  });

  it("ends the section at title-case headings, not at a school name in capitals (review, 2026-11-29)", () => {
    const titled = posting("Education", "The University of Chicago, M.A. Sep 2025 – Jun 2027", "Experience", "Research Assistant Sep 2025 – Aug 2028", "Skills", "SQL");
    expect(resumeGraduation(titled)).toEqual({ month: ym(2027, 6), quote: "Sep 2025 – Jun 2027" });
    const caps = posting("EDUCATION & HONORS", "THE UNIVERSITY OF CHICAGO", "M.A. Economics, 2025 - 2027", "WORK EXPERIENCE", "Analyst 2023 - 2029");
    expect(resumeGraduation(caps)).toEqual({ month: ym(2027, 6), quote: "2025 - 2027" });
  });

  it("reads a month in numbers and a heading with its content on the same line", () => {
    expect(resumeGraduation(posting("Education: UChicago M.A.", "Expected Graduation: 06/2027"))).toEqual({ month: ym(2027, 6), quote: "Expected Graduation: 06/2027" });
    expect(resumeGraduation(posting("Education: UChicago M.A., Sep 2025 – Jul 2027"))).toEqual({ month: ym(2027, 7), quote: "Sep 2025 – Jul 2027" });
  });

  it("gives nothing without an education date", () => {
    expect(resumeGraduation(posting("EXPERIENCE", "Analyst Jun 2026 – Present"))).toBeNull();
    expect(resumeGraduation("")).toBeNull();
  });
});

describe("graduationCheck: fits, close (up to 3 months off) or outside", () => {
  const window = { from: ym(2026, 9), to: ym(2027, 5), label: "Fall 2026 to Spring 2027", quote: "q" };

  it("fits inside the window", () => {
    expect(graduationCheck(ym(2027, 5), window)).toEqual({ state: "fits", monthsOff: 0, side: null });
  });

  it("is close up to GRADUATION_CLOSE_MONTHS after the window: a later graduation is worth asking about", () => {
    expect(GRADUATION_CLOSE_MONTHS).toBe(3);
    expect(graduationCheck(ym(2027, 7), window)).toEqual({ state: "close", monthsOff: 2, side: "after" });
    expect(graduationCheck(ym(2027, 9), window)).toEqual({ state: "outside", monthsOff: 4, side: "after" });
  });

  it("is outside before the window, however near: you would have graduated already (user, 2026-11-29, option B)", () => {
    expect(graduationCheck(ym(2027, 7), { ...window, from: ym(2027, 9), to: ym(2028, 8) })).toEqual({ state: "outside", monthsOff: 2, side: "before" });
    expect(graduationCheck(ym(2026, 1), window)).toEqual({ state: "outside", monthsOff: 8, side: "before" });
    expect(graduationCheck(ym(2020, 1), { ...window, from: null })).toEqual({ state: "fits", monthsOff: 0, side: null });
    expect(graduationCheck(ym(2030, 1), { ...window, to: null })).toEqual({ state: "fits", monthsOff: 0, side: null });
  });

  it("labels a month", () => {
    expect(monthLabel(ym(2027, 7))).toBe("July 2027");
  });
});

describe("personGraduation: the month the person set, else their resume's", () => {
  const resumeText = "EDUCATION\nThe University of Chicago\nM.A. Sep 2025 – Jul 2027 (Expected)";

  it("prefers the month the person set", () => {
    expect(personGraduation({ graduation: "2027-06", resumeText })).toEqual({ month: ym(2027, 6), quote: null, source: "you" });
  });

  it("falls back to the resume, and to nothing", () => {
    expect(personGraduation({ graduation: null, resumeText })).toEqual({ month: ym(2027, 7), quote: "Sep 2025 – Jul 2027 (Expected)", source: "resume" });
    expect(personGraduation({ graduation: "nonsense", resumeText: "" })).toBeNull();
    expect(personGraduation(null)).toBeNull();
  });

  it("stores a month as YYYY-MM and reads only that", () => {
    expect(toStored(ym(2027, 7))).toBe("2027-07");
    expect(parseStored("2027-12")).toBe(ym(2027, 12));
    for (const bad of ["2027-13", "2027-7", "1999-01", 202707, null]) expect(parseStored(bad), String(bad)).toBeNull();
  });
});

describe("the lines the page shows", () => {
  it("names the window and the check", () => {
    const w = postingWindow("You will graduate between Fall 2026 and Summer 2027.")!;
    expect(glanceLabel(w)).toBe("Graduating Fall 2026 to Summer 2027");
    expect(glanceLabel({ ...w, label: "Class of 2027" })).toBe("Class of 2027");
    expect(checkLine(graduationCheck(ym(2027, 7), w), ym(2027, 7))).toBe("Fits your July 2027 graduation");
    const spring = { ...w, to: ym(2027, 5) };
    expect(checkLine(graduationCheck(ym(2027, 7), spring), ym(2027, 7))).toBe("Close: you graduate July 2027, 2 months after the window. Worth asking");
    expect(checkLine(graduationCheck(ym(2027, 7), { ...w, from: ym(2027, 9), to: ym(2028, 8) }), ym(2027, 7)))
      .toBe("You graduate July 2027, before the window this role hires for");
  });
});
