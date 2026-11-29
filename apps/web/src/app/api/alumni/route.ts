import { braveSearch } from "@/lib/alumni/brave";
import { handleAlumniRequest } from "@/lib/alumni/handle";
import { serverDbForRequest } from "@/lib/db/server";

export const maxDuration = 30;

/** POST /api/alumni, body `{ companyId, family }`: who to write to at one company for the signed-in person, found by
 *  web search (lib/alumni/handle.ts has the rules). The Brave key stays on the server, never a NEXT_PUBLIC_ name. */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type");
  const body: unknown = await request.json().catch(() => null);
  const key = process.env.BRAVE_API_KEY;
  const answer = await handleAlumniRequest(await serverDbForRequest(), { contentType, body, search: key ? braveSearch(key) : null });
  return Response.json(answer.body, { status: answer.status });
}
