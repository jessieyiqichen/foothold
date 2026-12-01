import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { defaultLimiter, handleMcpPost, methodNotAllowed } from "@/lib/mcp/handler";

export const maxDuration = 15;

/** One anonymous client per running copy: the publishable key, no session, so only the public functions answer and
 *  nothing personal can be read (the same as lib/public/cached.ts). */
let db: SupabaseClient | null = null;
function anonDb(): SupabaseClient {
  if (db) return db;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("the Supabase address or publishable key is not set");
  db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return db;
}

const allow = defaultLimiter();

/** POST /api/mcp: Foothold's read-only MCP server (docs/mcp.md), open without sign-in (lib/auth/routes.ts). */
export function POST(request: Request) {
  return handleMcpPost(request, { db: anonDb, allow });
}

export function GET() {
  return methodNotAllowed();
}

export function DELETE() {
  return methodNotAllowed();
}
