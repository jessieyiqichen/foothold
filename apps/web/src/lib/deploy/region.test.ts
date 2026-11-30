import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The server functions run next to the database (user, 2026-11-30). Supabase is in us-west-2 (Oregon); Vercel's
// Oregon region is pdx1. In Virginia (iad1, the default) every server-side read crossed the country twice: measured
// live, Companies' first page came 0.1 to 0.2 s later through the server than the browser's direct read had.
const config = JSON.parse(readFileSync(fileURLToPath(new URL("../../../vercel.json", import.meta.url)), "utf8")) as { regions?: unknown };

describe("where the server functions run", () => {
  it("is Oregon (pdx1), the database's region", () => {
    expect(config.regions).toEqual(["pdx1"]);
  });
});
