import { describe, expect, it } from "vitest";
import type { CardsDb } from "../cards/remote";
import type { SavedCard } from "../cards/types";
import { MATCHES_COPY } from "./copy";
import { companyOfRole, saveLabel, saveRole, trackedFrom } from "./save";

/** A database that answers the role lookup with `companyId` and records every decision written. */
function fakeDb(companyId: number | null, opts: { lookupFails?: boolean; writeFails?: boolean } = {}) {
  const writes: unknown[] = [];
  const db = {
    from(table: string) {
      if (table === "fh_postings") {
        return {
          select: () => ({
            eq: () => ({
              limit: async () => (opts.lookupFails ? { data: null, error: { message: "down" } } : { data: companyId === null ? [{ company_id: null }] : [{ company_id: companyId }], error: null }),
            }),
          }),
        };
      }
      return {
        upsert: async (row: unknown) => {
          writes.push(row);
          return opts.writeFails ? { data: null, error: { message: "down" } } : { data: null, error: null };
        },
      };
    },
    rpc: async () => ({ data: null, error: null }),
  } as unknown as CardsDb;
  return { db, writes };
}

const card = (companyId: number, decision: SavedCard["decision"], roleIds: string[]) =>
  ({ companyId, decision, roles: roleIds.map((id) => ({ id })) }) as unknown as SavedCard;

describe("trackedFrom", () => {
  it("lists tracked companies and their roles, leaving closed ones out", () => {
    const tracked = trackedFrom([card(1, "saved", ["10", "11"]), card(2, "reached_out", ["20"]), card(3, "closed", ["30"])]);
    expect([...tracked.companies]).toEqual([1, 2]);
    expect([...tracked.roles]).toEqual(["10", "11", "20"]);
  });
});

describe("saveRole", () => {
  it("looks up the role's company and saves it", async () => {
    const { db, writes } = fakeDb(7);
    expect(await saveRole(db, "123", new Set())).toEqual({ ok: true, value: 7 });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ company_id: 7, decision: "saved" });
  });
  it("never writes a company already in the Tracker, so a later stage is not put back to Saved", async () => {
    const { db, writes } = fakeDb(7);
    expect(await saveRole(db, "123", new Set([7]))).toEqual({ ok: true, value: 7 });
    expect(writes).toHaveLength(0);
  });
  it("writes nothing for a role with no company, or an id that is not a number", async () => {
    const none = fakeDb(null);
    expect(await saveRole(none.db, "123", new Set())).toEqual({ ok: true, value: null });
    expect(none.writes).toHaveLength(0);
    expect(await companyOfRole(none.db, "abc")).toEqual({ ok: true, value: null });
  });
  it("says it did not save when the lookup or the write fails", async () => {
    expect(await saveRole(fakeDb(7, { lookupFails: true }).db, "123", new Set())).toEqual({ ok: false, message: MATCHES_COPY.saveFailed });
    expect(await saveRole(fakeDb(7, { writeFails: true }).db, "123", new Set())).toEqual({ ok: false, message: MATCHES_COPY.saveFailed });
  });
});

describe("saveLabel", () => {
  it("names each state", () => {
    expect(["save", "saving", "saved", "failed"].map((s) => saveLabel(s as Parameters<typeof saveLabel>[0])))
      .toEqual(["Save", "Saving…", "Saved", "Save again"]);
  });
});
