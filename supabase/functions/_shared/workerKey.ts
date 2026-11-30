// Who may run a worker: a caller whose x-fh-worker-key header holds the key kept in the database's Vault
// (secret fh_worker_key, checked by public.fh_worker_key_ok). The workers run with the service-role key and their
// addresses are public, so without this anyone could make them fetch third-party sites and write rows. Cron reads
// the key from the Vault when it calls; no person and no file ever holds it. No Deno or Node imports.

export const WORKER_KEY_HEADER = "x-fh-worker-key";
/** The key is 32 random bytes in hex. Anything else is refused before the database is asked. */
const KEY_SHAPE = /^[0-9a-f]{64}$/;

/** What every worker answers a caller without the key: no reason, and no run row is written. */
export const DENIED = { status: 401, body: { ok: false, error: "unauthorized" } } as const;

export function keyFrom(headers: { get(name: string): string | null }): string | null {
  const value = headers.get(WORKER_KEY_HEADER)?.trim() ?? "";
  return KEY_SHAPE.test(value) ? value : null;
}

/** True only when the header holds a well-formed key and `check` (the database) answers exactly true. */
export async function callerAllowed(
  headers: { get(name: string): string | null }, check: (key: string) => Promise<boolean>,
): Promise<boolean> {
  const key = keyFrom(headers);
  if (key === null) return false;
  try {
    return (await check(key)) === true;
  } catch {
    return false;
  }
}

type Rpc = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> };

/** The check every worker passes to callerAllowed: the database compares the key with the Vault's. */
export const viaDatabase = (db: Rpc) => async (key: string): Promise<boolean> => {
  const { data, error } = await db.rpc("fh_worker_key_ok", { given: key });
  if (error) throw new Error("fh_worker_key_ok failed");
  return data === true;
};
