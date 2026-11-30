// The four requirement signals (user's definitions, 2026-11-29): sponsorship, OPT/CPT, citizenship or clearance,
// relocation. Every string here is SYNTHETIC, shaped like the user's examples, except where a test reads
// fixtures/new-grad.json (REAL posting texts, keyed by n). Nothing here reads evals/signals/.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractSignals, type Signals } from "./extract";
import { REQ_KINDS, visaOfRequirements } from "./requirements";

const real: Array<{ n: number; text: string }> = JSON.parse(readFileSync(new URL("./fixtures/new-grad.json", import.meta.url), "utf8"));
const posting = (n: number): string => real.find((x) => x.n === n)?.text ?? "";
const req = (t: string) => extractSignals(t).requirements;
const value = (t: string, kind: (typeof REQ_KINDS)[number]) => req(t)[kind]?.value ?? "not_stated";
const kinds = (s: Signals) => s.pending.map((p) => p.kind);

describe("sponsorship", () => {
  it("conditional sponsorship is yes", () => {
    for (const t of [
      "We may sponsor visas for this role.",
      "Visa sponsorship is available for exceptional candidates.",
      "We will provide H-1B sponsorship if applicable.",
      "Visa sponsorship is offered at our discretion.",
      "Sponsorship may be considered for the right candidate.",
      "Full visa sponsorship and relocation support",
    ]) expect(value(t, "sponsorship"), t).toBe("yes");
  });
  it("H-1B transfers only, with no new petitions, is no", () => {
    const t = "We sponsor H-1B transfers; we're unable to sponsor new H-1B petitions or green cards.";
    expect(req(t).sponsorship).toEqual({ value: "no", quote: t });
  });
  it("explicitly no is no", () => {
    for (const t of [
      "This role is not eligible for visa sponsorship or transfers.",
      "Candidates must be authorized to work in the US without sponsorship now or in the future.",
      "Visa sponsorship is not available.",
      "We are unable to provide visa sponsorship or relocation.",
    ]) expect(value(t, "sponsorship"), t).toBe("no");
  });
  it("silence, questions, equal-opportunity lines and need-sponsorship lines are not stated", () => {
    for (const t of [
      "We build tools for teams.",
      "Will you now or in the future require visa sponsorship?",
      "If you need sponsorship, say so in your application.",
      "We do not discriminate on the basis of citizenship or national origin.",
    ]) {
      expect(value(t, "sponsorship"), t).toBe("not_stated");
      expect(kinds(extractSignals(t)), t).toEqual([]);
    }
  });
  it("transfers named without a refusal cannot be told by the rules: pending", () => {
    const t = "We can support H1B transfers.";
    const s = extractSignals(t);
    expect(s.requirements.sponsorship).toEqual({ value: "unclear", quote: t });
    expect(s.pending).toEqual([{ kind: "sponsorship", sentence: t }]);
  });
  it("'may be considered' beside a separate 'we do not sponsor' goes to the model, stored as unclear with the first sentence", () => {
    const t = "Sponsorship may be considered for senior hires. We do not sponsor visas.";
    const s = extractSignals(t);
    expect(s.requirements.sponsorship).toEqual({ value: "unclear", quote: "Sponsorship may be considered for senior hires." });
    expect(s.visa).toBeNull();
    expect(s.pending).toEqual([
      { kind: "sponsorship", sentence: "Sponsorship may be considered for senior hires." },
      { kind: "sponsorship", sentence: "We do not sponsor visas." },
    ]);
  });
  it("one sentence that says no and yes in two clauses goes to the model", () => {
    const t = "We do not sponsor visas for this role, but may sponsor for exceptional candidates.";
    expect(extractSignals(t).pending).toEqual([{ kind: "sponsorship", sentence: t }]);
  });
  it("a refusal clause beside an OPT clause stays a refusal", () => {
    expect(value("We are unable to sponsor H-1B visas, but we accept candidates on OPT.", "sponsorship")).toBe("no");
  });
  it("'including but not limited to' is not a refusal", () => {
    expect(value("We sponsor many visas, including but not limited to H-1B and O-1.", "sponsorship")).toBe("yes");
  });
});

