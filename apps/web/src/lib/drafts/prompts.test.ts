import { describe, expect, it } from "vitest";
import { WRITE_SYSTEM } from "./prompts";

// The v2 walkthrough (2026-11-30): told to open with who they are "and the role by its title", the model wrote "I'm a
// student ... and the Product Manager for this role"; told to tie the resume line "to the posting phrase", it pasted the
// posting's words onto it
describe("WRITE_SYSTEM: the rules that caused the walkthrough's draft", () => {
  it("says the role's title is the role they want, never who they are", () => {
    expect(WRITE_SYSTEM).toMatch(/the role they want, never who they are/);
    expect(WRITE_SYSTEM).not.toMatch(/who they are, taken from PITCH \(shorten it if needed, never add to it\), and the role by its title/);
  });

  it("asks for the link to the posting in their own words, never the posting's", () => {
    expect(WRITE_SYSTEM).not.toMatch(/tied to the posting phrase/);
    expect(WRITE_SYSTEM).toMatch(/never paste the posting's words/);
  });
});
