// Every input the MCP server takes, as zod shapes with their caps, and the search input turned into the same
// RoleFilters the Jobs page sends to fh_public_roles (roles/filters.ts), so the server asks nothing the page cannot.
import { z } from "zod";
import { FAMILIES } from "../profile/roles";
import { SALARY_CHOICES } from "../roles/constants";
import { EXPERIENCE } from "../roles/experience";
import { DEFAULT_FILTERS, type RoleFilters } from "../roles/filters";
import {
  COMPANY_ROLES, DEFAULT_POSTED_DAYS, ID_DIGITS_MAX, INTRO_MAX, OFFSET_MAX, POSTED_DAYS, RESUME_LINES_MAX, SEARCH_LIMIT, TEXT_MAX,
} from "./constants";

const FAMILY_IDS = FAMILIES.map((f) => f.id) as [string, ...string[]];
const EXPERIENCE_IDS = EXPERIENCE.map((e) => e.id) as [string, ...string[]];

/** Text an agent types: control characters out, trimmed, capped. */
const text = (max: number) => z.string().max(max * 2).transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max));

/** A role or company id: digits only, as the pages accept; a number is taken too. */
export const idInput = z.union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => new RegExp(`^[1-9]\\d{0,${ID_DIGITS_MAX - 1}}$`).test(v), { message: "an id is a positive whole number" });

export const searchRolesShape = {
  query: text(TEXT_MAX).optional().describe("Words in the role title or company name, e.g. \"product manager\" or \"Ramp\""),
  kinds_of_work: z.array(z.enum(FAMILY_IDS)).max(FAMILY_IDS.length).optional()
    .describe(`Kinds of work: ${FAMILIES.map((f) => `${f.id} (${f.label})`).join(", ")}. Empty or absent: every kind`),
  experience: z.array(z.enum(EXPERIENCE_IDS)).max(EXPERIENCE_IDS.length).optional()
    .describe(`Experience buckets: ${EXPERIENCE.map((e) => `${e.id} (${e.label})`).join(", ")}. Absent: every bucket`),
  place: text(TEXT_MAX).optional().describe("A city, state or country in the posting's location, or \"remote\""),
  posted_within_days: z.literal([...POSTED_DAYS]).optional().describe(`Only roles posted in the last 7, 30 or 60 days; default ${DEFAULT_POSTED_DAYS}`),
  sponsors_visa: z.boolean().optional().describe("Only roles whose posting says it sponsors visas"),
  hide_wont_sponsor: z.boolean().optional().describe("Hide roles whose posting says it will not sponsor"),
  hide_citizens_only: z.boolean().optional().describe("Hide roles for citizens, permanent residents or clearance holders only"),
  hide_opt_cpt_ban: z.boolean().optional().describe("Hide roles whose posting rules out OPT or CPT"),
  hide_no_relocation: z.boolean().optional().describe("Hide roles whose posting says there is no relocation support"),
  min_salary_usd: z.literal([...SALARY_CHOICES]).optional().describe(`Minimum yearly pay in USD, compared with the top of the posted range: one of ${SALARY_CHOICES.join(", ")}`),
  limit: z.number().int().min(SEARCH_LIMIT.min).max(SEARCH_LIMIT.max).optional().describe(`Roles to return, at most ${SEARCH_LIMIT.max}; default ${SEARCH_LIMIT.default}`),
  offset: z.number().int().min(0).max(OFFSET_MAX).optional().describe(`Skip this many roles (for the next page), at most ${OFFSET_MAX}`),
};
export type SearchRolesInput = z.infer<z.ZodObject<typeof searchRolesShape>>;

export const getRoleShape = {
  role_id: idInput.describe("The role's id, from search_roles or a Foothold link /roles/<id>"),
  include_posting_text: z.boolean().optional()
    .describe("Also return the posting's text (first 4,000 characters), to read what the role asks for. Default false"),
};
export type GetRoleInput = z.infer<z.ZodObject<typeof getRoleShape>>;

export const getCompanyShape = {
  company_id: idInput.describe("The company's id, from search_roles or get_role or a Foothold link /companies/<id>"),
  roles_limit: z.number().int().min(COMPANY_ROLES.min).max(COMPANY_ROLES.max).optional()
    .describe(`Open roles to list, at most ${COMPANY_ROLES.max}; default ${COMPANY_ROLES.default}`),
};
export type GetCompanyInput = z.infer<z.ZodObject<typeof getCompanyShape>>;

export const draftRulesShape = {
  role_id: idInput.describe("The role the first email is about"),
};

/** Prompt arguments are strings in MCP. */
export const draftPromptShape = {
  role_id: z.string().max(ID_DIGITS_MAX + 2).describe("The role the first email is about, from search_roles"),
  introduction: z.string().max(INTRO_MAX * 2).optional().describe(`One line about yourself, up to ${INTRO_MAX} characters`),
  resume_lines: z.string().max(RESUME_LINES_MAX * 2).optional().describe(`Resume lines you choose to share, up to ${RESUME_LINES_MAX} characters`),
};

/** The search as the Jobs page's filters: nothing from a profile (there is none), newest first. */
export function searchFilters(input: SearchRolesInput): RoleFilters {
  return {
    ...DEFAULT_FILTERS,
    query: input.query ?? "",
    families: (input.kinds_of_work ?? []) as RoleFilters["families"],
    experience: (input.experience ?? []) as RoleFilters["experience"],
    days: input.posted_within_days ?? DEFAULT_POSTED_DAYS,
    place: input.place ?? "",
    sort: "newest",
    visa: input.sponsors_visa ? "sponsors" : null,
    minSalary: (input.min_salary_usd ?? null) as RoleFilters["minSalary"],
    noSponsor: input.hide_wont_sponsor ?? false,
    noCitizenship: input.hide_citizens_only ?? false,
    optCpt: input.hide_opt_cpt_ban ?? false,
    relocation: input.hide_no_relocation ?? false,
  };
}

/** Text the person pastes into the prompt, trimmed and capped; angle brackets out so it cannot close the fence. */
export const personText = (value: string | undefined, max: number): string =>
  (value ?? "").replace(/[<>]/g, " ").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