describe("opt_cpt", () => {
  it("yes only when the post accepts or supports OPT, STEM OPT or CPT", () => {
    for (const t of ["We accept candidates on CPT or OPT/STEM OPT.", "We can support H1B transfers and OPT.", "We are unable to sponsor H-1B visas, but we accept candidates on OPT."]) {
      expect(req(t).opt_cpt, t).toEqual({ value: "yes", quote: t });
    }
  });
  it("no when it lists OPT/CPT among statuses it cannot support, quoting the list sentence", () => {
    const list = "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN.";
    const t = `We are unable to sponsor or take over sponsorship of an employment visa. ${list}`;
    const s = extractSignals(t);
    expect(s.requirements.opt_cpt).toEqual({ value: "no", quote: list });
    expect(s.requirements.sponsorship).toEqual({ value: "no", quote: "We are unable to sponsor or take over sponsorship of an employment visa." });
    expect(s.pending).toEqual([]);
    expect(value("We cannot support OPT or CPT for this role.", "opt_cpt")).toBe("no");
  });
  it("'no sponsorship now or in the future' alone is never read as OPT/CPT", () => {
    expect(value("Applicants must be authorized to work without sponsorship now or in the future.", "opt_cpt")).toBe("not_stated");
  });
  it("CPT counts only with F-1, OPT, visa, student or work-authorization context", () => {
    for (const t of [
      "Knowledge of ICD-10, CPT, HCPCS coding is required.",
      "Experience with CPT coding and claims.",
      "Certified as RMA, NCMA, CPT or similar.",
      "Phlebotomy certification (CPT) preferred.",
    ]) {
      expect(value(t, "opt_cpt"), t).toBe("not_stated");
      expect(kinds(extractSignals(t)), t).toEqual([]);
    }
    expect(value("International students on CPT are welcome to apply.", "opt_cpt")).toBe("yes");
  });
  it("opt-in and opt-out are not OPT", () => {
    expect(value("Employees can OPT-IN to the plan.", "opt_cpt")).toBe("not_stated");
  });
  it("an OPT mention the rules cannot settle goes to the model", () => {
    const t = "Students on F-1 OPT: please note your end date.";
    expect(extractSignals(t).pending).toEqual([{ kind: "opt_cpt", sentence: t }]);
  });
});

describe("citizenship", () => {
  it("yes for citizens, green-card holders or US persons only, ITAR, and a clearance held or obtainable", () => {
    for (const t of [
      "Must be a US citizen.",
      "Applicants must be U.S. citizens or green card holders.",
      "Due to ITAR, this role is open to U.S. persons only.",
      "Active Secret clearance required.",
      "Ability to obtain and maintain a security clearance.",
      "Citizenship Required / No Active Clearance Required",
    ]) {
      expect(req(t).citizenship, t).toEqual({ value: "yes", quote: t, basis: "stated" });
    }
  });
  it("a clearance only preferred or a plus, and equal-opportunity lines, are not stated", () => {
    for (const t of ["Security clearance is a plus.", "An active TS/SCI clearance is preferred.", "We hire regardless of citizenship status.", "US citizenship preferred but not required."]) {
      expect(value(t, "citizenship"), t).toBe("not_stated");
    }
  });
  it("an explicit statement that it is not required is no, basis stated", () => {
    const t = "US citizenship is not required for this role.";
    expect(req(t).citizenship).toEqual({ value: "no", quote: t, basis: "stated" });
  });
  it("sponsorship yes makes citizenship no, quoting the sponsorship sentence, basis sponsorship", () => {
    const t = "We build tools. We may sponsor visas for this role.";
    expect(req(t).citizenship).toEqual({ value: "no", quote: "We may sponsor visas for this role.", basis: "sponsorship" });
  });
  it("citizens only beside sponsorship yes clashes: both go to the model, both stored as unclear", () => {
    const t = "Must be a US citizen. We sponsor H-1B visas.";
    const s = extractSignals(t);
    expect(s.requirements.sponsorship).toEqual({ value: "unclear", quote: "We sponsor H-1B visas." });
    expect(s.requirements.citizenship).toEqual({ value: "unclear", quote: "Must be a US citizen.", basis: "stated" });
    expect(s.visa).toBeNull();
    expect(s.pending).toEqual([{ kind: "sponsorship", sentence: "We sponsor H-1B visas." }, { kind: "citizenship", sentence: "Must be a US citizen." }]);
  });
  it("customs clearance is not a security clearance", () => {
    expect(value("Experience with customs clearance and freight.", "citizenship")).toBe("not_stated");
  });
});

