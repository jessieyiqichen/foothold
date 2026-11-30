import { describe, expect, it } from "vitest";
import { keepSaved } from "./keptToday";

const card = (companyId: number) => ({ companyId, name: `c${companyId}` });

describe("keepSaved: a company saved on Today stays where it was (user, 2026-11-30, option A)", () => {
  it("puts a saved card back at the place it had, among the newly read ones", () => {
    // Read again after saving 2 (it was second): the database no longer lists it
    expect(keepSaved([card(1), card(3), card(4)], [{ card: card(2), index: 1 }]).map((c) => c.companyId)).toEqual([1, 2, 3, 4]);
  });
  it("keeps several in their order, and one saved at the end stays last", () => {
    expect(keepSaved([card(2), card(4)], [{ card: card(1), index: 0 }, { card: card(3), index: 2 }, { card: card(5), index: 4 }]).map((c) => c.companyId)).toEqual([1, 2, 3, 4, 5]);
  });
  it("never shows a company twice when the new read still lists it", () => {
    expect(keepSaved([card(1), card(2)], [{ card: card(2), index: 1 }]).map((c) => c.companyId)).toEqual([1, 2]);
  });
  it("shows the saved ones alone when nothing else is left", () => {
    expect(keepSaved([], [{ card: card(7), index: 3 }]).map((c) => c.companyId)).toEqual([7]);
  });
  it("changes nothing when nothing was saved", () => {
    const read = [card(1), card(2)];
    expect(keepSaved(read, [])).toEqual(read);
  });
});
