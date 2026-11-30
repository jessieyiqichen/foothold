// The Judge's rule-read signals from one posting's text (docs/judge-signals.md): years of experience, salary, visa,
// equity, 401(k) and, since v3 (2026-11-29), four requirements (sponsorship, OPT/CPT, citizenship or clearance,
// relocation), each with the sentence it comes from, copied character for character. Visa is derived from the
// requirements. What the rules cannot settle goes to `pending` for the model. No Deno or Node imports.

import { segmentsOf } from "./sentences.ts";
import { yearsOf, type YearsPending, type YearsValue } from "./years.ts";
import { salaryOf, type SalaryValue } from "./salary.ts";
import type { VisaValue } from "./visa.ts";
import { equityOf, k401Of, type FlagValue } from "./benefits.ts";
import { type ReqPending, type Requirements, requirementsOf, visaOfRequirements } from "./requirements.ts";

/** Raise when a rule changes: every posting is read again (fh_claim_signals compares the stored version). */
export const SIGNALS_VERSION = 3;

export type Pending = YearsPending | ReqPending;

export interface Signals {
  years: YearsValue | null;
  salary: SalaryValue | null;
  visa: VisaValue | null;
  equity: FlagValue | null;
  k401: FlagValue | null;
  requirements: Requirements;
  pending: Pending[];
}

export type { FlagValue, ReqPending, Requirements, SalaryValue, VisaValue, YearsPending, YearsValue };

export function extractSignals(text: string): Signals {
  const segments = segmentsOf(typeof text === "string" ? text : "");
  const years = yearsOf(segments);
  const req = requirementsOf(segments, typeof text === "string" ? text : "");
  return {
    years: years.years,
    salary: salaryOf(segments),
    visa: visaOfRequirements(req.requirements),
    equity: equityOf(segments),
    k401: k401Of(segments),
    requirements: req.requirements,
    pending: [...years.pending, ...req.pending],
  };
}