describe("relocation", () => {
  it("yes when support is offered, including for qualifying employees", () => {
    for (const t of ["Relocation assistance available for qualifying employees.", "We offer a relocation package.", "Relocation stipend provided.", "Full visa sponsorship and relocation support"]) {
      expect(req(t).relocation, t).toEqual({ value: "yes", quote: t });
    }
  });
  it("no when it says there is none", () => {
    const t = "We are unable to provide visa sponsorship or relocation.";
    expect(req(t).relocation).toEqual({ value: "no", quote: t });
    expect(req(t).sponsorship).toEqual({ value: "no", quote: t });
    expect(value("Relocation assistance is not available.", "relocation")).toBe("no");
    expect(value("No relocation.", "relocation")).toBe("no");
  });
  it("willing or open to relocate, with no support, is not stated", () => {
    for (const t of ["Must be willing to relocate to Austin.", "Open to relocating.", "No relocation required.", "Are you willing to relocate?", "Coordinate relocation packages for new hires."]) {
      expect(value(t, "relocation"), t).toBe("not_stated");
    }
  });
  it("a refusal about visas beside an offer of relocation keeps the offer", () => {
    expect(value("We do not sponsor visas, but relocation assistance is available.", "relocation")).toBe("yes");
  });
});

describe("real postings (fixtures/new-grad.json)", () => {
  it("reads the topic sentences the fixture has", () => {
    expect(req(posting(4)).sponsorship).toEqual({ value: "no", quote: "Visa sponsorship is not available." });
    const p12 = req(posting(12));
    expect(p12.sponsorship).toEqual({ value: "yes", quote: "For exceptional candidates we can sponsor a UK Skilled Worker visa, whether you're relocating or already in the UK." });
    expect(p12.citizenship).toMatchObject({ value: "no", basis: "sponsorship" });
    expect(p12.relocation).toBeNull();
    expect(req(posting(18)).citizenship).toMatchObject({ value: "yes", basis: "stated" });
    expect(req(posting(22)).relocation).toEqual({ value: "yes", quote: "Relocation expense coverage to NYC or SF (if needed)" });
    expect(req(posting(26)).citizenship).toMatchObject({ value: "yes", basis: "stated" });
    expect(req(posting(36)).citizenship).toMatchObject({ value: "yes", basis: "stated" });
    const p37 = req(posting(37));
    expect(p37.sponsorship).toEqual({ value: "yes", quote: "Full visa sponsorship and relocation support" });
    expect(p37.relocation).toEqual({ value: "yes", quote: "Full visa sponsorship and relocation support" });
    expect(p37.citizenship).toEqual({ value: "no", quote: "Full visa sponsorship and relocation support", basis: "sponsorship" });
    for (const n of [27, 30]) for (const k of REQ_KINDS) expect(req(posting(n))[k], `${n} ${k}`).toBeNull();
  });
  it("every requirement quote is an exact substring, and visa agrees with the requirements", () => {
    for (const { text } of real) {
      const s = extractSignals(text);
      for (const k of REQ_KINDS) {
        const r = s.requirements[k];
        if (r) expect(text.includes(r.quote), k).toBe(true);
      }
      expect(s.visa).toEqual(visaOfRequirements(s.requirements));
    }
  });
});

describe("visa agrees with the requirements (no two truths)", () => {
  const cases = [
    "We may sponsor visas.", "Visa sponsorship is not available.", "Must be a US citizen. We cannot sponsor visas.", "Must be a US citizen.",
    "US citizenship is not required. We cannot sponsor visas.", "We build tools.", "Must be a US citizen. We sponsor H-1B visas.",
  ];
  it("sponsors <=> sponsorship yes; citizens_only <=> citizenship yes stated; no_sponsorship <=> sponsorship no and citizenship not yes", () => {
    for (const t of cases) {
      const s = extractSignals(t);
      const r = s.requirements;
      expect(s.visa?.value === "sponsors", t).toBe(r.sponsorship?.value === "yes");
      expect(s.visa?.value === "citizens_only", t).toBe(r.citizenship?.value === "yes" && r.citizenship.basis === "stated");
      expect(s.visa?.value === "no_sponsorship", t).toBe(r.sponsorship?.value === "no" && r.citizenship?.value !== "yes");
    }
    expect(extractSignals("Must be a US citizen. We cannot sponsor visas.").visa).toEqual({ value: "citizens_only", quote: "Must be a US citizen." });
    expect(extractSignals("We may sponsor visas.").visa).toEqual({ value: "sponsors", quote: "We may sponsor visas." });
  });
});

