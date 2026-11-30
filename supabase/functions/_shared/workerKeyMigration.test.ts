import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WORKER_KEY_HEADER } from "./workerKey";

// The migration that creates the worker key, the check, and the cron calls that carry it. Read as text: it is applied
// by the lead, never in a test.
const dir = new URL("../../migrations/", import.meta.url);
const name = "20261201100100_foothold_worker_key.sql";
const sql = readFileSync(new URL(name, dir), "utf8");
const code = sql.split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n");

/** The Foothold cron jobs any earlier migration schedules, by name. */
const scheduled = readdirSync(dir).filter((f) => f < name && f.endsWith(".sql"))
  .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/cron\.schedule\(\s*'(fh-[a-z0-9-]+)'/g)].map((m) => m[1]));

describe("the worker key migration", () => {
  it("never holds a key in plain text: the key is made inside the database", () => {
    expect(sql).not.toMatch(/[0-9a-f]{32,}/i);
    expect(code).toMatch(/vault\.create_secret\(\s*encode\(extensions\.gen_random_bytes\(32\), 'hex'\)/);
    expect(code).toMatch(/if not exists \(select 1 from vault\.secrets where name = 'fh_worker_key'\)/);
  });
  it("lets only the service role ask whether a key is right", () => {
    expect(code).toMatch(/create or replace function public\.fh_worker_key_ok\(given text\)/);
    expect(code).toMatch(/security definer set search_path = ''/);
    expect(code).toMatch(/revoke all on function public\.fh_worker_key_ok\(text\) from public, anon, authenticated;/);
    expect(code).toMatch(/grant execute on function public\.fh_worker_key_ok\(text\) to service_role;/);
  });
  it("makes every Foothold cron job send the key, read from the Vault when the job runs", () => {
    expect(scheduled.sort()).toEqual(["fh-jobs-refresh-daily", "fh-scout-hn-daily", "fh-scout-yc-weekly"]);
    for (const job of scheduled) {
      const at = code.indexOf(`cron.schedule(\n  '${job}'`);
      expect(at, job).toBeGreaterThan(-1);
      const call = code.slice(at, code.indexOf("$$\n);", at));
      expect(call).toContain(`'${WORKER_KEY_HEADER}', (select decrypted_secret from vault.decrypted_secrets where name = 'fh_worker_key')`);
    }
  });
  it("checks after applying that exactly three cron jobs call a worker, found by their command, not their name", () => {
    expect(sql).toMatch(/from cron\.job where command ilike '%functions\/v1\/fh-%'/);
  });
  it("keeps each job's schedule and body as before", () => {
    expect(code).toMatch(/'fh-scout-hn-daily',\s*'0 6 \* \* \*'[\s\S]*?body := '\{"source":"hn"\}'::jsonb/);
    expect(code).toMatch(/'fh-scout-yc-weekly',\s*'0 7 \* \* 1'[\s\S]*?body := '\{"source":"yc"\}'::jsonb/);
    expect(code).toMatch(/'fh-jobs-refresh-daily',\s*'\* 8-10 \* \* \*'[\s\S]*?body := '\{"task":"refresh","limit":25\}'::jsonb/);
  });
});
