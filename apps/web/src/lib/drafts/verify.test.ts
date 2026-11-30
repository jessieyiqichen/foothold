import { describe, expect, it } from "vitest";
import { checkDraft, quotedIn, wordCount } from "./verify";

const resume = "Built Nous, a cognitive-profile app\nthat turns  interviews into structured insight.\nShipped RAG evals for a lecture assistant.";
const company = "Bolna builds voice AI agents for Indian businesses, in 10 languages.";

describe("quotedIn: a quote must appear word for word in its source", () => {
  it("finds a quote across line breaks and runs of spaces, ignoring case", () => {
    expect(quotedIn("turns interviews into structured insight", resume)).toBe(true);
    expect(quotedIn("Shipped RAG evals", resume)).toBe(true);
    expect(quotedIn("VOICE AI AGENTS for Indian businesses", company)).toBe(true);
  });
  it("tolerates curly quotes and dashes the model may swap in", () => {
    expect(quotedIn("cognitive‐profile app", resume)).toBe(true);
  });
  it("refuses a paraphrase, a quote that adds a word, and one too short to mean anything", () => {
    expect(quotedIn("turns interviews into insight", resume)).toBe(false);
    expect(quotedIn("Shipped RAG evals and fine-tuning", resume)).toBe(false);
    expect(quotedIn("RAG", resume)).toBe(false);
    expect(quotedIn("", resume)).toBe(false);
  });
});

describe("checkDraft", () => {
  const ok = {
    subject: "Voice agents and evals",
    // Opens in the first person, as every draft must (2026-11-21)
    body: `I built ${Array.from({ length: 90 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  it("passes a draft whose quotes are real and whose body is a short email", () => {
    expect(checkDraft(ok, { resume, company })).toEqual([]);
  });
  it("names every problem", () => {
    const bad = { ...ok, resumeQuote: "Led a team of 40", companyQuote: "the leading platform", body: "Hi", subject: "" };
    expect(checkDraft(bad, { resume, company })).toEqual([
      "the subject is empty",
      "the body has 1 words; it must have 40 to 160",
      'the first sentence must be in the first person ("I\'m ..."), not about the writer in the third person',
      "the resume quote is not word for word in the resume",
      "the company quote is not word for word in the company description",
    ]);
  });
  it("refuses an email address or a link in the body: the user adds their own", () => {
    expect(checkDraft({ ...ok, body: `${ok.body} me@x.com` }, { resume, company })).toContain("the body must not contain an email address or a link");
    expect(checkDraft({ ...ok, body: `${ok.body} https://x.com` }, { resume, company })).toContain("the body must not contain an email address or a link");
  });
  it("counts words", () => {
    expect(wordCount("  one two\nthree ")).toBe(3);
  });
});

