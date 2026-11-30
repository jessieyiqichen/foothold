import { describe, expect, it, vi } from "vitest";
import { FOLLOW_UP_WORDS, followUpProblems, generateFollowUp, type FollowUpInput } from "./followUp";

const input: FollowUpInput = {
  company: "Bolna",
  first: {
    subject: "Product Manager: shipped RAG evals",
    body: "I'm a UChicago student who built evals for a lecture assistant, cutting wrong answers by 30%. Would 15 minutes on the Product Manager role be worth your time? No worries if not.",
  },
};
const words = (n: number) => Array.from({ length: n }, () => "plain").join(" ");
const good = `Following up on my note last week about the Product Manager role. ${words(30)} Would 15 minutes still work? No worries if not.`;
const reply = (json: unknown) => new Response(JSON.stringify({ output_text: JSON.stringify(json) }), { status: 200 });
const sentOf = (f: { mock: { calls: unknown[] } }, i: number) => JSON.parse(String((f.mock.calls[i] as [string, RequestInit])[1].body));

describe("followUpProblems: a short second note that adds nothing new", () => {
  it("passes a short note in plain words", () => {
    expect(followUpProblems(good, input)).toEqual([]);
  });

  it("refuses one that is too long or too short", () => {
    expect(FOLLOW_UP_WORDS).toEqual({ min: 25, max: 90 });
    expect(followUpProblems(words(120), input).join()).toContain("at most 90 words");
    expect(followUpProblems("Just checking in.", input).join()).toContain("at least 25 words");
  });

  it("refuses a number the first message did not have, a link, an address, and the AI tells", () => {
    expect(followUpProblems(`${good} We grew 40% last year.`, input).join()).toContain('the number "40%"');
    expect(followUpProblems(`${good} We cut wrong answers by 30%.`, input)).toEqual([]);
    expect(followUpProblems(`${good} See https://x.io`, input).join()).toContain("link");
    expect(followUpProblems(`${good} Write to me at a@b.co`, input).join()).toContain("email address");
    expect(followUpProblems(`${good} I want to delve into it.`, input).join()).toContain("delve");
  });
});

describe("generateFollowUp", () => {
  it("writes from the first message, keeps its subject as a reply, and names the model", async () => {
    const f = vi.fn(async () => reply({ body: good })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
    const r = await generateFollowUp(input, { apiKey: "k", fetch: f, models: ["m1"] });
    expect(r).toEqual({ ok: true, draft: { subject: "Re: Product Manager: shipped RAG evals", body: good, model: "m1" } });
    expect(sentOf(f, 0).input).toContain("<first>");
    expect(sentOf(f, 0).input).toContain("cutting wrong answers by 30%");
  });

  it("asks again with the problems named, and is unverified if no answer passes", async () => {
    const f = vi.fn(async () => reply({ body: words(150) })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
    expect(await generateFollowUp(input, { apiKey: "k", fetch: f, models: ["m1"] })).toEqual({ ok: false, reason: "unverified" });
    expect(sentOf(f, 1).input).toContain("YOUR LAST ANSWER WAS REFUSED");
  });

  it("is bad input without a first message, and unavailable without a key", async () => {
    expect(await generateFollowUp({ ...input, first: { subject: "", body: " " } }, { apiKey: "k" })).toEqual({ ok: false, reason: "bad_input" });
    expect(await generateFollowUp(input, { apiKey: "" })).toEqual({ ok: false, reason: "unavailable" });
  });

  it("does not stack Re: on a subject that already has it", async () => {
    const f = vi.fn(async () => reply({ body: good })) as unknown as typeof fetch;
    const r = await generateFollowUp({ ...input, first: { ...input.first, subject: "Re: hello" } }, { apiKey: "k", fetch: f, models: ["m1"] });
    expect(r.ok && r.draft.subject).toBe("Re: hello");
  });
});
