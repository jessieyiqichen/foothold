// One HTTP request to /api/mcp: limited per address, capped in size and in messages, then answered by a fresh
// stateless server over the Web-standard Streamable HTTP transport, as plain JSON (no stream to keep open).
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createRateLimit } from "../jobs/rateLimit";
import type { PublicDb } from "../public/remote";
import { BATCH_MAX, BODY_MAX_BYTES, MCP_COPY, RATE_LIMIT } from "./constants";
import { createFootholdServer } from "./server";

export interface McpDeps {
  db: () => PublicDb;
  allow: (key: string) => boolean;
}

export const defaultLimiter = () => createRateLimit(RATE_LIMIT);

/** A JSON-RPC error with no id, as the transport itself answers. */
const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers });

/** The caller's address: Vercel sets x-vercel-forwarded-for and x-forwarded-for itself, the client's address first. */
export function clientKey(request: Request): string {
  const first = (name: string) => request.headers.get(name)?.split(",")[0]?.trim();
  return first("x-vercel-forwarded-for") || first("x-forwarded-for") || first("x-real-ip") || "unknown";
}

/** The body as JSON, or a ready answer when it is too large, not JSON, or too many messages. */
async function readBody(request: Request): Promise<{ body: unknown } | { refuse: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > BODY_MAX_BYTES) return { refuse: rpcError(413, -32600, MCP_COPY.tooLarge) };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > BODY_MAX_BYTES) return { refuse: rpcError(413, -32600, MCP_COPY.tooLarge) };
  try {
    const body: unknown = JSON.parse(raw);
    if (Array.isArray(body) && (body.length === 0 || body.length > BATCH_MAX)) return { refuse: rpcError(400, -32600, MCP_COPY.tooManyMessages) };
    return { body };
  } catch {
    return { refuse: rpcError(400, -32700, MCP_COPY.badJson) };
  }
}

/** POST: one or a few JSON-RPC messages. */
export async function handleMcpPost(request: Request, deps: McpDeps): Promise<Response> {
  if (!deps.allow(clientKey(request))) return rpcError(429, -32000, MCP_COPY.tooMany, { "Retry-After": "60" });
  const read = await readBody(request);
  if ("refuse" in read) return read.refuse;
  // Each further message in a batch counts as a request of its own (security review, 2026-12-01)
  const extra = Array.isArray(read.body) ? read.body.length - 1 : 0;
  for (let i = 0; i < extra; i++) if (!deps.allow(clientKey(request))) return rpcError(429, -32000, MCP_COPY.tooMany, { "Retry-After": "60" });
  let server: ReturnType<typeof createFootholdServer> | null = null;
  try {
    server = createFootholdServer(deps.db());
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return await transport.handleRequest(request, { parsedBody: read.body });
  } catch (cause) {
    console.error(`Foothold MCP: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    return rpcError(500, -32603, MCP_COPY.loadFailed);
  } finally {
    // JSON answers are complete once handleRequest returns; closing frees the server
    void server?.close().catch(() => undefined);
  }
}

/** GET (a server stream) and DELETE (a session) have nothing to do on a stateless server. */
export const methodNotAllowed = () => rpcError(405, -32000, MCP_COPY.methodNotAllowed, { Allow: "POST" });
