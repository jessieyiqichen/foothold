import { describe, expect, it } from "vitest";
import { revealPath } from "./reveal";

describe("revealPath (how the signed-in Companies list waits for the server's first page)", () => {
  it("hydrating a full page load: the React way, so the rows already in the server's HTML match", () => {
    expect(revealPath({ hydrated: false, status: undefined, arrived: false })).toBe("use");
    expect(revealPath({ hydrated: false, status: "pending", arrived: false })).toBe("use");
  });

  it("after a click, with the answer already in: shown at once", () => {
    expect(revealPath({ hydrated: true, status: "fulfilled", arrived: false })).toBe("use");
  });

  it("after a click, with the answer still on its way: the skeleton now, not a suspended boundary", () => {
    expect(revealPath({ hydrated: true, status: "pending", arrived: false })).toBe("skeleton");
    expect(revealPath({ hydrated: true, status: undefined, arrived: false })).toBe("skeleton");
  });

  it("the moment the answer arrives: the rows, without waiting for React's reveal beat", () => {
    expect(revealPath({ hydrated: true, status: "pending", arrived: true })).toBe("arrived");
    expect(revealPath({ hydrated: true, status: "fulfilled", arrived: true })).toBe("arrived");
  });
});
