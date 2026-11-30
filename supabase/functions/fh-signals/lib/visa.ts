// The v2 visa value (docs/judge-signals.md): sponsors, will not sponsor (now or in the future), or US citizens / US
// persons / green-card holders only, security clearance, ITAR. Since v3 (2026-11-29) it is no longer read on its own:
// requirements.ts derives it from the sponsorship and citizenship signals (visaOfRequirements), so the two cannot
// disagree. No Deno or Node imports.

export type Visa = "sponsors" | "no_sponsorship" | "citizens_only";
export const VISAS: readonly Visa[] = ["sponsors", "no_sponsorship", "citizens_only"];

export interface VisaValue {
  value: Visa;
  quote: string;
}
