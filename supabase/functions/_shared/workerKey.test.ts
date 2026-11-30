import { describe, expect, it } from "vitest";
import { callerAllowed, DENIED, keyFrom, viaDatabase, WORKER_KEY_HEADER } from "./workerKey";

const KEY = "0123456789abcdef".repeat(4);
const headers = (value?: string) => new Headers(value === undefined ? {} : { [WORKER_KEY_HEADER]: value });

describe("keyFrom", () => {
  it("reads a 64-character lower-case hex key from the header", () => {
    expect(keyFrom(headers(KEY))).toBe(KEY);
    expect(keyFrom(headers(`  ${KEY}  `))).toBe(KEY);
  });
  it("gives null for a missing, short, long or non-hex value, without asking the database", () => {
    for (const v of [undefined, "", "x", KEY.slice(1), `${KEY}0`, KEY.toUpperCase(), `${KEY.slice(1)}g`, `${KEY.slice(2)} 0`]) {
      expect(keyFrom(headers(v))).toBeNull();
    }
  });
});

describe("callerAllowed", () => {
  it("asks the database only with a well-formed key, and allows only on a true answer", async () => {
    const asked: string[] = [];
    const check = async (k: string) => { asked.push(k); return k === KEY; };
    expect(await callerAllowed(headers(KEY), check)).toBe(true);
    expect(await callerAllowed(headers("f".repeat(64)), check)).toBe(false);
    expect(await callerAllowed(headers("nope"), check)).toBe(false);
    expect(await callerAllowed(headers(), check)).toBe(false);
    expect(asked).toEqual([KEY, "f".repeat(64)]);
  });
  it("refuses when the check fails or answers anything but true", async () => {
    expect(await callerAllowed(headers(KEY), async () => { throw new Error("db down"); })).toBe(false);
    for (const answer of [null, "true", 1, undefined, {}]) {
      expect(await callerAllowed(headers(KEY), async () => answer as unknown as boolean)).toBe(false);
    }
  });
});

describe("DENIED", () => {
  it("is a 401 that says nothing about why", () => {
    expect(DENIED).toEqual({ status: 401, body: { ok: false, error: "unauthorized" } });
  });
});

describe("viaDatabase", () => {
  it("asks fh_worker_key_ok with the key and takes only a true answer", async () => {
    const calls: unknown[] = [];
    const db = { rpc: async (fn: string, args: Record<string, unknown>) => { calls.push([fn, args]); return { data: args.given === KEY, error: null }; } };
    expect(await viaDatabase(db)(KEY)).toBe(true);
    expect(await viaDatabase(db)("f".repeat(64))).toBe(false);
    expect(calls).toEqual([["fh_worker_key_ok", { given: KEY }], ["fh_worker_key_ok", { given: "f".repeat(64) }]]);
  });
  it("throws on a database error, so callerAllowed refuses", async () => {
    const db = { rpc: async () => ({ data: true, error: { message: "permission denied" } }) };
    await expect(viaDatabase(db)(KEY)).rejects.toThrow();
    expect(await callerAllowed(headers(KEY), viaDatabase(db))).toBe(false);
  });
});
