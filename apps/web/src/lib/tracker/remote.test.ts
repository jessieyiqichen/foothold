import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DECISIONS_TABLE } from "../cards/constants";
import type { CardsDb } from "../cards/remote";
import { remindLater, restoreDecision, setStage, TRACKER_COPY } from "./remote";

type Mode = "ok" | "refused" | "offline";

/** Records every write and answers as asked; no request leaves the test. */
function fakeDb(mode: Mode = "ok") {
  const calls: unknown[] = [];
  const answer = async () => {
    if (mode === "offline") throw new TypeError("Failed to fetch");
    return mode === "refused" ? { data: null, error: { message: "permission denied" } } : { data: null, error: null };
  };
  const db = {
    from: (table: string) => ({
      update: (values: unknown) => ({ eq: (column: string, value: unknown) => { calls.push(["update", table, values, column, value]); return answer(); } }),
      insert: (values: unknown) => { calls.push(["insert", table, values]); return answer(); },
    }),
  };
  return { db: db as unknown as CardsDb, calls };
}

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  logged.mockRestore();
});

describe("setStage: a stage set by hand on the row", () => {
  it("writes only the stage, so the database keeps the dates (an upsert carrying reached_out_at would restart the clock)", async () => {
    const { db, calls } = fakeDb();
    expect(await setStage(db, 812, "replied")).toEqual({ ok: true, value: null });
    expect(calls).toEqual([["update", DECISIONS_TABLE, { decision: "replied", closed_reason: null }, "company_id", 812]]);
  });

  it("writes Closed with its reason", async () => {
    const { db, calls } = fakeDb();
    await setStage(db, 812, "closed", "no_reply");
    expect(calls).toEqual([["update", DECISIONS_TABLE, { decision: "closed", closed_reason: "no_reply" }, "company_id", 812]]);
  });

  it("refuses Closed without a reason before asking the database", async () => {
    const { db, calls } = fakeDb();
    expect(await setStage(db, 812, "closed")).toEqual({ ok: false, message: TRACKER_COPY.changeFailed });
    expect(calls).toEqual([]);
  });
});

describe("remindLater: Remind me in 7 days", () => {
  it("writes the date only", async () => {
    const { db, calls } = fakeDb();
    const at = new Date("2026-12-06T15:00:00Z");
    expect(await remindLater(db, 812, at)).toEqual({ ok: true, value: null });
    expect(calls).toEqual([["update", DECISIONS_TABLE, { remind_at: at.toISOString() }, "company_id", 812]]);
  });
});

describe("restoreDecision: Undo after Remove puts the row back as it was", () => {
  it("inserts the stage, the reason and both dates", async () => {
    const { db, calls } = fakeDb();
    await restoreDecision(db, { companyId: 812, decision: "reached_out", closedReason: null, reachedOutAt: "2026-11-21T10:00:00Z", remindAt: null });
    expect(calls).toEqual([["insert", DECISIONS_TABLE, { company_id: 812, decision: "reached_out", closed_reason: null, reached_out_at: "2026-11-21T10:00:00Z", remind_at: null }]]);
  });
});

describe("failures", () => {
  it.each(["refused", "offline"] as const)("give a line to show and log the cause when the write is %s", async (mode) => {
    expect(await setStage(fakeDb(mode).db, 812, "offer")).toEqual({ ok: false, message: TRACKER_COPY.changeFailed });
    expect(await remindLater(fakeDb(mode).db, 812, new Date())).toEqual({ ok: false, message: TRACKER_COPY.changeFailed });
    expect(logged).toHaveBeenCalledTimes(2);
  });
});
