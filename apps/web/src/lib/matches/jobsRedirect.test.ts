import { describe, expect, it } from "vitest";
import { MATCHES_PATH } from "./constants";
import { jobsRedirectHref } from "./jobsRedirect";

describe("jobsRedirectHref", () => {
  it("goes to Jobs with no query when there is none", () => {
    expect(jobsRedirectHref({})).toBe(MATCHES_PATH);
    expect(jobsRedirectHref({ exp: undefined })).toBe(MATCHES_PATH);
  });
  it("keeps the filters of an old /jobs link", () => {
    expect(jobsRedirectHref({ exp: "new_grad" })).toBe(`${MATCHES_PATH}?exp=new_grad`);
    expect(jobsRedirectHref({ exp: "new_grad", nosponsor: "1", role: "94967" })).toBe(`${MATCHES_PATH}?exp=new_grad&nosponsor=1&role=94967`);
  });
  it("keeps every value of a repeated key, in order", () => {
    expect(jobsRedirectHref({ exp: ["intern", "new_grad"] })).toBe(`${MATCHES_PATH}?exp=intern&exp=new_grad`);
  });
  it("encodes what it keeps and never leaves the site", () => {
    const href = jobsRedirectHref({ q: "a&b=c", next: "https://evil.example" });
    expect(href.startsWith(`${MATCHES_PATH}?`)).toBe(true);
    expect(new URLSearchParams(href.split("?")[1]).get("q")).toBe("a&b=c");
  });
});
