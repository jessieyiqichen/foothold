import { describe, expect, it } from "vitest";
import { ASK_MAX_NAME, askHref, askSubject, askQuestion, publicLink, PUBLIC_SITE } from "./askAi";

const role = { companyName: "Figma", companyId: 4677, role: { id: "68783", title: "Product Manager, New Grad" } };
const noRole = { companyName: "Figma", companyId: 4677, role: null };

describe("askQuestion: only what any visitor can see", () => {
  it("names the role, the company and the public role page", () => {
    const q = askQuestion(role);
    expect(q).toContain("Product Manager, New Grad");
    expect(q).toContain("Figma");
    expect(q).toContain(`${PUBLIC_SITE}/roles/68783`);
  });

  it("asks about the company, with its page, when there is no role", () => {
    const q = askQuestion(noRole);
    expect(q).toContain(`${PUBLIC_SITE}/companies/4677`);
    expect(q).not.toContain("role at");
  });

  it("asks about the company when the role has no title (a Hacker News post)", () => {
    expect(askQuestion({ ...role, role: { id: "1", title: null } })).not.toContain("null");
  });

  it("always links to the public site, never a local or preview host", () => {
    expect(publicLink(role).startsWith("https://foothold.vercel.app/")).toBe(true);
  });

  it("cuts a very long title and folds line breaks", () => {
    const q = askQuestion({ ...role, role: { id: "1", title: `A\n${"x".repeat(500)}` } });
    expect(q).not.toContain("\n");
    expect(q).not.toContain("x".repeat(ASK_MAX_NAME));
  });
});

describe("askQuestion: what never goes in", () => {
  it("does not break a character in two when it cuts a long name (review: a cut emoji made encodeURIComponent throw)", () => {
    const q = askQuestion({ ...role, role: { id: "1", title: `${"x".repeat(119)}🚀 Engineer` } });
    expect(() => askHref("claude", q)).not.toThrow();
  });

  it("takes email addresses out of the title and the company name (signed in, titles are not stripped by the database)", () => {
    const q = askQuestion({ companyName: "Acme ops@acme.com", companyId: 1, role: { id: "1", title: "Founding Engineer | email jane.doe@acme.com" } });
    expect(q).not.toMatch(/@/);
    expect(q).toContain("Founding Engineer | email");
  });
});

describe("askHref", () => {
  it("opens Claude and ChatGPT with the question encoded in q", () => {
    const q = askQuestion(role);
    const claude = new URL(askHref("claude", q));
    const gpt = new URL(askHref("chatgpt", q));
    expect(claude.origin + claude.pathname).toBe("https://claude.ai/new");
    expect(gpt.origin + gpt.pathname).toBe("https://chatgpt.com/");
    expect(claude.searchParams.get("q")).toBe(q);
    expect(gpt.searchParams.get("q")).toBe(q);
  });

  it("carries nothing but q", () => {
    expect([...new URL(askHref("claude", "hi")).searchParams.keys()]).toEqual(["q"]);
  });
});

describe("askSubject", () => {
  it("keeps only the company's name and id and the role's id and title from the card", () => {
    const card = { name: "Figma", companyId: 4677, oneLiner: "x", score: 9, shared: ["sql"] };
    const r = { id: "7", title: "PM", shared: ["sql"], url: "https://x" };
    expect(askSubject(card, r)).toEqual({ companyName: "Figma", companyId: 4677, role: { id: "7", title: "PM" } });
    expect(askSubject(card, null).role).toBeNull();
  });
});
