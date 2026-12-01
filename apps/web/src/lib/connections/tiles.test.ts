import { describe, expect, it } from "vitest";
import type { CompanyRow } from "../companies/types";
import { appendRows, closeOne, monogram, MONOGRAM_COLOURS, openForSearch, pickedElsewhere, tileFromTracked, tilesFromFound, tilesFromRows, togglePick, type Tile } from "./tiles";

const companyRow = (companyId: number, openRoles = 2): CompanyRow => ({
  companyId, name: `Company ${companyId}`, oneLiner: null, stage: null, batch: null, investors: [], openRoles, lastPostedAt: null,
});
const tile = (companyId: number): Tile => ({ companyId, name: `Company ${companyId}`, oneLiner: null, stage: null, openRoles: null });
const stages = new Map([[2, "Reached out"]]);

describe("tiles", () => {
  it("carry a tracked company's stage, and how many roles are open", () => {
    expect(tilesFromRows([companyRow(1, 1), companyRow(2)], stages).map((t) => [t.stage, t.openRoles])).toEqual([[null, 1], ["Reached out", 2]]);
  });

  it("from a name search carry the one-liner and stage, and no role count", () => {
    const found = [{ companyId: 2, name: "B", oneLiner: "b" }, { companyId: 3, name: "C", oneLiner: "c does things" }];
    expect(tilesFromFound(found, stages).map((t) => [t.oneLiner, t.stage, t.openRoles])).toEqual([["b", "Reached out", null], ["c does things", null, null]]);
  });

  it("get an initial and a colour that depend only on the name", () => {
    expect(monogram("Zoox").letter).toBe("Z");
    expect(monogram("  1Password").letter).toBe("1");
    expect(monogram("ébauche").letter).toBe("É");
    expect(monogram("—").letter).toBe("·");
    expect(monogram("Zoox")).toEqual(monogram("Zoox"));
    expect(MONOGRAM_COLOURS).toContain(monogram("GoFundMe").colour);
    const colours = new Set(["GoFundMe", "Illumio", "Zoox", "Qonto", "DriveWealth", "Fever", "Despegar", "GitLab"].map((n) => monogram(n).colour));
    expect(colours.size).toBeGreaterThan(2);
  });

  it("add the next page without a company already shown", () => {
    expect(appendRows([companyRow(1), companyRow(2)], [companyRow(2), companyRow(3)]).map((r) => r.companyId)).toEqual([1, 2, 3]);
  });
});

describe("togglePick: never more picks than searches left", () => {
  it("picks, then unpicks on a second press", () => {
    const once = togglePick([], tile(1), 2);
    expect(once).toEqual({ picked: [tile(1)], full: false });
    expect(togglePick(once.picked, tile(1), 2)).toEqual({ picked: [], full: false });
  });

  it("refuses a pick past the searches left, and says so", () => {
    expect(togglePick([tile(1), tile(2)], tile(3), 2)).toEqual({ picked: [tile(1), tile(2)], full: true });
    expect(togglePick([], tile(1), 0)).toEqual({ picked: [], full: true });
  });

  it("still unpicks when full", () => {
    expect(togglePick([tile(1), tile(2)], tile(2), 2)).toEqual({ picked: [tile(1)], full: false });
  });

  it("never changes the list it was given", () => {
    const picked = [tile(1)];
    togglePick(picked, tile(2), 5);
    expect(picked).toEqual([tile(1)]);
  });
});

describe("the companies whose alumni are shown", () => {
  it("Find alumni puts the picked ones on top, once each", () => {
    expect(openForSearch([9], [tile(1), tile(9), tile(2)])).toEqual([1, 2, 9]);
  });

  it("closes one", () => {
    expect(closeOne([1, 7], 1)).toEqual([7]);
  });

  it("keeps picks that are not among the cards shown, so they stay in sight", () => {
    expect(pickedElsewhere([tile(1), tile(5)], [tile(1), tile(2)])).toEqual([tile(5)]);
  });

  it("makes a tracked company a card to pick, with its stage", () => {
    expect(tileFromTracked({ companyId: 4, name: "Acme", oneLiner: "acme", roles: [1, 2] }, "Saved"))
      .toEqual({ companyId: 4, name: "Acme", oneLiner: "acme", stage: "Saved", openRoles: 2 });
  });
});
