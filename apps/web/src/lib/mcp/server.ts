// Foothold's MCP server: three read-only tools over public data, one tool and one prompt with the drafting rules. A new
// server per request (stateless); it reads through `db` only, never signs in, stores, submits or calls a model.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ErrorCode, McpError, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { PublicDb } from "../public/remote";
import { COMPANY_ROLES, INTRO_MAX, MCP_COPY, RESUME_LINES_MAX, SERVER_INFO } from "./constants";
import { DATA_NOTE, draftPromptText, rulesText } from "./draftRules";
import {
  draftPromptShape, draftRulesShape, getCompanyShape, getRoleShape, idInput, personText, searchRolesShape,
  type GetCompanyInput, type GetRoleInput, type SearchRolesInput,
} from "./inputs";
import { loadPublicCompany, loadRole, searchRoles } from "./read";
import { companyAnswer, companySummary, roleAnswer, roleSummary, searchAnswer, searchSummary } from "./shape";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** A short summary for the reader and the same answer as JSON, also as structured content. */
function answer(summary: string, data: object): CallToolResult {
  return {
    content: [{ type: "text", text: summary }, { type: "text", text: JSON.stringify(data) }],
    structuredContent: data as Record<string, unknown>,
  };
}
const problem = (message: string): CallToolResult => ({ content: [{ type: "text", text: message }], isError: true });

export async function runSearch(db: PublicDb, input: SearchRolesInput): Promise<CallToolResult> {
  const found = await searchRoles(db, input);
  if (!found.ok) return problem(found.message);
  const data = searchAnswer(found.value.rows, found.value.total, input.offset ?? 0);
  return answer(searchSummary(data), data);
}

export async function runGetRole(db: PublicDb, input: GetRoleInput): Promise<CallToolResult> {
  const read = await loadRole(db, input.role_id, input.include_posting_text ?? false);
  if (!read.ok) return problem(read.message);
  if (!read.value) return problem(MCP_COPY.roleNotFound(input.role_id));
  const data = roleAnswer(read.value);
  return answer(roleSummary(data), data);
}

export async function runGetCompany(db: PublicDb, input: GetCompanyInput): Promise<CallToolResult> {
  const read = await loadPublicCompany(db, { company: input.company_id });
  if (!read.ok) return problem(read.message);
  if (!read.value) return problem(MCP_COPY.companyNotFound(input.company_id));
  const data = companyAnswer(read.value, input.roles_limit ?? COMPANY_ROLES.default);
  return answer(companySummary(data), data);
}

export async function runDraftRules(db: PublicDb, roleId: string): Promise<CallToolResult> {
  const read = await loadRole(db, roleId, false);
  if (!read.ok) return problem(read.message);
  if (!read.value) return problem(MCP_COPY.roleNotFound(roleId));
  const role = roleAnswer(read.value);
  const data = { rules: rulesText().split("\n"), data_note: DATA_NOTE, role };
  return answer(`Foothold's rules for a first email about ${role.title ?? "this role"} at ${role.company.name}:\n${rulesText()}`, data);
}

/** The prompt's text for one role, or an error the client shows when the id is wrong or the role is gone. */
export async function draftPrompt(db: PublicDb, args: { role_id: string; introduction?: string; resume_lines?: string }): Promise<string> {
  const id = idInput.safeParse(args.role_id);
  if (!id.success) throw new McpError(ErrorCode.InvalidParams, "role_id is a positive whole number, from search_roles");
  const read = await loadRole(db, id.data, false);
  if (!read.ok) throw new McpError(ErrorCode.InternalError, read.message);
  if (!read.value) throw new McpError(ErrorCode.InvalidParams, MCP_COPY.roleNotFound(id.data));
  return draftPromptText(JSON.stringify(roleAnswer(read.value)), personText(args.introduction, INTRO_MAX), personText(args.resume_lines, RESUME_LINES_MAX));
}

function registerTools(server: McpServer, db: PublicDb) {
  server.registerTool("search_roles", {
    title: "Search open roles",
    description: "Search Foothold's open startup roles, newest first, with filters for kind of work, experience, place, how recently posted (default 60 days) and what the posting says about visas and work rights. Returns at most 20 roles per call.",
    inputSchema: searchRolesShape, annotations: READ_ONLY,
  }, (input) => runSearch(db, input));
  server.registerTool("get_role", {
    title: "Get one role",
    description: "One open role's facts: company, title, place, pay, years asked, visa sponsorship and other work-rights requirements, each with the posting's own sentence where Foothold has it, and the apply link to the company's own page.",
    inputSchema: getRoleShape, annotations: READ_ONLY,
  }, (input) => runGetRole(db, input));
  server.registerTool("get_company", {
    title: "Get one company",
    description: "A company's one-liner, size, stage, number of open roles and its open roles from the last 60 days.",
    inputSchema: getCompanyShape, annotations: READ_ONLY,
  }, (input) => runGetCompany(db, input));
  server.registerTool("get_drafting_rules", {
    title: "Rules for a first email",
    description: "Foothold's rules for a first email to someone at a startup about one role, with that role's facts. Read before drafting; you write the email, the person edits and sends it.",
    inputSchema: draftRulesShape, annotations: READ_ONLY,
  }, (input) => runDraftRules(db, input.role_id));
}

export function createFootholdServer(db: PublicDb): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: MCP_COPY.instructions });
  registerTools(server, db);
  server.registerPrompt("draft_first_message", {
    title: "Draft a first message",
    description: "Foothold's drafting rules and one role's facts, with your one-line introduction and the resume lines you choose to share, for your assistant to write a first email. Nothing is stored.",
    argsSchema: draftPromptShape,
  }, async (args) => ({
    messages: [{ role: "user", content: { type: "text", text: await draftPrompt(db, args) } }],
  }));
  return server;
}
