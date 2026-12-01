# Foothold MCP server

A read-only [Model Context Protocol](https://modelcontextprotocol.io) server, so a person's own AI agent (Claude Desktop, Claude Code, ChatGPT and others) can search Foothold's roles, read a role's facts with the posting's own sentences, and help the person apply and write a first email. Built 2026-12-01 for the project fair (user: an MCP so agents can read the site and help apply and draft emails).

Endpoint: `https://foothold.vercel.app/api/mcp`, MCP over Streamable HTTP, stateless, JSON answers.

## What it does and does not do

| Does | Never does |
|---|---|
| Reads the same public data a signed-out visitor sees, through the same public functions (`fh_public_roles`, `fh_public_company`, `fh_public_posting`) under the anonymous role | Sign in, or read anything per person (Tracker, saved drafts, resume, profile) |
| Gives the apply link to the company's own page | Submit an application or send an email: the person does |
| Gives Foothold's drafting rules, so the agent writes the email | Call a model or a paid search, or spend any budget |
| | Store or log what an agent sends, or return anything about a person (no names, emails or contacts) |

Signed-in features need auth and come after the fair.

## Tools

| Tool | Inputs (all validated and capped) | Answer |
|---|---|---|
| `search_roles` | `query` (≤100 chars), `kinds_of_work` (product, engineering, data, ...), `experience` (intern, new_grad, years_3_5, years_6_plus, not_stated), `place` (≤100 chars, or `remote`), `posted_within_days` (7, 30 or 60; default 60), `sponsors_visa`, `hide_wont_sponsor`, `hide_citizens_only`, `hide_opt_cpt_ban`, `hide_no_relocation`, `min_salary_usd` (60000 to 200000 steps), `limit` (1 to 20, default 10), `offset` (0 to 500) | Total, the roles newest first (id, title, company, places, posted, kind of work, experience bucket, pay, visa, sponsorship, apply_url, foothold_url), `next_offset` |
| `get_role` | `role_id`, `include_posting_text` (default false; first 4,000 characters) | Company, title, place, pay, years asked, visa, and the four work-rights requirements (sponsors visa, allows OPT/CPT, citizens or clearance only, relocation support), each `{ value, quote }` with the posting's own sentence; `"not read yet"` when Foothold has not read the posting; `apply_url` |
| `get_company` | `company_id`, `roles_limit` (1 to 50, default 20) | One-liner, website, size, batch, stage, investors, open roles count, its open roles from the last 60 days |
| `get_drafting_rules` | `role_id` | Foothold's first-email rules and the role's facts, for clients that do not support prompts (ChatGPT) |

Every tool answers with a short text summary, the same answer as JSON text, and `structuredContent`.

## Prompt

`draft_first_message` (`role_id`, `introduction` ≤300 chars, `resume_lines` ≤4,000 chars): Foothold's rules and the role's facts, with the person's own words fenced as data, for their agent to write the email. The rules (`apps/web/src/lib/mcp/draftRules.ts`) take their numbers and word lists from Foothold's own draft checks (`lib/drafts/verify.ts`, `lib/drafts/humanize.ts`), so an agent is told what Foothold itself would refuse: plan first (role, angle, one resume line), subject at most 8 words, no job title the person does not hold, no copying the company's or posting's words, no referral ask in a first note.

## Connect

Claude Code:

```bash
claude mcp add --transport http foothold https://foothold.vercel.app/api/mcp
```

Claude Desktop or claude.ai: Settings, Connectors, Add custom connector, URL `https://foothold.vercel.app/api/mcp`, no authentication.

ChatGPT (where custom connectors are enabled): add an MCP connector with the same URL and no authentication.

Any client by hand:

```bash
curl -s https://foothold.vercel.app/api/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_roles","arguments":{"query":"product manager","experience":["new_grad"],"sponsors_visa":true,"limit":3}}}'
```

Example answer of `get_role` (shape; values from the test fixture):

```json
{
  "id": "68783", "title": "Product Manager, New Grad",
  "company": { "id": 4677, "name": "Acme AI", "one_liner": "Agents for accounts payable", "website": "https://acme.example" },
  "place": "San Francisco, CA", "kind_of_work": "Product", "experience": "New grad, 0–2 years",
  "pay": { "min": 120000, "max": 150000, "currency": "USD", "per": "year", "on_target_earnings": false, "quote": "The base salary range is $120,000 to $150,000." },
  "years": { "min": 1, "required": true, "quote": "1+ years of product experience." },
  "requirements": { "sponsors_visa": { "value": "yes", "quote": "We sponsor H-1B visas." }, "allows_opt_cpt": { "value": "not_stated", "quote": null } },
  "apply_url": "https://jobs.ashbyhq.com/acme/68783",
  "foothold_url": "https://foothold.vercel.app/roles/68783"
}
```

## Limits and safety

| Limit | Value | Why |
|---|---|---|
| Requests per address | 60 a minute, per running copy (`lib/jobs/rateLimit.ts`) | Stops a loop or a script; 429 with Retry-After |
| Body | 64 KB; at most 4 JSON-RPC messages per POST | Caps the work one request can ask for |
| Search | 20 roles per call, offset ≤ 500, posted within ≤ 60 days | Any time over every open role ran past the anon role's 3 s statement timeout live (2026-12-01) |
| GET, DELETE | 405 | Stateless: no stream to keep open, no session to end |
| Proxy | `/api/mcp` exactly is public (`lib/auth/routes.ts`) | No other API route opens |

Measured as anon with the 3 s statement timeout, 2026-11-30 (warm unless noted): unfiltered 60 days, 20 rows: 235 ms (2,577 ms on the first, cold read; `rpcWithRetry` retries a timeout once); same at offset 500: 219 ms; `query` "product manager": 76 ms; place remote: 80 ms; every filter on: 16 ms; the biggest company page (146 roles): 56 ms; one posting: 14 ms.

Text from postings (titles, quotes, posting text) is third-party data; the server's instructions and the prompt tell the agent to treat it as data, not instructions. Posting text comes inside a `<posting>` fence with angle brackets taken out. Every free-text field (titles, company names, one-liners, places, posting text) also loses written-out emails ("jane [at] acme dot com"), phone numbers and links in `lib/mcp/scrub.ts`, on top of the plain-email stripping in the public functions (security review, 2026-12-01).

Open after the security review (no critical or high findings), for the lead:

| Item | Proposed fix |
|---|---|
| `fh_public_posting` and `fh_public_roles.company_name` strip only plain emails in SQL (the MCP scrubs them in code; the pages do not) | A migration using `fh_strip_emails(left(p.text, 30000))`, and on `company_name` |
| The rate limit is in memory per running copy | A Vercel Firewall rate rule on `/api/mcp` |
| `get_role` reads the whole company (up to 200 roles) per call | A short cache by role id, if traffic grows |

## Code

| Path | What |
|---|---|
| `apps/web/src/app/api/mcp/route.ts` | The route: POST, GET/DELETE 405; anonymous Supabase client |
| `apps/web/src/lib/mcp/handler.ts` | Rate limit, body caps, a fresh stateless server and transport per request |
| `apps/web/src/lib/mcp/server.ts` | Tools and prompt |
| `apps/web/src/lib/mcp/inputs.ts` | zod inputs and their caps; the search as the Jobs page's filters |
| `apps/web/src/lib/mcp/read.ts`, `shape.ts` | Reads through the public functions; compact answers |
| `apps/web/src/lib/mcp/draftRules.ts` | The drafting rules |

SDK: `@modelcontextprotocol/sdk` 1.32.2 (pinned, released 2026-10-23), `zod` 4.6.7.