// Shapes found while checking evals/signals/sample.json and sample2.json for false positives (2026-11-29). The
// strings below are SYNTHETIC rewrites of those shapes, not copies.
describe("sponsorship: shapes from the false-positive check", () => {
  it("transfers named beside other visas sponsored is yes", () => {
    expect(value("We sponsor candidates on many visa types, including H-1B transfers, O-1 and TN.", "sponsorship")).toBe("yes");
  });
  it("a refusal about something else far earlier in the sentence is not a refusal of sponsorship", () => {
    expect(value("While we can't promise any particular result for each person, we have successfully sponsored many teammates.", "sponsorship")).toBe("yes");
  });
  it("H1-B spelled with the hyphen late is still a visa", () => {
    expect(value("We are unable to sponsor H1-B visas at this time.", "sponsorship")).toBe("no");
  });
  it("a hedge goes to the model; a bare label is unsure, a policy heading is nothing", () => {
    const hedge = "As a small team, some support for visa sponsorship may not be possible for us.";
    expect(extractSignals(hedge).pending).toEqual([{ kind: "sponsorship", sentence: hedge }]);
    expect(extractSignals("Visa Sponsorship").pending).toEqual([{ kind: "sponsorship", sentence: "Visa Sponsorship" }]);
    expect(value("Visa Sponsorship Policy", "sponsorship")).toBe("not_stated");
    expect(value("Sponsorship available", "sponsorship")).toBe("yes");
    expect(value("No sponsorship", "sponsorship")).toBe("no");
    expect(kinds(extractSignals("Visa Sponsorship Policy"))).toEqual([]);
  });
});

describe("more shapes from the false-positive check (synthetic)", () => {
  it("company-sponsored health cover and event sponsorships are not visa sponsorship", () => {
    for (const t of ["We provide company-sponsored health coverage for you and your family.", "Manage event sponsorships and conference booths.", "We offer employer-sponsored dental plans."]) {
      expect(value(t, "sponsorship"), t).toBe("not_stated");
      expect(kinds(extractSignals(t)), t).toEqual([]);
    }
    expect(value("We offer employer-sponsored health insurance and H-1B visa sponsorship.", "sponsorship")).toBe("yes");
  });
  it("transfers only, right after a refusal of new petitions, is the refusal's no; OPT in the same line is yes", () => {
    const no = "Unfortunately, we are unable to sponsor new H1B visas at this time.";
    const t = `${no} However, we can support H1B transfers and OPT.`;
    const s = extractSignals(t);
    expect(s.requirements.sponsorship).toEqual({ value: "no", quote: no });
    expect(s.requirements.opt_cpt).toEqual({ value: "yes", quote: "However, we can support H1B transfers and OPT." });
    expect(s.pending).toEqual([]);
  });
  it("a note to candidates on OPT says nothing either way", () => {
    const t = "We also hire candidates on STEM OPT. If you are on STEM OPT, we will confirm your dates before you start.";
    expect(extractSignals(t).requirements.opt_cpt).toEqual({ value: "yes", quote: "We also hire candidates on STEM OPT." });
    expect(extractSignals(t).pending).toEqual([]);
  });
});

