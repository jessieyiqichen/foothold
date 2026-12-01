// SYNTHETIC route answers; nothing here calls the route.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetAlumni, readFound, requestAlumni } from "./client";
import { ALUMNI_COPY } from "./copy";

const person = { name: "Jane Doe", headline: "PM - Acme", url: "https://www.linkedin.com/in/janedoe", school: "The University of Chicago" };
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("requestAlumni: one search a company while the tab is open", () => {
  beforeEach(() => forgetAlumni());

  it("keeps the answer for the company and asks only once", async () => {
    const fetcher = reply({ schools: ["The University of Chicago"], alumni: [person], team: [] });
    expect(await requestAlumni(7, "product", fetcher)).toEqual({ ok: true, value: { schools: ["The University of Chicago"], alumni: [person], team: [] } });
    await requestAlumni(7, "data", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await requestAlumni(8, null, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("sends searches for several companies one after another, never two at once, even after one fails", async () => {
    let running = 0;
    let most = 0;
    const fetcher = vi.fn(async (_: unknown, init?: RequestInit) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      if (String(init?.body).includes('"companyId":2')) throw new TypeError("offline");
      return new Response(JSON.stringify({ schools: [], alumni: [], team: [] }));
    }) as unknown as typeof fetch;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answers = await Promise.all([1, 2, 3].map((id) => requestAlumni(id, null, fetcher)));
    expect(most).toBe(1);
    expect(answers.map((a) => a.ok)).toEqual([true, false, true]);
  });

  it("passes the route's error on, and does not keep a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await requestAlumni(7, null, reply({ error: "That's today's searches used up. Try again tomorrow" }, 429)))
      .toEqual({ ok: false, message: "That's today's searches used up. Try again tomorrow" });
    expect(await requestAlumni(7, null, reply({ nope: true }))).toEqual({ ok: false, message: ALUMNI_COPY.failed });
    const thrown = vi.fn(async () => { throw new TypeError("offline"); }) as unknown as typeof fetch;
    expect(await requestAlumni(7, null, thrown)).toEqual({ ok: false, message: ALUMNI_COPY.failed });
  });
});

describe("readFound: the route's answer, checked", () => {
  it("refuses people of the wrong shape", () => {
    expect(readFound({ schools: [], alumni: [{ name: 1 }], team: [] })).toBeNull();
    expect(readFound({ schools: "x", alumni: [], team: [] })).toBeNull();
    expect(readFound({ schools: ["A", 3], alumni: [], team: [person] })).toEqual({ schools: ["A"], alumni: [], team: [person] });
  });
});
