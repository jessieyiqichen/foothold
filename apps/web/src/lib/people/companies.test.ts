import { describe, expect, it } from "vitest";
import { rowToCard } from "../cards/rows";
import { row } from "../cards/testRow";
import type { CompanyCard, SavedCard } from "../cards/types";
import { fail, ok } from "../profile/types";
import { isEmpty, peopleLists, peopleState } from "./companies";
import { countedHeading, PEOPLE_COPY } from "./copy";
import { PEOPLE_PATH } from "./constants";

const card = (companyId: number, name = `Company ${companyId}`): CompanyCard => {
  const made = rowToCard({ ...row, company_id: companyId, name });
  if (!made) throw new Error("the test row did not read");
  return made;
};
const saved = (companyId: number, decision: SavedCard["decision"], closedReason: SavedCard["closedReason"] = null): SavedCard => ({
  ...card(companyId), decision, decidedAt: "2026-11-30T10:00:00Z", closedReason, reachedOutAt: null, remindAt: null,
});

describe("peopleLists: the companies a person cares about, Tracker first", () => {
  it("keeps the Tracker's order and stage words, and leaves out closed companies", () => {
    const lists = peopleLists([saved(1, "reached_out"), saved(2, "closed", "passed"), saved(3, "saved")], []);
    expect(lists.tracker.map((c) => [c.card.companyId, c.stage])).toEqual([[1, "Reached out"], [3, "Saved"]]);
  });

  it("adds today's five after, without any company already tracked, closed ones included", () => {
    const lists = peopleLists([saved(1, "saved"), saved(2, "closed", "no_reply")], [card(2), card(4), card(1), card(5)]);
    expect(lists.today.map((c) => c.card.companyId)).toEqual([4, 5]);
    expect(lists.today.every((c) => c.stage === null)).toBe(true);
  });

  it("opens each company on its newest role, with that role's family for the alumni search", () => {
    const [first] = peopleLists([], [card(812)]).today;
    expect(first.href).toBe("/companies/812?role=41");
    expect(first.family).toBe("product");
  });

  it("opens a company with no open role on its page, with no family", () => {
    const bare: CompanyCard = { ...card(9), roles: [] };
    const [first] = peopleLists([], [bare]).today;
    expect(first.href).toBe("/companies/9");
    expect(first.family).toBeNull();
  });

  it("keeps the person Foothold holds for the company, as the poster published it", () => {
    const [first] = peopleLists([], [card(812)]).today;
    expect(first.card.person).toMatchObject({ name: "Dana Lee", contact: "dana@acme.ai", href: "mailto:dana@acme.ai", source: "hn" });
  });

  it("is empty only when both lists are", () => {
    expect(isEmpty(peopleLists([], []))).toBe(true);
    expect(isEmpty(peopleLists([saved(2, "closed", "passed")], []))).toBe(true);
    expect(isEmpty(peopleLists([], [card(4)]))).toBe(false);
  });
});

describe("peopleState: the page from its two reads", () => {
  it("fails the page when the Tracker does not load", () => {
    expect(peopleState(fail("no tracker"), ok([card(4)]))).toEqual({ kind: "failed", message: "no tracker" });
  });

  it("shows the Tracker and says so in its place when today's five does not load", () => {
    const state = peopleState(ok([saved(1, "saved")]), fail("no today"));
    expect(state).toMatchObject({ kind: "ready", todayFailed: "no today" });
    if (state.kind !== "ready") throw new Error("not ready");
    expect(state.lists.tracker).toHaveLength(1);
    expect(state.lists.today).toEqual([]);
  });

  it("is ready with both lists when both load", () => {
    const state = peopleState(ok([saved(1, "saved")]), ok([card(4)]));
    expect(state).toMatchObject({ kind: "ready", todayFailed: null });
  });
});

describe("the People page's words", () => {
  it("lives at /people and counts a section in its heading", () => {
    expect(PEOPLE_PATH).toBe("/people");
    expect(countedHeading(PEOPLE_COPY.tracker, 4)).toBe("From your Tracker · 4");
  });

  it("never offers to look up or guess an email", () => {
    expect(JSON.stringify(PEOPLE_COPY)).not.toMatch(/guess|look up|find (an |their )?email/i);
  });
});
