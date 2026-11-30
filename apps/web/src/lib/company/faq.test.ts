import { describe, expect, it } from "vitest";
import type { CardRole } from "../cards/types";
import type { Signals } from "../signals/types";
import { companyFaq, familySplit } from "./faq";

const NOW = new Date("2026-11-29T12:00:00Z");
let next = 0;
function role(over: Partial<CardRole> & { signals?: Signals } = {}): CardRole {
  next += 1;
  return { id: String(next), title: `Role ${next}`, url: "https://example.com", postedAt: "2026-11-20T00:00:00Z", family: "engineering", level: "unspecified", shared: [], ...over };
}
const salary = (min: number | null, max: number | null, extra: Partial<NonNullable<Signals["salary"]>> = {}): Signals =>
  ({ salary: { min, max, currency: "USD", period: "year", ote: false, quote: "q", ...extra } });
const visa = (value: "sponsors" | "no_sponsorship" | "citizens_only"): Signals => ({ visa: { value, quote: "q" } });
const years = (min: number, required: boolean): Signals => ({ years: { min, required, needs: required && min >= 3, quote: "q" } });
const keys = (roles: CardRole[]) => companyFaq("Figma", roles, NOW).map((item) => item.key);
const answer = (roles: CardRole[], key: string, total: number | null = null) =>
  companyFaq("Figma", roles, NOW, total).find((item) => item.key === key)?.answer;

describe("companyFaq: only questions the roles can answer", () => {
  it("has nothing for a company with no open role", () => {
    expect(companyFaq("Figma", [], NOW)).toEqual([]);
  });

  it("always answers the count and the levels; pay, visa and years only when a posting says", () => {
    expect(keys([role(), role()])).toEqual(["count", "levels", "posted"]);
    expect(keys([role({ signals: { ...salary(1, 2), ...visa("sponsors"), ...years(2, true) } })]))
      .toEqual(["count", "levels", "pay", "visa", "years", "posted"]);
  });

  it("leaves out when it last posted if no role has a date", () => {
    expect(keys([role({ postedAt: null })])).not.toContain("posted");
  });

  it("puts the company's name in its questions", () => {
    expect(companyFaq("Figma", [role()], NOW)[0].question).toBe("How many roles is Figma hiring for?");
  });
});

describe("the count", () => {
  it("counts the roles and names the biggest kinds of work", () => {
    const roles = [role(), role(), role({ family: "product" }), role({ family: "design" }), role({ family: "data" }), role({ family: "other" })];
    expect(answer(roles, "count")).toBe("6 open roles posted in the last 60 days: 2 in Engineering, 1 in Product, 1 in Data and analytics and 2 more");
    expect(answer([role()], "count")).toBe("1 open role posted in the last 60 days: 1 in Engineering");
  });

  it("takes the headline from the page's own count, so it matches the facts (review: unlabelled roles are not listed)", () => {
    expect(answer([role(), role({ family: "product" })], "count", 5)).toBe("5 open roles posted in the last 60 days: 1 in Product, 1 in Engineering and 3 more");
  });

  it("leaves out a listed role older than 60 days (the asked role on a role page)", () => {
    const roles = [role(), role({ postedAt: "2026-08-01T00:00:00Z", level: "entry" })];
    expect(answer(roles, "count")).toBe("1 open role posted in the last 60 days: 1 in Engineering");
    expect(answer(roles, "levels")).toBe("Of the 1 role, none says new grad, junior or intern in its title");
  });

  it("says the shares are of the roles listed here when that is fewer than the count", () => {
    expect(answer([role({ level: "entry" }), role()], "levels", 3)).toBe("Of the 2 roles listed here, 1 is a new grad or junior role, read from the job titles");
  });
});

