// The draft's shapes are the lead's (lib/drafts/generate.ts); this file only names the function the route is given,
// so the route's logic can be tested with the model mocked.
import type { FollowUpInput, FollowUpResult } from "../drafts/followUp";
import type { DraftInput, DraftResult } from "../drafts/generate";

export type { Draft, DraftEdit, DraftInput, DraftResult } from "../drafts/generate";
export type DraftFailure = Extract<DraftResult, { ok: false }>["reason"];
export type Generate = (input: DraftInput, deps: { apiKey: string }) => Promise<DraftResult>;
export type { FollowUpDraft, FollowUpInput, FollowUpResult } from "../drafts/followUp";
export type GenerateFollowUp = (input: FollowUpInput, deps: { apiKey: string }) => Promise<FollowUpResult>;
