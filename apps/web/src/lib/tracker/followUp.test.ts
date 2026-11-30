import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DRAFT_PATH } from "../connector/constants";
import { DRAFT_COPY } from "../connector/copy";
import { requestFollowUp } from "./followUp";

const FOLLOW = { subject: "Re: Product intern at Acme", body: "Following up on my note last week.", model: "m1" };
const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  logged.mockRestore();
});

describe("requestFollowUp: asks the drafts route for a follow-up to the saved first message", () => {
  it("sends the company, the person's agreement and follow_up, and reads the note", async () => {
    const f = answer(200, { follow_up: FOLLOW });
    expect(await requestFollowUp(812, f)).toEqual({ ok: true, value: FOLLOW });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(DRAFT_PATH);
    expect(JSON.parse(String(init.body))).toEqual({ company_id: 812, consent: true, follow_up: true });
  });

  it("gives the route's own line on a refusal, and a general one for an answer it does not know", async () => {
    expect(await requestFollowUp(812, answer(429, { error: DRAFT_COPY.limit }))).toEqual({ ok: false, message: DRAFT_COPY.limit });
    expect(await requestFollowUp(812, answer(200, { follow_up: { subject: "x" } }))).toEqual({ ok: false, message: DRAFT_COPY.failed });
    expect(logged).toHaveBeenCalled();
  });

  it("says so when the request never arrives", async () => {
    const f = vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    expect(await requestFollowUp(812, f)).toEqual({ ok: false, message: DRAFT_COPY.failed });
  });
});