// Fixes from the v3 hand check on the held-out sample (evals/signals/precision-v3.md, 2026-11-29). Every string below is
// SYNTHETIC, shaped like an error listed there; none is copied from a sample.
describe("v3 hand-check fixes (synthetic)", () => {
  it("a list sentence takes the previous sentence's polarity and is never positive on its own", () => {
    const refusal = "At this time we are not considering applicants who need any kind of US work authorization now or in the future.";
    const list = "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc.";
    const s = extractSignals(`${refusal} ${list}`);
    expect(s.requirements.sponsorship).toEqual({ value: "no", quote: refusal });
    expect(s.requirements.opt_cpt).toEqual({ value: "no", quote: list });
    expect(s.requirements.citizenship).toBeNull();
    expect(s.pending).toEqual([]);
    const other = "We cannot hire people who need visa sponsorship. This includes those that require H1-B, TN, OPT.";
    expect(extractSignals(other).requirements.sponsorship).toEqual({ value: "no", quote: "We cannot hire people who need visa sponsorship." });
    expect(extractSignals(other).requirements.opt_cpt).toEqual({ value: "no", quote: "This includes those that require H1-B, TN, OPT." });
    // after an offer it is the offer's list; with nothing before it, it says nothing
    const offer = "We sponsor many work statuses. This includes OPT, STEM OPT and H-1B.";
    expect(extractSignals(offer).requirements.opt_cpt).toEqual({ value: "yes", quote: "This includes OPT, STEM OPT and H-1B." });
    const alone = "We build tools. This includes support for H-1B and OPT filings.";
    expect(extractSignals(alone).requirements.sponsorship).toBeNull();
    expect(extractSignals(alone).requirements.opt_cpt).toBeNull();
  });
  it("'not considering candidates that need work authorization now or in the future' is sponsorship no", () => {
    const t = "We are not considering candidates that need any type of US work authorization now or in the future.";
    expect(req(t).sponsorship).toEqual({ value: "no", quote: t });
  });
  it("OPT/CPT or sponsorship inside an immigration job duty is not a signal", () => {
    for (const t of [
      "Manage employment-based immigration casework for the team, including H-1B, F-1 OPT/CPT and green cards.",
      "Own immigration case management end to end, including CPT/OPT and visa sponsorship filings.",
      "Coordinate with outside immigration counsel on H-1B petitions and OPT extensions.",
      "Partner with counsel to prepare PERM and H-1B sponsorship filings.",
      "Track immigration case deadlines for OPT and H-1B employees.",
    ]) {
      const s = extractSignals(t);
      expect(s.requirements.sponsorship, t).toBeNull();
      expect(s.requirements.opt_cpt, t).toBeNull();
      expect(s.pending, t).toEqual([]);
    }
  });
  it("'US citizen / visa only' is not citizens only: the model decides", () => {
    const t = "Visa: US citizen / visa only";
    const s = extractSignals(t);
    expect(s.requirements.citizenship).toEqual({ value: "unclear", quote: t, basis: "stated" });
    expect(s.pending).toContainEqual({ kind: "citizenship", sentence: t });
  });
  it("a named foreign clearance is not the US signal; US and unqualified clearances still are", () => {
    for (const t of ["Active Israel Security Clearance required.", "Must hold a current UK SC clearance.", "Canadian Reliability clearance required."]) {
      expect(value(t, "citizenship"), t).toBe("not_stated");
    }
    for (const t of ["Active U.S. Secret clearance required.", "Active security clearance required.", "Must hold an active DoD clearance."]) {
      expect(value(t, "citizenship"), t).toBe("yes");
    }
  });
  it("a sponsorship path the company supports, and individual decisions, are conditional sponsorship: yes", () => {
    for (const t of [
      "Candidates must be eligible for work authorization through a sponsorship path that Acme is able to support.",
      "Sponsorship decisions are made individually.",
    ]) expect(value(t, "sponsorship"), t).toBe("yes");
  });
});

