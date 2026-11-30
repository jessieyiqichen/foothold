import { describe, expect, it } from "vitest";
import { GENERIC_ERROR, reply } from "./reply";

describe("reply", () => {
  it("records a call that wrote something, and shows the caller its result", () => {
    expect(reply({ task: "tag", ok: true, written: 3, out: { tagged: 3 }, ms: 40 })).toEqual({
      record: true, status: 200, body: { task: "tag", ok: true, written: 3, tagged: 3, ms: 40 },
    });
  });
  it("records nothing for a call that wrote nothing and did not fail", () => {
    expect(reply({ task: "refresh", ok: true, written: 0, out: { claimed: 0 }, ms: 5 })).toEqual({
      record: false, status: 200, body: { task: "refresh", ok: true, written: 0, claimed: 0, ms: 5 },
    });
  });
  it("records every failure, but tells the caller only that it failed", () => {
    const r = reply({ task: "ats", ok: false, written: 12, out: { claimed: 25, errors: ["fh_postings (Acme): duplicate key"] }, ms: 9 });
    expect(r).toEqual({ record: true, status: 502, body: { task: "ats", ok: false, written: 12, error: GENERIC_ERROR } });
    expect(JSON.stringify(r.body)).not.toMatch(/Acme|duplicate/);
  });
  it("records a call that did its work even when it changed no row, when the worker says so", () => {
    expect(reply({ task: "people", ok: true, written: 0, out: {}, ms: 1, did: true }).record).toBe(true);
    expect(reply({ task: "people", ok: true, written: 0, out: {}, ms: 1, did: false }).record).toBe(false);
    expect(reply({ task: "tag", ok: true, written: 2, out: {}, ms: 1, did: false }).record).toBe(true);
  });
  it("does not let the result overwrite the fixed fields", () => {
    const r = reply({ task: "vc", ok: true, written: 2, out: { ok: false, task: "x", written: 99 }, ms: 1 });
    expect(r.body).toMatchObject({ task: "vc", ok: true, written: 2 });
  });
});
