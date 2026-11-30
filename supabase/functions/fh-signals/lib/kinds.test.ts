// The model task's kinds option (lead, 2026-11-29: "only run the visa part"). Synthetic rows only; no model call.
import { describe, expect, it } from "vitest";
import type { Pending, Signals } from "./extract.ts";
import { applyDecisionsFor, countableOnFailure, hasKinds, PENDING_KINDS, pickKinds, splitPending } from "./kinds.ts";
import { batchRequests } from "./model.ts";
import { NO_REQUIREMENTS } from "./requirements.ts";

const empty: Signals = { years: null, salary: null, visa: null, equity: null, k401: null, requirements: NO_REQUIREMENTS, pending: [] };
const yrs = (sentence: string, value: number): Pending => ({ kind: "years", sentence, value });
const req = (kind: "sponsorship" | "citizenship" | "opt_cpt" | "relocation", sentence: string): Pending => ({ kind, sentence });
const VISA_KINDS = ["sponsorship", "citizenship", "opt_cpt"];

describe("pickKinds", () => {
  it("is null when not given, the known kinds once each when given", () => {
    expect(pickKinds(undefined)).toBeNull();
    expect(pickKinds(["sponsorship", "citizenship", "opt_cpt", "sponsorship"])).toEqual(["sponsorship", "citizenship", "opt_cpt"]);
    expect(pickKinds(["years"])).toEqual(["years"]);
  });
  it("refuses anything else, so the call answers 400 rather than running on a guess", () => {
    for (const bad of [[], ["visa"], ["sponsorship", "salary"], "sponsorship", [1], null, {}, [...PENDING_KINDS, "x"]]) {
      expect(pickKinds(bad)).toBe("invalid");
    }
  });
});

describe("choosing rows", () => {
  it("a row whose only pending sentences are years is not chosen for the visa kinds", () => {
    expect(hasKinds([yrs("Spent 7+ years building ads.", 7)], VISA_KINDS)).toBe(false);
    expect(hasKinds([], VISA_KINDS)).toBe(false);
    expect(hasKinds([yrs("a", 5), req("sponsorship", "Visa sponsorship")], VISA_KINDS)).toBe(true);
    expect(hasKinds([req("relocation", "Relocation: maybe")], VISA_KINDS)).toBe(false);
  });
  it("only the chosen kinds' sentences go to the model", () => {
    const pending = [yrs("5+ years of product work, including 2+ years with LLMs.", 5), req("sponsorship", "Visa sponsorship"), req("citizenship", "Visa: US citizen / visa only")];
    const { send, keep } = splitPending(pending, VISA_KINDS);
    expect(send.map((p) => p.kind)).toEqual(["sponsorship", "citizenship"]);
    expect(keep).toEqual([pending[0]]);
    const items = batchRequests([{ id: 7, pending: send }]).flat();
    expect(items.some((it) => it.pending.kind === "years")).toBe(false);
    expect(items).toHaveLength(2);
  });
  it("without kinds everything is sent, as before", () => {
    const pending = [yrs("a", 5), req("sponsorship", "b")];
    expect(splitPending(pending, null)).toEqual({ send: pending, keep: [] });
  });
});

describe("applyDecisionsFor", () => {
  it("a row with years and sponsorship pending keeps its years sentences after a kinds run", () => {
    const y = yrs("5+ years of product work, including 2+ years with LLMs.", 5);
    const s = req("sponsorship", "Visa sponsorship");
    const row: Signals = {
      ...empty, years: { min: 2, required: true, quote: "2+ years of SQL." },
      requirements: { ...NO_REQUIREMENTS, sponsorship: { value: "unclear", quote: s.sentence } }, pending: [y, s],
    };
    const { signals, settled } = applyDecisionsFor(row, [{ pending: s, label: "yes" }], VISA_KINDS);
    expect(signals.pending).toEqual([y]);
    expect(signals.years).toEqual(row.years);
    expect(signals.requirements.sponsorship).toEqual({ value: "yes", quote: s.sentence });
    expect(signals.visa).toEqual({ value: "sponsors", quote: s.sentence });
    expect(settled).toBe(true);
  });
  it("a years decision that slipped into the reply is ignored for a kinds run", () => {
    const y = yrs("Looking for 8+ years, full-stack.", 8);
    const s = req("sponsorship", "We cannot sponsor new H-1B visas.");
    const row: Signals = { ...empty, pending: [y, s] };
    const { signals } = applyDecisionsFor(row, [{ pending: y, label: "required" }, { pending: s, label: "no" }], VISA_KINDS);
    expect(signals.years).toBeNull();
    expect(signals.pending).toEqual([y]);
    expect(signals.requirements.sponsorship).toEqual({ value: "no", quote: s.sentence });
    expect(signals.visa).toEqual({ value: "no_sponsorship", quote: s.sentence });
  });
  it("unsent requirement kinds keep their stored value and their pending sentence", () => {
    const r = req("relocation", "Relocation: case by case");
    const c = req("citizenship", "Visa: US citizen / visa only");
    const row: Signals = {
      ...empty, requirements: { ...NO_REQUIREMENTS, relocation: { value: "unclear", quote: r.sentence }, citizenship: { value: "unclear", quote: c.sentence, basis: "stated" } },
      pending: [r, c],
    };
    const { signals } = applyDecisionsFor(row, [{ pending: c, label: "yes" }], VISA_KINDS);
    expect(signals.requirements.relocation).toEqual(row.requirements.relocation);
    expect(signals.pending).toEqual([r]);
    expect(signals.requirements.citizenship?.value).toBe("yes");
    expect(signals.visa?.value).toBe("citizens_only");
  });
  it("sponsorship and citizenship settled together still agree on visa (the table's visa_agrees check)", () => {
    const s = req("sponsorship", "We sponsor visas.");
    const c = req("citizenship", "Must be a US citizen.");
    const row: Signals = {
      ...empty, requirements: { ...NO_REQUIREMENTS, sponsorship: { value: "unclear", quote: s.sentence }, citizenship: { value: "unclear", quote: c.sentence, basis: "stated" } },
      pending: [s, c],
    };
    const { signals } = applyDecisionsFor(row, [{ pending: s, label: "no" }, { pending: c, label: "yes" }], VISA_KINDS);
    expect(signals.requirements.sponsorship?.value).toBe("no");
    expect(signals.requirements.citizenship?.value).toBe("yes");
    expect(signals.visa?.value).toBe("citizens_only");
  });
});

describe("countableOnFailure", () => {
  it("a failed kinds request spends a try only on rows with nothing else waiting, so years are never cleared by it", () => {
    const rows = [
      { id: 1, pending: [req("sponsorship", "Visa sponsorship")] },
      { id: 2, pending: [yrs("a", 5), req("sponsorship", "b")] },
      { id: 3, pending: [req("citizenship", "c"), req("opt_cpt", "d")] },
    ];
    expect(countableOnFailure(rows, [1, 2, 3], VISA_KINDS)).toEqual([1, 3]);
    expect(countableOnFailure(rows, [2], VISA_KINDS)).toEqual([]);
  });
  it("without kinds every failed row spends a try, as before", () => {
    const rows = [{ id: 2, pending: [yrs("a", 5), req("sponsorship", "b")] }];
    expect(countableOnFailure(rows, [2], null)).toEqual([2]);
  });
});
