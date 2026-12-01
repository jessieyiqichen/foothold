# Foothold v2 security pass (2026-11-30)

What was checked, what was found, and what was fixed. The whole-project review was run by a fresh agent session
(read-only) over `main` (4381afb) and the unmerged `outside-roles` branch (4e74df6), with read-only SQL on the live
database for grants, policies and functions, and Supabase's security advisor. Every change in v2 was also reviewed
before it shipped (`reviewer`, plus `security-reviewer` for anything touching keys, sign-in or user data); those
reviews are in `log.md`.

## The four checks the brief asks for

| Check | Result | Evidence |
|---|---|---|
| Each API route that reads or changes someone's data checks who is signed in | Pass | All seven routes on main and `/api/outside/read` refuse signed-out callers (`alumni/handle.ts:90`, `connector/handle.ts:177`, `pitch/handle.ts:29`, `api/jobs/company/route.ts:10`, `saved-status/route.ts:12`, `search/route.ts:12`, `dev/draft-eval/route.ts:20`, `outside/read/route.ts:42`); `proxy.ts` also protects `/api`. Every database read uses the caller's own Clerk token with the publishable key; no service-role key exists in the web app. `/api/dev/draft-eval` answers 404 in production |
| Each Supabase table has a grant and row-level security | Pass | All 23 public tables have RLS on; `anon` has no table grant. Every per-person table's policies are `auth.jwt() ->> 'sub' = user_id`, to `authenticated` only, with a matching WITH CHECK. The run-count tables are SELECT-only, so a person cannot delete rows to reset a limit. Shared tables are SELECT-only for `authenticated`. `anon` can execute only five public read functions, which strip emails and clamp limits |
| Keys out of the repository; a deny rule keeps agents out of `.env` files | Pass; agent guard tightened (finding 4) | A pattern search over all 576 commits on every branch found no key. `.env*` is git-ignored. `.claude/settings.json` deny rules and a PreToolUse hook (`.claude/hooks/guard.mjs`) block Read, Edit, Write and Bash on env paths |
| Model calls have a rate limit and a token cap | Pass after fix (finding 2) | Drafts, pitch and follow-ups: 10 tries a person and 200 overall per UTC day, enforced in the database under locks. Alumni search: 10 a person, 15 overall. The fh-signals model task: 2,048 output tokens, at most 5 requests a call, behind a worker key |

## Findings, most serious first

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | Four background workers (fh-jobs, fh-scout, fh-roles, fh-signals' rules task) run with the service-role key and accept any caller. Anyone can loop them: database load, edge-function quota, and third-party sites hit under Foothold's name. No data can be read or changed this way (the sources are fixed lists) | Open |
| 2 | Medium | Drafts, pitch and follow-up calls to Gemini set no output-token cap, and one try can be about ten calls across three models | Fixed (d47acc2): every call caps output at 4,096 tokens; a reply cut at the cap counts as bad output and is logged. Checked with a live draft (200, 4.6 s) and unit tests |
| 3 | Medium | The two daily-budget functions (`fh_take_draft_run`, `fh_take_alumni_run`) can be called directly by any signed-in account, so a few free accounts could use up the day's shared budget for everyone. No key is spent; the feature is denied | Open |
| 4 | Low | The agent guard: deny rules cover only the root `.env`, the hook does not cover Grep and Glob, it allows a call it cannot parse, and the Supabase MCP connection is not read-only | Fixed (9e576fd): deny rules for env files in every folder; the hook checks Grep and Glob, refuses globs and brace lists that could reach an env file, and refuses an event it cannot read; the project MCP connection is read-only. Checked with unit tests and by piping events through the hook. Shell text can still be dodged (the hook says it is a net, not a proof) |
| 5 | Low | A signed-in account can read the `emails` and `author` columns of HN postings directly (self-published data, but bulk harvest is against Foothold's own rule) | Open |
| 6 | Low | Clerk development instance in production (needs a domain); in-memory rate limits on `/api/jobs/*`; no script CSP (no XSS sink found); no size cap on some Assignment 5 columns; outside roles are not removed by "Delete my resume" (branch only); pg_net in the public schema | Open; the Clerk move waits for a domain |

## Checked and found sound

- **SSRF on outside roles (branch):** only https links whose host exactly matches four known hiring systems; only a
  board token and a job id are taken from the link, and the request is rebuilt on one of three fixed API hosts, with
  redirects refused, a 10 s timeout and a 5 MB cap. Any other link is stored as text and never opened. 40 reads a
  person and 2,000 overall per day.
- **Prompt injection:** posting and company text is fenced and marked as data in the prompt, and every draft is
  checked in code (quotes must appear word for word in the sources; no links, addresses or phone numbers; word caps).
  The draft is shown as plain text for the person to send themselves.
- **XSS and redirects:** no `dangerouslySetInnerHTML`; every link built from data passes an https-only check;
  redirects use constants.
- **SQL:** no SQL is built from strings.
- **Slow regexes:** two quadratic text patterns in the fh-jobs and fh-scout workers were found during v2 work and
  made linear (`parse-fix`, reviewed); live once the two workers are deployed.

## Fixed during v2 (before this pass)

- Signed-out pages read through definer functions that strip emails, clamp limits and escape search input; `anon`
  has a 3 s statement timeout and no table grants.
- The paid model task in fh-signals requires a worker key (constant-time compare, at least 32 characters) and is
  refused to everyone when the key is unset.
- The first worker key was rotated after it appeared in a terminal an agent read (2026-11-29).
- Every migration that touched row-level security, grants or per-person data went to `reviewer` first and was tried
  in a rolled-back transaction on the live database before it was applied.
