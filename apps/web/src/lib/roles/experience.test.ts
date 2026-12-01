import { describe, expect, it } from "vitest";
import {
  EXPERIENCE, EXPERIENCE_COPY, experienceArgs, experienceMask, experienceOf, levelsToExperience, parseExperience, writeExperience, type Experience,
} from "./experience";

const parse = (query: string) => parseExperience(new URLSearchParams(query));
const write = (value: Experience[] | null) => {
  const params = new URLSearchParams();
  writeExperience(params, value);
  return params.toString().replace(/%2C/g, ",");
};
const FULL_STOP = /\.(\s|$)/;

describe("EXPERIENCE: the five buckets, in the order the filter shows them", () => {
  it("lists Internship, New grad, 3–5, 6+ and Not stated", () => {
    expect(EXPERIENCE.map((o) => o.id)).toEqual(["intern", "new_grad", "years_3_5", "years_6_plus", "not_stated"]);
    expect(EXPERIENCE.map((o) => o.label)).toEqual(["Internship", "New grad, 0–2 years", "3–5 years", "6+ years", "Not stated"]);
  });

  it("has no full stop in its words", () => {
    for (const line of [...EXPERIENCE.flatMap((o) => [o.label, o.short]), ...Object.values(EXPERIENCE_COPY)]) expect(line, line).not.toMatch(FULL_STOP);
  });
});

describe("experienceOf: the same rule as fh_experience_bucket", () => {
  it("puts a title that says intern in Internship whatever the years", () => {
    expect(experienceOf("intern", null)).toBe("intern");
    expect(experienceOf("intern", 4)).toBe("intern");
  });

  it("lets the years the posting states win over the title", () => {
    expect(experienceOf("entry", 1)).toBe("new_grad");
    expect(experienceOf("unspecified", 2)).toBe("new_grad");
    expect(experienceOf("senior", 7)).toBe("years_6_plus");
    expect(experienceOf("entry", 3)).toBe("years_3_5");
    expect(experienceOf("unspecified", 5)).toBe("years_3_5");
    expect(experienceOf("unspecified", 6)).toBe("years_6_plus");
    expect(experienceOf("management", 12)).toBe("years_6_plus");
  });

  it("never puts a Senior, Staff or management title in New grad: 2 years or fewer stated goes to 3–5", () => {
    expect(experienceOf("senior", 0)).toBe("years_3_5");
    expect(experienceOf("senior", 2)).toBe("years_3_5");
    expect(experienceOf("management", 1)).toBe("years_3_5");
    expect(experienceOf("management", 4)).toBe("years_3_5");
    expect(experienceOf("intern", 1)).toBe("intern");
  });

  it("lets the title decide when no years are stated", () => {
    expect(experienceOf("entry", null)).toBe("new_grad");
    expect(experienceOf("senior", null)).toBe("years_3_5");
    expect(experienceOf("management", null)).toBe("years_6_plus");
    expect(experienceOf("unspecified", null)).toBe("not_stated");
    expect(experienceOf(null, null)).toBe("not_stated");
  });
});

describe("levelsToExperience: the profile's levels as the filter's default", () => {
  it("maps intern to Internship, entry to New grad and a title that does not say to Not stated", () => {
    expect(levelsToExperience(["intern", "entry"])).toEqual(["intern", "new_grad"]);
    expect(levelsToExperience(["intern", "entry", "unspecified"])).toEqual(["intern", "new_grad", "not_stated"]);
  });

  it("maps senior to 3–5 and 6+, management to 6+, once each, in the filter's order", () => {
    expect(levelsToExperience(["management", "senior"])).toEqual(["years_3_5", "years_6_plus"]);
    expect(levelsToExperience(["management"])).toEqual(["years_6_plus"]);
  });

  it("gives nothing for no levels or levels it does not know", () => {
    expect(levelsToExperience([])).toEqual([]);
    expect(levelsToExperience(["boss"])).toEqual([]);
  });
});

