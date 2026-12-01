import { describe, expect, it } from "vitest";
import type { CompanyRow } from "../companies/types";
import { appendRows, closeOne, startSearch, isSearched, monogram, MONOGRAM_COLOURS, openForSearch, openOne, tilesFromFound, tilesFromRows, togglePick, type Tile } from "./tiles";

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

describe("the companies opened above the tiles", () => {
  it("Find alumni puts the picked ones on top with their search on", () => {
    expect(openForSearch([{ companyId: 9, search: false }], [tile(1), tile(2)])).toEqual([
      { companyId: 1, search: true }, { companyId: 2, search: true }, { companyId: 9, search: false },
    ]);
  });

  it("a company open from Find people moves up and starts its search; one already searching stays", () => {
    const opened = [{ companyId: 5, search: true }, { companyId: 9, search: false }];
    expect(openForSearch(opened, [tile(9), tile(5)])).toEqual([{ companyId: 9, search: true }, { companyId: 5, search: true }]);
  });

  it("Find people opens a company once, on top, without searching", () => {
    const once = openOne([{ companyId: 1, search: true }], 7);
    expect(once).toEqual([{ companyId: 7, search: false }, { companyId: 1, search: true }]);
    expect(openOne(once, 7)).toEqual(once);
  });

  it("Look for alumni on an open card turns its search on, and only its", () => {
    const opened = [{ companyId: 1, search: false }, { companyId: 2, search: false }];
    expect(startSearch(opened, 2)).toEqual([{ companyId: 1, search: false }, { companyId: 2, search: true }]);
    expect(opened[1].search).toBe(false);
  });

  it("closes one, and knows which are searching", () => {
    const opened = [{ companyId: 1, search: true }, { companyId: 7, search: false }];
    expect(closeOne(opened, 1)).toEqual([{ companyId: 7, search: false }]);
    expect(isSearched(opened, 1)).toBe(true);
    expect(isSearched(opened, 7)).toBe(false);
  });
});
