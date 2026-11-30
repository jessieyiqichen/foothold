import { describe, expect, it } from "vitest";
import { aboutLine, COMPANY_COPY, COMPANY_ERRORS, missingMessage } from "./copy";

describe("company page lines", () => {
  it("have no full stop", () => {
    for (const line of [...Object.values(COMPANY_COPY), aboutLine("Data Analyst")]) expect(line, line).not.toMatch(/\.(\s|$)/);
  });
  it("errors take no \"!\" and each says what to do next", () => {
    for (const line of COMPANY_ERRORS) {
      expect(line, line).not.toMatch(/!$/);
      expect(line, line).toContain(", ");
    }
  });
  it("names the role a message is about", () => {
    expect(aboutLine("Applied Data Researcher")).toBe("About: Applied Data Researcher");
  });
});

describe("missingMessage: a role or company with no page (design review, 2026-12-01)", () => {
  it("points a role with a posting link at the posting", () => {
    expect(missingMessage(true, true)).toBe(COMPANY_COPY.roleNoPage);
  });
  it("sends a role with no posting link back to Jobs, where its title opens the posting", () => {
    expect(missingMessage(true, false)).toBe(COMPANY_COPY.roleNoPageFind);
    expect(COMPANY_COPY.roleNoPageFind).toMatch(/Jobs/);
  });
  it("keeps the company message for a company", () => {
    expect(missingMessage(false, false)).toBe(COMPANY_COPY.notFound);
  });
  it("names the way back", () => {
    expect(COMPANY_COPY.backToJobs).toBe("Back to Jobs");
  });
});
