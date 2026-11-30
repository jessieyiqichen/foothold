import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A deploy made by pasting the source turned a literal non-breaking space in a pattern into a plain space, twice.
// Every file these Edge Functions run is kept ASCII, so a pasted deploy cannot change it; write \u escapes instead.
const deployed = (dir: string): string[] =>
  readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .map((f) => `${dir}/${f}`);

describe("the deployed worker files", () => {
  // fh-signals is left out: its patterns hold euro and pound signs, bullets and curly quotes. Deploy it from files.
  const files = ["fh-jobs", "fh-scout", "fh-roles", "_shared"].flatMap(deployed);
  it("are found", () => {
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain("fh-jobs/lib/parse.ts");
    expect(files).toContain("_shared/reply.ts");
  });
  it("are ASCII only", () => {
    for (const f of files) {
      const bad = [...readFileSync(new URL(`../${f}`, import.meta.url), "utf8")].filter((c) => c.codePointAt(0)! > 127);
      expect({ file: f, bad }).toEqual({ file: f, bad: [] });
    }
  });
});
