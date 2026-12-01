import { describe, expect, it } from "vitest";
import { rowToCard } from "../cards/rows";
import { row } from "../cards/testRow";
import type { CompanyCard, SavedCard } from "../cards/types";
import type { CompanyPage } from "../company/types";
import { CONNECTIONS_COPY } from "./copy";
import { CONNECTIONS_PATH, connectionsHref } from "./constants";
import { companyFromQuery, connectionFromPage, trackedStages } from "./lists";

const card = (companyId: number): CompanyCard => {
  const made = rowToCard({ ...row, company_id: companyId, name: `Company ${companyId}` });
  if (!made) throw new Error("the test row did not read");
  return made;
};
const saved = (companyId: number, decision: SavedCard["decision"], closedReason: SavedCard["closedReason"] = null): SavedCard => ({
  ...card(companyId), decision, decidedAt: "2026-11-30T10:00:00Z", closedReason, reachedOutAt: null, remindAt: null,
});
const page = (over: Partial<CompanyPage> = {}): CompanyPage => {
  const made = rowToCard(row, 200);
  if (!made) throw new Error("the test row did not read");
  return { card: made, bestRole: null, decision: null, decidedAt: null, ...over };
};

describe("connectionFromPage: an opened company as a card", () => {
  it("opens the role the page chose for the person, with its family", () => {
    const opened = connectionFromPage(page({ bestRole: "42" }));
    expect(opened.href).toBe("/companies/812?role=42");
    expect(opened.family).toBe("data");
  });

  it("falls back to the newest role, and keeps the published contact", () => {
    const opened = connectionFromPage(page());
    expect(opened.href).toBe("/companies/812?role=41");
    expect(opened.card.person?.contact).toBe("dana@acme.ai");
  });

  it("shows a tracker stage, but not a skipped company or one never decided", () => {
    expect(connectionFromPage(page({ decision: "reached_out" })).stage).toBe("Reached out");
    expect(connectionFromPage(page({ decision: "skipped" })).stage).toBeNull();
    expect(connectionFromPage(page()).stage).toBeNull();
  });
});

describe("trackedStages: what a tile says for a tracked company", () => {
  it("names every tracked company's stage, closed ones too", () => {
    const stages = trackedStages([saved(1, "saved"), saved(2, "interviewing"), saved(3, "closed", "no_reply")]);
    expect(stages.get(1)).toBe("Saved");
    expect(stages.get(2)).toBe("Interviewing");
    expect(stages.get(3)).toMatch(/^Closed/);
    expect(stages.has(4)).toBe(false);
  });
});

describe("companyFromQuery: ?company= on the address", () => {
  it("reads a positive whole number, the first when there are several", () => {
    expect(companyFromQuery("812")).toBe(812);
    expect(companyFromQuery(["7", "9"])).toBe(7);
  });

  it("is null for anything else", () => {
    for (const value of [undefined, null, "", "0", "-3", "1.5", "abc", "12abc", " 12", "1234567890123", []]) {
      expect(companyFromQuery(value as string | string[] | null | undefined), JSON.stringify(value)).toBeNull();
    }
  });
});

describe("Connections' address and words", () => {
  it("lives at /connections and opens on one company with ?company=", () => {
    expect(CONNECTIONS_PATH).toBe("/connections");
    expect(connectionsHref(812)).toBe("/connections?company=812");
  });

  it("counts and pluralises", () => {
    expect(CONNECTIONS_COPY.counted("Companies hiring", 1350)).toBe("Companies hiring · 1,350");
    expect(CONNECTIONS_COPY.openRoles(1)).toBe("1 open role");
    expect(CONNECTIONS_COPY.findAlumni(0)).toBe("Pick companies to find alumni");
    expect(CONNECTIONS_COPY.findAlumni(3)).toBe("Find alumni at 3 companies");
    expect(CONNECTIONS_COPY.left(1)).toBe("up to 1 search left today");
    expect(CONNECTIONS_COPY.full(0)).toMatch(/No alumni searches left today/);
  });

  it("never offers to look up or guess an email", () => {
    expect(JSON.stringify(CONNECTIONS_COPY)).not.toMatch(/guess|look up|find (an |their )?email/i);
  });
});