describe("the levels", () => {
  it("splits new grad and intern roles out", () => {
    const roles = [role({ level: "entry" }), role({ level: "entry" }), role({ level: "intern" }), role()];
    expect(answer(roles, "levels")).toBe("Of the 4 roles, 2 are new grad or junior roles and 1 is an internship, read from the job titles");
    expect(answer([role({ level: "intern" }), role({ level: "intern" }), role()], "levels")).toBe("Of the 3 roles, 2 are internships, read from the job titles");
    expect(answer([role(), role()], "levels")).toBe("Of the 2 roles, none says new grad, junior or intern in its title");
  });
});

describe("the pay", () => {
  it("gives how many state pay and the yearly base range, with how many it covers", () => {
    const roles = [role({ signals: salary(120000, 150000) }), role({ signals: salary(140000, 210000) }), role()];
    expect(answer(roles, "pay")).toBe("Of the 3 roles, 2 state pay; 2 give a yearly base in USD, from $120k to $210k");
    expect(answer([role({ signals: salary(150000, 150000) })], "pay")).toBe("Of the 1 role, 1 states pay; 1 gives a yearly base in USD, $150k");
  });

  it("takes the commonest currency, not the first", () => {
    const roles = [role({ signals: salary(50000, 60000, { currency: "EUR" }) }), role({ signals: salary(150000, 160000) }), role({ signals: salary(170000, 210000) })];
    expect(answer(roles, "pay")).toBe("Of the 3 roles, 3 state pay; 2 give a yearly base in USD, from $150k to $210k");
  });

  it("keeps hourly and OTE pay out of the range, but counts them", () => {
    const roles = [role({ signals: salary(40, 50, { period: "hour" }) }), role({ signals: salary(200000, 300000, { ote: true }) })];
    expect(answer(roles, "pay")).toBe("Of the 2 roles, 2 state pay");
  });

  it("names a currency it has no sign for by its code", () => {
    expect(answer([role({ signals: salary(5000000, 6000000, { currency: "JPY" }) })], "pay")).toBe("Of the 1 role, 1 states pay; 1 gives a yearly base in JPY, from JPY 5000k to JPY 6000k");
  });
});

describe("the visa", () => {
  it("says who sponsors and who does not, and that the rest may be unread, not silent", () => {
    const roles = [role({ signals: visa("sponsors") }), role({ signals: visa("no_sponsorship") }), role({ signals: visa("citizens_only") }), role()];
    expect(answer(roles, "visa")).toBe("Of the 4 roles, 1 says it sponsors visas and 2 say they do not sponsor; Foothold found nothing on visas in the other 1");
  });

  it("reads well when nobody sponsors and nobody is left", () => {
    expect(answer([role({ signals: visa("no_sponsorship") })], "visa")).toBe("Of the 1 role, 1 says it does not sponsor");
  });
});

describe("the years", () => {
  it("tells roles that require the years from roles that only prefer them", () => {
    const roles = [role({ signals: years(5, true) }), role({ signals: years(5, false) }), role({ signals: years(1, true) }), role()];
    expect(answer(roles, "years")).toBe("Of the 4 roles, 1 requires 3 or more years and 1 prefers 3 or more; the other 2 ask for less, or Foothold found nothing");
  });

  it("says none asks for that much when every stated number is lower", () => {
    expect(answer([role({ signals: years(1, true) })], "years")).toBe("Of the 1 role, none asks for 3 or more years");
  });

  it("has no 'other' when every role asks", () => {
    expect(answer([role({ signals: years(4, true) }), role({ signals: years(3, true) })], "years")).toBe("Of the 2 roles, 2 require 3 or more years");
  });
});

describe("when it last posted", () => {
  it("says when the newest role was posted", () => {
    expect(answer([role({ postedAt: "2026-11-25T00:00:00Z" }), role({ postedAt: "2026-10-15T00:00:00Z" })], "posted")).toBe("4 days ago");
    expect(answer([role({ postedAt: "2026-11-29T01:00:00Z" })], "posted")).toBe("Today");
  });
});

describe("familySplit", () => {
  it("is empty when no role has a kind of work", () => {
    expect(familySplit([role({ family: null }), role({ family: "other" })], 2)).toBe("");
  });
});
