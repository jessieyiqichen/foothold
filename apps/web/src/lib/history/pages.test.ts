import { beforeEach, describe, expect, it } from "vitest";
import { cameFromFoothold, notePage, resetPages } from "./pages";

describe("pages seen in this tab", () => {
  beforeEach(resetPages);
  it("is false on the first page, opened from outside", () => {
    notePage("/roles/1");
    expect(cameFromFoothold()).toBe(false);
  });
  it("is true after moving from one page to another", () => {
    notePage("/tracker");
    notePage("/roles/1");
    expect(cameFromFoothold()).toBe(true);
  });
  it("counts the same path noted twice in a row once", () => {
    notePage("/roles/1");
    notePage("/roles/1");
    expect(cameFromFoothold()).toBe(false);
  });
});