describe("checkDraft: what a hostile company text could make the model write (review, 2026-11-16)", () => {
  const base = {
    subject: "Voice agents and evals",
    // Opens in the first person, as every draft must (2026-11-21)
    body: `I built ${Array.from({ length: 90 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  const problems = (d: Partial<typeof base>) => checkDraft({ ...base, ...d }, { resume, company });
  it("refuses a link or an address in the subject", () => {
    expect(problems({ subject: "Re: https://acme-careers.co/verify" })).toContain("the subject must not contain an email address or a link");
    expect(problems({ subject: "write ops@evil.example" })).toContain("the subject must not contain an email address or a link");
  });
  it("refuses bare domains and short links in the body", () => {
    expect(problems({ body: `${base.body} confirm at acme-careers.co/verify` })).toContain("the body must not contain an email address or a link");
    expect(problems({ body: `${base.body} or bit.ly/x9` })).toContain("the body must not contain an email address or a link");
  });
  it("refuses a phone number in the body", () => {
    expect(problems({ body: `${base.body} call me at +1 (312) 555-0199` })).toContain("the body must not contain a phone number");
    expect(problems({ body: `${base.body} 312.555.0199` })).toContain("the body must not contain a phone number");
  });
  it("keeps ordinary numbers and words with dots", () => {
    expect(problems({ body: `${base.body} in 10 languages, 2027, Node.js and e.g. evals` })).toEqual([]);
  });
  it("caps the subject, the body and each quote in characters", () => {
    expect(problems({ subject: "x".repeat(151) })).toContain("the subject is longer than 150 characters");
    expect(problems({ body: `${base.body} ${"y".repeat(1600)}` })).toContain("the body is longer than 1500 characters");
    expect(problems({ resumeQuote: "Shipped RAG evals for a lecture assistant".padEnd(301, "x") })).toContain("a quote is longer than 300 characters");
  });
});

// A real draft for Figma (2026-11-17) opened "Hello, I am a product manager" for a student who had interned as a PM,
// and leaned on "reaching out because I have long admired": the user asked for drafts that state who they are
// truthfully and do not read like a template
describe("checkDraft: who the writer says they are, and stock phrases", () => {
  const base = {
    subject: "Voice agents and evals",
    // Opens in the first person, as every draft must (2026-11-21)
    body: `I built ${Array.from({ length: 90 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  // Placed after the opening, so these test the claim and the phrase, not how the email opens
  const problems = (body: string) => checkDraft({ ...base, body: `${base.body}. ${body}` }, { resume, company });

  it("refuses a job title claimed as the writer's own", () => {
    for (const claim of ["Hello, I am a product manager with an economics background.", "I'm a data scientist.", "As a software engineer, I", "I am an experienced PM"]) {
      expect(problems(claim).some((p) => p.startsWith("the body calls the writer"))).toBe(true);
    }
  });
  // The v2 walkthrough (2026-11-30): "I'm a computer science and economics student ... and the Product Manager for this
  // role" passed, because the claim was the role's own title, not one of the usual job words
  const withRole = (body: string) => checkDraft({ ...base, body: `${base.body}. ${body}` }, { resume, company, roles: ["Product Manager"] });
  it("refuses the role's own title claimed as the writer's", () => {
    for (const claim of [
      "I'm a computer science and economics student at Northfield University and the Product Manager for this role.",
      "I'm the Product Manager you are looking for.",
      "I am your next Product Manager.",
      "I could be the Product Manager for this team.",
    ]) {
      expect(withRole(claim).some((p) => p.startsWith("the body calls the writer")), claim).toBe(true);
    }
  });
  it("keeps the role's title when it names the role, not the writer", () => {
    for (const ok of [
      "I'm applying for the Product Manager role at Mercor.",
      "I'd like to hear how the Product Manager team works.",
      "The Product Manager posting asks for user research, which I did for 12 interviews.",
      "I'm a student, and the Product Manager opening fits what I did as an intern.",
      // Review, 2026-11-30: teammates and hopes are not claims
      "I shipped it with two engineers and a Product Manager in six weeks.",
      "I worked with a designer and a product manager on the onboarding flow.",
      "I met your team and a product manager at the career fair.",
      "I'd love to hear how you and the Product Manager split the work.",
      "I want to learn what it takes to be a Product Manager at a startup.",
      "I hope to be a product manager one day.",
    ]) {
      expect(withRole(ok).filter((p) => p.startsWith("the body calls the writer")), ok).toEqual([]);
    }
  });
  it("keeps a title in a true frame: an intern, a student, a role at the company", () => {
    for (const ok of ["As a PM intern at Droi I shipped", "I am a master's student who interned as a product manager.", "Your product manager role caught my eye"]) {
      expect(problems(ok)).toEqual([]);
    }
  });
  it("names each stock phrase it finds", () => {
    expect(problems("I am reaching out because I have long admired Figma.")).toEqual([
      'the body uses the stock phrase "reaching out"', 'the body uses the stock phrase "long admired"',
    ]);
    expect(problems("I hope this email finds you well. I am passionate about AI")).toEqual([
      'the body uses the stock phrase "hope this email finds you well"', 'the body uses the stock phrase "passionate about"',
    ]);
  });
});

// The user, 2026-11-17: the draft read like a student introducing themself, not someone after a role. A draft now
// names one role the company is hiring for, opens with it, and asks for a short chat; it never asks for a referral
describe("checkDraft: a draft about one role, asking for a chat", () => {
  const base = {
    subject: "Applied Data Researcher: built AI eval sets",
    body: `I saw you are hiring an Applied Data Researcher. ${Array.from({ length: 80 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  const roles = ["Applied Data Researcher", "PhD Intern, AI Applied Scientist (2027)"];
  const problems = (d: Partial<typeof base>) => checkDraft({ ...base, ...d }, { resume, company, roles });

  it("passes a draft that names a role", () => {
    expect(problems({})).toEqual([]);
  });
  it("accepts a role named without its year or other brackets, or by one part of a long title", () => {
    expect(problems({ body: `Your AI Applied Scientist opening caught my eye. ${base.body}` .replace("an Applied Data Researcher", "a researcher") })).toEqual([]);
  });
  it("refuses a draft that names none of the roles", () => {
    expect(problems({ body: base.body.replace("Applied Data Researcher", "role") })).toContain(
      'the body must name one of the roles they hire for: "Applied Data Researcher"; "PhD Intern, AI Applied Scientist (2027)"',
    );
  });
  it("has nothing to require when no role is known", () => {
    expect(checkDraft({ ...base, body: base.body.replace("Applied Data Researcher", "role") }, { resume, company, roles: [] })).toEqual([]);
  });
  it("refuses a request for a referral", () => {
    for (const ask of ["Could you refer me to the hiring manager?", "Would you be open to a referral?", "I'd be grateful if you could pass my resume along"]) {
      expect(problems({ body: `${base.body} ${ask}` })).toContain("the body must not ask for a referral; ask only for a short chat");
    }
  });
  // The user, 2026-11-17: the opening says who the writer is, short and direct, together with the role
  it("accepts a one-line self-introduction that leads to the role", () => {
    const opening = "I'm a UChicago master's student who interned as a PM, writing about your Applied Data Researcher role.";
    expect(problems({ body: `${opening} ${base.body}` })).toEqual([]);
  });
});

// A real draft, 2026-11-21: "An M.A. student ... is writing to apply" and the company's own "faster, better, and
// cheaper, at scale" pasted in
describe("checkDraft: written by the person, in their own words", () => {
  const base = {
    subject: "Voice agents and evals",
    body: `I'm a student writing about your Product Manager role. ${Array.from({ length: 60 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  const problems = (d: Partial<typeof base>) => checkDraft({ ...base, ...d }, { resume, company });
  it("passes a first-person opening, after a greeting too", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ body: `Hi Dana, ${base.body}` })).toEqual([]);
  });
  it("refuses a third-person opening", () => {
    expect(problems({ body: `An M.A. student is writing about your Product Manager role. ${base.body}` }))
      .toContain('the first sentence must be in the first person ("I\'m ..."), not about the writer in the third person');
  });
  it("refuses the company's own words pasted in", () => {
    expect(problems({ body: `${base.body} You build voice AI agents for Indian businesses.` }))
      .toContain("the body reuses the company's own words (\"voice ai agents for indian businesses\"); say what they do in a few words of your own, or leave it out");
  });
});

// The eval's baseline, 2026-11-22: "Owned a new content module from proposal to launch..." (a resume line with no
// subject) and "Figma helps product teams create, test, and ship better designs, faster." (their copy, lightly changed)
describe("checkDraft: no resume lines, no company copy", () => {
  const company2 = "Figma helps the entire product team create, test, and ship better designs, faster.";
  const base = {
    subject: "Applied Data Researcher: evals",
    body: `I'm a student writing about your Applied Data Researcher role. ${Array.from({ length: 60 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant",
    companyQuote: "voice AI agents for Indian businesses",
  };
  const fromFigma = "the entire product team create";
  const problems = (body: string, c = company, quote = base.companyQuote) => checkDraft({ ...base, body, companyQuote: quote }, { resume, company: c });
  it("refuses a sentence that starts with a resume verb and has no subject", () => {
    expect(problems(`${base.body}. Owned a new content module from proposal to launch.`))
      .toContain('a sentence starts "Owned" with no subject, like a resume line; write it as "I owned ..."');
    expect(problems(`${base.body}. I owned a new content module from proposal to launch.`)).toEqual([]);
  });
  it("refuses six words in a row from the company's own text, even lightly changed around them", () => {
    expect(problems(`${base.body}. Figma helps product teams create, test, and ship better designs, faster.`, company2, fromFigma))
      .toContain("the body reuses the company's own words (\"create test and ship better designs\"); say what they do in a few words of your own, or leave it out");
  });
  it("keeps a shorter echo of the company's words", () => {
    expect(problems(`${base.body}. I like how you ship better designs.`, company2, fromFigma)).toEqual([]);
  });
});

// Research, 2026-11-22: short subjects, and the generic openers recruiters ignore (First Round)
describe("checkDraft: subject length and generic openers", () => {
  const base = {
    subject: "Applied Data Researcher: evals",
    body: `I'm a student writing about your Applied Data Researcher role. ${Array.from({ length: 60 }, (_, i) => `w${i}`).join(" ")}`,
    resumeQuote: "Shipped RAG evals for a lecture assistant", companyQuote: "voice AI agents for Indian businesses",
  };
  it("refuses a subject longer than eight words", () => {
    expect(checkDraft({ ...base, subject: "Applied Data Researcher: I built a thirty question eval set" }, { resume, company })).toContain("the subject has 10 words; keep it to 8");
  });
  it("does not count a bracketed year or a lone dash as words (live, 2026-11-29: a long role title)", () => {
    const subject = "Product Manager, New Grad (2027) - Amsterdam: AI evals";
    expect(checkDraft({ ...base, subject }, { resume, company }).filter((p) => p.startsWith("the subject has"))).toEqual([]);
    expect(checkDraft({ ...base, subject: `${subject} and data pipelines` }, { resume, company })).toContain("the subject has 10 words; keep it to 8");
  });
  it("refuses an apology or a generic opener", () => {
    expect(checkDraft({ ...base, body: `${base.body}. Sorry to bother you.` }, { resume, company })).toContain('the body uses the stock phrase "sorry to bother"');
  });
});

// The v2 walkthrough's draft (2026-11-30) glued the posting's words onto the resume line: "...shipped with two engineers to
// own product and feature lifecycles end-to-end for your talent platform"
describe("checkDraft: the posting's words are not pasted into the email", () => {
  const posting = "You will own product and feature lifecycles end-to-end, from discovery to launch. 2+ years as a Product Manager.";
  const body = (middle: string) => `I'm a student at Northfield University, writing about your Product Manager role. ${middle} Would 15 minutes on the role be worth your time? No worries if not. ${Array.from({ length: 30 }, (_, i) => `w${i}`).join(" ")}`;
  const check = (middle: string) => checkDraft({ subject: "Product Manager: user interviews", body: body(middle), resumeQuote: "Ran 12 user interviews", companyQuote: "voice AI agents for Indian businesses" }, { resume, company, posting, roles: ["Product Manager"] });

  it("refuses six words in a row from the posting", () => {
    const problems = check("I ran 12 user interviews and shipped with two engineers to own product and feature lifecycles end-to-end.");
    expect(problems.some((p) => p.startsWith("the body reuses the posting's own words"))).toBe(true);
  });

  it("keeps the role's own title, even where the posting repeats it", () => {
    const problems = check("I ran 12 user interviews for a dashboard my team shipped, which is the kind of work a Product Manager does here.");
    expect(problems.filter((p) => p.startsWith("the body reuses the posting's own words"))).toEqual([]);
  });

  it("checks nothing when there is no posting", () => {
    const d = { subject: "Product Manager: user interviews", body: body("I ran 12 user interviews to own product and feature lifecycles end-to-end."), resumeQuote: "Ran 12 user interviews", companyQuote: "voice AI agents for Indian businesses" };
    expect(checkDraft(d, { resume, company, roles: ["Product Manager"] }).filter((p) => p.startsWith("the body reuses the posting's own words"))).toEqual([]);
  });
});
