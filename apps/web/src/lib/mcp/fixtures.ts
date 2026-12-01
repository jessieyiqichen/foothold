// Rows shaped as fh_public_roles, fh_public_company and fh_public_posting answer them, and a fake database that
// answers each by name, for the MCP tests. Test-only: nothing outside *.test.ts imports this.
import type { PublicDb } from "../public/remote";

export const SIGNALS = {
  salary: { min: 120000, max: 150000, currency: "USD", period: "year", ote: false, quote: "The base salary range is $120,000 to $150,000." },
  years: { min: 1, required: true, quote: "1+ years of product experience." },
  visa: { value: "sponsors", quote: "We sponsor H-1B visas." },
  requirements: {
    sponsorship: { value: "yes", quote: "We sponsor H-1B visas." },
    opt_cpt: { value: "not_stated", quote: null },
    citizenship: { value: "no", quote: "We sponsor H-1B visas.", basis: "sponsorship" },
    relocation: { value: "not_stated", quote: null },
  },
};

export const SEARCH_ROW = {
  id: 68783, title: "Product Manager, New Grad", company_id: 4677, company_name: "Acme AI", url: "https://jobs.ashbyhq.com/acme/68783",
  locations: ["San Francisco, CA", "New York, NY"], posted_at: "2026-11-25T00:00:00Z", family: "product", level: "entry", total: 31,
  needs_years: false, signals: SIGNALS,
};

export const COMPANY_ROW = {
  company_id: 4677, name: "Acme AI", one_liner: "Agents for accounts payable", website: "https://acme.example", team_size: 40, batch: "W25",
  stage: "Series A", investors: ["Y Combinator"], last_posted_at: "2026-11-25T00:00:00Z", recent_roles: 2,
  founders_url: "https://www.ycombinator.com/companies/acme",
  roles: [
    { id: 68783, title: "Product Manager, New Grad", url: "https://jobs.ashbyhq.com/acme/68783", posted_at: "2026-11-25T00:00:00Z", family: "product", level: "entry", shared: [], needs_years: false, signals: SIGNALS },
    { id: 68790, title: "Data Analyst", url: "https://jobs.ashbyhq.com/acme/68790", posted_at: "2026-11-20T00:00:00Z", family: "data", level: "unspecified", shared: [], needs_years: false, signals: null },
  ],
};

export const POSTING_ROW = { text: "About the role. You will own onboarding. We sponsor H-1B visas.", location: "San Francisco, CA" };

type Answer = { data: unknown; error: { message: string } | null };
export type Calls = { name: string; args: Record<string, unknown> }[];

/** A database that answers by function name; a role or company it does not know gets an empty list. */
export function fakeDb(overrides: Partial<Record<string, (args: Record<string, unknown>) => Answer>> = {}): { db: PublicDb; calls: Calls } {
  const calls: Calls = [];
  const known = (args: Record<string, unknown>) => String(args.p_company ?? "") === "4677" || ["68783", "68790"].includes(String(args.p_role ?? ""));
  const answers: Record<string, (args: Record<string, unknown>) => Answer> = {
    fh_public_roles: () => ({ data: [SEARCH_ROW], error: null }),
    fh_public_company: (args) => ({ data: known(args) ? [COMPANY_ROW] : [], error: null }),
    fh_public_posting: (args) => ({ data: String(args.p_role) === "68783" ? [POSTING_ROW] : [], error: null }),
    ...overrides,
  } as Record<string, (args: Record<string, unknown>) => Answer>;
  const rpc = async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    const answer = answers[name];
    return answer ? answer(args) : { data: null, error: { message: `no function ${name}` } };
  };
  return { db: { rpc } as unknown as PublicDb, calls };
}