// Reviewer's findings, 2026-11-29 (all SYNTHETIC strings, shaped like the reviewer's examples)
describe("label then answer decides the value", () => {
  it("a trailing No / None / N/A / Not available / Not offered / Unavailable is no, for every kind", () => {
    for (const t of ["Visa sponsorship: No", "Visa Sponsorship: None", "H-1B sponsorship: No", "Visa sponsorship (No)", "Visa sponsorship: N/A",
      "Visa sponsorship - Not offered", "Visa sponsorship: Not available", "Visa sponsorship – Unavailable"]) {
      expect(req(t).sponsorship, t).toEqual({ value: "no", quote: t });
    }
    for (const t of ["Relocation assistance: No", "Relocation support: None", "Relocation: N/A"]) expect(req(t).relocation, t).toEqual({ value: "no", quote: t });
    expect(req("US Citizenship required: No").citizenship).toEqual({ value: "no", quote: "US Citizenship required: No", basis: "stated" });
    expect(req("OPT/CPT accepted: No").opt_cpt).toEqual({ value: "no", quote: "OPT/CPT accepted: No" });
  });
  it("a trailing Yes / Available / Offered is yes", () => {
    expect(req("Visa sponsorship: Yes").sponsorship).toEqual({ value: "yes", quote: "Visa sponsorship: Yes" });
    expect(req("Relocation assistance: Available").relocation).toEqual({ value: "yes", quote: "Relocation assistance: Available" });
    expect(req("US Citizenship required: Yes").citizenship).toMatchObject({ value: "yes", basis: "stated" });
    expect(req("OPT/CPT accepted: Yes").opt_cpt).toEqual({ value: "yes", quote: "OPT/CPT accepted: Yes" });
  });
  it("a refusal after the topic is no", () => {
    expect(value("Visa sponsorship is unfortunately not something we can offer.", "sponsorship")).toBe("no");
    expect(value("Relocation assistance is sadly not something we provide.", "relocation")).toBe("no");
    expect(value("We sponsor visas for people who do not yet have work authorization.", "sponsorship")).toBe("yes");
  });
  it("a refusal with an exception cannot be told by the rules: unclear, sent to the model", () => {
    const t = "We do not sponsor visas except for exceptional candidates.";
    const s = extractSignals(t);
    expect(s.requirements.sponsorship).toEqual({ value: "unclear", quote: t });
    expect(s.visa).toBeNull();
    expect(s.pending).toEqual([{ kind: "sponsorship", sentence: t }]);
  });
  it("unclear contributes nothing to visa", () => {
    expect(extractSignals("We can support H1B transfers.").visa).toBeNull();
    expect(extractSignals("We can support H1B transfers. Must be a US citizen.").visa).toEqual({ value: "citizens_only", quote: "Must be a US citizen." });
  });
});

// Re-review N1 and N2, 2026-11-29 (SYNTHETIC strings shaped like the reviewer's examples)
describe("label and answer: only labels that can carry the user's definitions decide", () => {
  it("relocation: a bare label or an offer noun decides; a label about the candidate moving says nothing", () => {
    expect(req("Relocation: No").relocation).toEqual({ value: "no", quote: "Relocation: No" });
    expect(req("Relocation package: Yes").relocation).toEqual({ value: "yes", quote: "Relocation package: Yes" });
    expect(req("Relocation bonus (No)").relocation).toEqual({ value: "no", quote: "Relocation bonus (No)" });
    for (const t of ["Relocation required: No", "Job requires relocation: Yes", "Willing to relocate: Yes", "Open to relocation: No", "Must relocate: Yes", "Need to relocate: No"]) {
      expect(value(t, "relocation"), t).toBe("not_stated");
      expect(kinds(extractSignals(t)), t).not.toContain("relocation");
    }
  });
  it("citizenship: a clearance-only label may say yes, never no; no needs a citizenship word", () => {
    for (const t of ["Security clearance: None", "Clearance: N/A", "Security clearance required: No"]) expect(value(t, "citizenship"), t).toBe("not_stated");
    expect(value("Security clearance required: Yes", "citizenship")).toBe("yes");
    expect(value("Security clearance preferred: Yes", "citizenship")).toBe("not_stated"); // a preferred clearance is not stated (user, 2026-11-29)
    expect(req("US Citizenship required: No").citizenship).toEqual({ value: "no", quote: "US Citizenship required: No", basis: "stated" });
  });
  it("a label with a negation in it cannot be read: unclear, sent to the model", () => {
    const t = "Not eligible for visa sponsorship: Yes";
    expect(req(t).sponsorship).toEqual({ value: "unclear", quote: t });
    expect(extractSignals(t).pending).toContainEqual({ kind: "sponsorship", sentence: t });
  });
  it("an application question in label form says nothing", () => {
    for (const t of ["Will you require visa sponsorship: No", "Do you need sponsorship? No", "Are you willing to relocate: Yes", "Have you held a security clearance: Yes"]) {
      for (const k of REQ_KINDS) expect(req(t)[k], `${t} ${k}`).toBeNull();
      expect(extractSignals(t).pending, t).toEqual([]);
    }
  });
  it("transfers alone in a label are unclear; a conditional answer stays yes", () => {
    expect(req("H-1B transfers: Yes").sponsorship).toEqual({ value: "unclear", quote: "H-1B transfers: Yes" });
    expect(value("Visa sponsorship: we're happy to discuss", "sponsorship")).toBe("yes");
  });
});
