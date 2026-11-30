import { describe, expect, it } from "vitest";
import type { CardRole } from "../cards/types";
import type { Signals } from "../signals/types";
import { countedRoles, earlyFact, visaFact } from "./faq";

const NOW = new Date("2026-11-29T12:00:00Z");
let next = 0;
function role(over: Partial<CardRole> & { signals?: Signals } = {}): CardRole {
  next += 1;
  return { id: String(next), title: `Role ${next}`, url: "https://example.com", postedAt: "2026-11-20T00:00:00Z", family: "engineering", level: "unspecified", shared: [], ...over };
}
const visa = (value: "sponsors" | "no_sponsorship" | "citizens_only"): Signals => ({ visa: { value, quote: "q" } });

describe("countedRoles", () => {
  it("keeps roles from the last 60 days and undated ones, drops older ones", () => {
    const roles = [role(), role({ postedAt: null }), role({ postedAt: "2026-08-01T00:00:00Z" })];
    expect(countedRoles(roles, NOW)).toHaveLength(2);
  });
});

describe("visaFact", () => {
  it("counts yes and no out of every counted role", () => {
    const roles = [role({ signals: visa("sponsors") }), role({ signals: visa("no_sponsorship") }), role({ signals: visa("citizens_only") }), role()];
    expect(visaFact(roles, NOW)).toBe("Of 4 roles, 1 says yes and 2 say no");
  });

  it("names only the side that is said", () => {
    expect(visaFact([role({ signals: visa("sponsors") }), role({ signals: visa("sponsors") })], NOW)).toBe("Of 2 roles, 2 say yes");
    expect(visaFact([role({ signals: visa("no_sponsorship") })], NOW)).toBe("Of 1 role, 1 says no");
  });

  it("prefers the requirements reading, and leaves out unclear", () => {
    const req = (value: "yes" | "no" | "unclear" | "not_stated"): Signals => ({
      requirements: {
        sponsorship: { value, quote: value === "not_stated" ? null : "q" },
        optCpt: { value: "not_stated", quote: null },
        citizenship: { value: "not_stated", quote: null, basis: "stated" },
        relocation: { value: "not_stated", quote: null },
      },
    });
    const roles = [role({ signals: { ...req("yes"), ...visa("no_sponsorship") } }), role({ signals: req("no") }), role({ signals: req("unclear") })];
    expect(visaFact(roles, NOW)).toBe("Of 3 roles, 1 says yes and 1 says no");
  });

  it("claims nothing when no posting says", () => {
    expect(visaFact([role(), role()], NOW)).toBeNull();
    expect(visaFact([], NOW)).toBeNull();
  });
});

describe("earlyFact", () => {
  it("splits new grad and intern roles out", () => {
    const roles = [role({ level: "entry" }), role({ level: "entry" }), role({ level: "intern" }), role()];
    expect(earlyFact(roles, NOW)).toBe("2 new grad and 1 internship of 4");
    expect(earlyFact([role({ level: "intern" }), role({ level: "intern" }), role()], NOW)).toBe("2 internships of 3");
  });

  it("says none when no title says so, and nothing with no counted role", () => {
    expect(earlyFact([role(), role()], NOW)).toBe("None of 2, by title");
    expect(earlyFact([], NOW)).toBeNull();
  });
});