describe("parseExperience and writeExperience: the filter in the URL", () => {
  it("is the profile's (null) when the URL does not say, and no filter for an empty key", () => {
    expect(parse("")).toBeNull();
    expect(parse("exp=")).toEqual([]);
    expect(write(null)).toBe("");
    expect(write([])).toBe("exp=");
  });

  it("round-trips, in the filter's order, dropping what it does not know", () => {
    expect(write(["new_grad", "intern"])).toBe("exp=new_grad,intern");
    expect(parse("exp=not_stated,intern,boss,intern")).toEqual(["intern", "not_stated"]);
    expect(parse(write(["years_3_5", "not_stated"]))).toEqual(["years_3_5", "not_stated"]);
  });

  it("reads an old Level link as the matching buckets", () => {
    expect(parse("level=intern")).toEqual(["intern"]);
    expect(parse("level=entry")).toEqual(["new_grad"]);
    expect(parse("level=intern,entry,unspecified")).toEqual(["intern", "new_grad", "not_stated"]);
    expect(parse("level=senior")).toEqual(["years_3_5", "years_6_plus"]);
    expect(parse("level=")).toEqual([]);
  });

  it("reads an old Up to N years link as the buckets within it, and keeps only those an old Level link also allows", () => {
    expect(parse("maxyears=1")).toEqual(["intern", "new_grad", "not_stated"]);
    expect(parse("maxyears=3")).toEqual(["intern", "new_grad", "not_stated"]);
    expect(parse("maxyears=5")).toEqual(["intern", "new_grad", "years_3_5", "not_stated"]);
    expect(parse("maxyears=9")).toEqual(["intern", "new_grad", "years_3_5", "years_6_plus", "not_stated"]);
    expect(parse("maxyears=7")).toBeNull();
    expect(parse("level=senior&maxyears=5")).toEqual(["years_3_5"]);
  });

  it("reads an old Hide roles needing years as taking 3–5 and 6+ off a list the URL gives, and leaves the profile's alone", () => {
    expect(parse("level=entry,senior&years=hide")).toEqual(["new_grad"]);
    expect(parse("years=hide")).toBeNull();
    expect(parse("level=senior&years=show")).toEqual(["years_3_5", "years_6_plus"]);
    expect(parse("level=&years=hide")).toEqual(["intern", "new_grad", "not_stated"]);
  });

  it("never turns old filters that leave nothing into no filter: it keeps the level's nearest bucket", () => {
    expect(parse("level=senior&maxyears=3")).toEqual(["years_3_5"]);
    expect(parse("level=senior&maxyears=1")).toEqual(["years_3_5"]);
    expect(parse("level=senior&years=hide")).toEqual(["years_3_5"]);
    expect(parse("level=management&maxyears=5")).toEqual(["years_6_plus"]);
    expect(parse("level=management&years=hide")).toEqual(["years_6_plus"]);
    expect(parse("level=senior,management&maxyears=1&years=hide")).toEqual(["years_3_5"]);
  });

  it("leaves Experience to the profile for an old link naming only levels it does not know", () => {
    expect(parse("level=boss")).toBeNull();
    expect(parse("level=boss&maxyears=3")).toBeNull();
  });

  it("keeps an old empty Level as no filter, narrowed by the years it gives", () => {
    expect(parse("level=")).toEqual([]);
    expect(parse("level=&maxyears=5")).toEqual(["intern", "new_grad", "years_3_5", "not_stated"]);
  });

  it("gives no old combination an empty list unless the link said any level and nothing else", () => {
    const levels = [null, "", "intern", "entry", "unspecified", "senior", "management", "senior,management", "boss"];
    for (const level of levels) {
      for (const years of [null, "1", "3", "5", "9"]) {
        for (const hide of [false, true]) {
          const params = new URLSearchParams();
          if (level !== null) params.set("level", level);
          if (years !== null) params.set("maxyears", years);
          if (hide) params.set("years", "hide");
          const picked = parseExperience(params);
          const anyLevel = level === "" && years === null && !hide;
          if (!anyLevel) expect(picked, params.toString()).not.toEqual([]);
        }
      }
    }
  });

  it("lets the new key win over the old ones", () => {
    expect(parse("exp=years_6_plus&level=intern&maxyears=1&years=hide")).toEqual(["years_6_plus"]);
  });
});

describe("experienceArgs: what the database is asked", () => {
  it("sends the buckets only when some are picked", () => {
    expect(experienceArgs(["intern", "not_stated"])).toEqual({ p_experience: ["intern", "not_stated"] });
    expect(experienceArgs([])).toEqual({});
  });
});

describe("experienceMask: a set of buckets as fh_roles_facets' bits", () => {
  it("gives each bucket its bit in the filter's order, and every bit for none picked", () => {
    expect(EXPERIENCE.map((o) => experienceMask([o.id]))).toEqual([1, 2, 4, 8, 16]);
    expect(experienceMask(["not_stated", "new_grad"])).toBe(18);
    expect(experienceMask([])).toBe(31);
  });
});
