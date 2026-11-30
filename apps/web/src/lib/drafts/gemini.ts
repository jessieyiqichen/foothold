// One call to Gemini's Interactions API (the shape its docs showed on 2026-11-16: POST /v1beta/interactions with the
// key in the x-goog-api-key header, a JSON schema in response_format). Server only: the key never reaches a browser
// and never goes in a URL. Every outcome is a value, never a throw.

export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const TIMEOUT_MS = 25_000;

/** The most tokens one call may write (security pass, 2026-12-01: drafts, pitch and follow-ups had no cap). A plan or
 *  an email is a few hundred tokens; the docs do not say whether thinking counts toward the cap, so it is set well
 *  above that and still bounds what a call can bill. Field per the Interactions API reference: generation_config. */
export const MAX_OUTPUT_TOKENS = 4096;

export type AskResult =
  | { ok: true; json: unknown }
  | { ok: false; reason: "rate_limited" | "unavailable" | "bad_output" | "failed" };

export interface AskRequest {
  apiKey: string;
  model: string;
  system: string;
  input: string;
  schema: Record<string, unknown>;
  fetch?: typeof fetch;
}

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** The model's text: `output_text` when the reply has it, else the text blocks of the last step. */
export function outputText(reply: unknown): string | null {
  const r = record(reply);
  if (!r) return null;
  if (typeof r.output_text === "string") return r.output_text;
  const steps = Array.isArray(r.steps) ? r.steps : [];
  const last = record(steps[steps.length - 1]);
  const blocks = last && Array.isArray(last.content) ? last.content : [];
  const texts = blocks.map((b) => record(b)).filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b!.text as string);
  return texts.length > 0 ? texts.join("") : null;
}

/** 400/403/404: this model is not for this key. 500/502/503: this model is overloaded right now ("high demand", seen on
 *  2026-11-22 on 6 of 12 eval cases). Both are "unavailable", so the caller tries the next model. 429 is the key's own
 *  limit, the same on every model. Anything else, or no answer, is "failed". */
function failure(status: number): AskResult {
  if (status === 429) return { ok: false, reason: "rate_limited" };
  if ([400, 403, 404, 500, 502, 503].includes(status)) return { ok: false, reason: "unavailable" };
  return { ok: false, reason: "failed" };
}

export async function askGemini(req: AskRequest): Promise<AskResult> {
  const f = req.fetch ?? fetch;
  try {
    const res = await f(GEMINI_URL, {
      method: "POST",
      headers: { "x-goog-api-key": req.apiKey, "Content-Type": "application/json", "Api-Revision": API_REVISION },
      body: JSON.stringify({
        model: req.model, system_instruction: req.system, input: req.input,
        response_format: { type: "text", mime_type: "application/json", schema: req.schema },
        generation_config: { max_output_tokens: MAX_OUTPUT_TOKENS },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // What went wrong, for whoever reads the server log: the status and the start of Google's answer, never the key
      const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
      console.error(`Foothold Gemini: ${req.model} answered ${res.status}: ${detail}`);
      return failure(res.status);
    }
    const reply: unknown = await res.json();
    // "incomplete": the reply stopped at the cap, so its text is cut short even when it happens to parse
    if (record(reply)?.status === "incomplete") {
      console.warn(`Foothold Gemini: ${req.model} stopped at the ${MAX_OUTPUT_TOKENS}-token cap`);
      return { ok: false, reason: "bad_output" };
    }
    const text = outputText(reply);
    if (text === null) return { ok: false, reason: "bad_output" };
    return { ok: true, json: JSON.parse(text) };
  } catch (e) {
    if (!(e instanceof SyntaxError)) console.error(`Foothold Gemini: ${req.model} did not answer: ${e instanceof Error ? e.name : String(e)}`);
    return e instanceof SyntaxError ? { ok: false, reason: "bad_output" } : { ok: false, reason: "failed" };
  }
}
