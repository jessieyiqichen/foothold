import { describe, expect, it } from "vitest";
import { showPublic } from "./start";

describe("showPublic: a signed-out page starts without waiting for Clerk", () => {
  it("follows Clerk once it has loaded", () => {
    expect(showPublic({ isLoaded: true, signedIn: false, serverSignedOut: false })).toBe(true);
    expect(showPublic({ isLoaded: true, signedIn: true, serverSignedOut: true })).toBe(false);
  });

  it("before Clerk has loaded, trusts the server's answer for this request", () => {
    expect(showPublic({ isLoaded: false, signedIn: false, serverSignedOut: true })).toBe(true);
    expect(showPublic({ isLoaded: false, signedIn: false, serverSignedOut: false })).toBe(false);
  });
});
