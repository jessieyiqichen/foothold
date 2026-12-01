# Ownership (Foothold)

When more than one agent or session works in this repo, read this table before starting. If you are not on it, or your row is wrong, fix the table. It is the only source of truth.

The four design decisions were made with the user on 2026-11-10, one at a time: split by file area; only the lead does dangerous actions; checking depends on the kind of change; two rules are enforced by a hook.

## Who owns which files

| Role | Brief | May change only | Does not touch |
|---|---|---|---|
| lead (the session talking to the user) | `AGENTS.md` | `docs/`, `README.md`, `AGENTS.md`, `log.md`, `.claude/`, `scripts/` | Code owned by another role, unless that role is not running |
| data-scout | `.claude/agents/data-scout.md` | `supabase/functions/fh-scout/`, `supabase/functions/fh-jobs/`, `supabase/functions/fh-roles/`, `supabase/functions/fh-signals/`, `supabase/migrations/*foothold*` (migrations for per-person tables that a page owns, such as `fh_profiles`, `fh_drafts` and `fh_draft_runs`, are web-ui's; one that spans both, like matching, is data-scout's and always goes to `reviewer`) | `apps/web/src/`, `evals/` |
| judge-eval | `.claude/agents/judge-eval.md` | `supabase/functions/fh-judge/`, `evals/`, `apps/web/src/lib/judge/` | Data workers, pages |
| web-ui | `.claude/agents/web-ui.md` | `apps/web/src/app/`, `apps/web/src/components/`, `apps/web/src/lib/` (not `apps/web/src/lib/judge/`), `apps/web/e2e/`, migrations for the per-person tables a page owns | the rest of `supabase/` |
| (shared) | none | `packages/core/` belongs to the lead: the vocabulary is reviewed by the user, and a change there re-tags every posting and every profile. Another role proposes a change, the lead makes it | |
| reviewer | `.claude/agents/reviewer.md` | Nothing: it reads and reports | Any write |

## Only the lead does these

| Action | Why |
|---|---|
| Apply a database migration, deploy an Edge Function | All agents share one Supabase project (with Assignments 4 and 5 in it); a deploy replaces the whole function |
| `git push`, deploy to Vercel | The user looks at interface changes locally before they go live |
| Change Cron, keys or RLS rules | Standing rules and permissions: the user must know |
| Tell the user what an agent found | An agent's report is not proof: the lead checks the diff and the tests first |

## Any agent may

Read the database, read logs, run the tests. Read-only, without going through the lead.

## Checking a hand-back

| What came back | How it is checked |
|---|---|
| Read-only research | The lead spot-checks the key numbers and tells the user which were re-checked and which are only the agent's |
| Ordinary code | The lead runs the tests and reads the diff |
| Anything touching RLS, permissions, user data or keys | `reviewer` first, then the lead, then it is applied |

## Enforced by a hook (`.claude/hooks/guard.mjs`)

| Rule | Where it comes from |
|---|---|
| No tool and no shell command touches an env file | 2026-11-10: the lead copied a whole env file with `cp`; the Read/Edit deny rules did not stop it |
| Staging names files one by one: no `git add -A`, `git add .`, a directory, or `git commit -a` | The user's multi-session rule: a session once carried off another session's uncommitted work |

## Handing work over

| Rule | How |
|---|---|
| One task, one agent | The brief states the goal, the paths it may change, what done looks like, and what not to do |
| Test first | Logic lives in `lib/`; vitest runs on saved real responses; tests pass before the hand-back |
| Commits | Each agent stages only its own files, by name; `git status --short` first to see whose changes are in the tree |
| The hand-back | Files changed, the test output as printed, what is not done, what the lead must apply or deploy |
| Running in parallel | Only when two agents' paths do not overlap; otherwise they queue |
| Three states of done | Committed, pushed, deployed and checked: reported separately |

## Running now

| Date | Role | Doing | State |
|---|---|---|---|
| 2026-12-01 | web-ui (session foothold·people-page, own worktree) | Connections (/connections; /people redirects there): who a signed-in person can write to at the companies they care about, and a search for any company, from what Foothold already holds; Companies leaves the nav and Connections takes its place (/companies stays reachable). Files: `apps/web/src/app/people/`, `apps/web/src/components/people/`, `apps/web/src/lib/people/`, `components/ui/Nav.tsx` and nav copy | Merged into local main (e77e849) 2026-12-01; pushed on the user's word |
| 2026-12-01 | web-ui (session foothold·mcp, own worktree) | A read-only Foothold MCP server for AI agents: search roles, a role's facts with their sentences, the apply link, and Foothold's drafting rules as a prompt. Files: `apps/web/src/app/api/mcp/`, `apps/web/src/lib/mcp/`, `apps/web/package.json` | Merged into local main (5e3d19f) 2026-12-01; nothing signed-in, nothing that spends model or search budget; pushed on the user's word |
| 2026-12-01 | lead, with data-scout (worktree `.claude/worktrees/agent-a632ec787e94802a1`) | fh-jobs careers task (boards from companies' own sites) and search task (Brave); migrations 20261201410000, 410100, 410200, and 20261111230000 (ats systems) | Merged be688b9. Live: careers task, its schedule, fh-jobs v13, 20261111230000. Not applied: 20261201410100 (search), waits on the user's BRAVE_API_KEY |
| 2026-12-01 | lead, with web-ui session fh-experience-filter (worktree `.claude/worktrees/experience-filter`) | One Experience filter: migrations 20261201420000 and 420100, Jobs filters | Live a432aa1. The walk-fixes branch's 20261130300000_foothold_level_ranking.sql must be rewritten onto the 19-argument fh_roles before it is applied |
| 2026-11-30 | web-ui (session fh-web-ui, worktree `../foothold-outside-roles`, branch `outside-roles`) | Adding a role found elsewhere (docs/tracker.md): `20261130200000_foothold_outside_roles.sql` (fh_outside_roles, fh_outside_drafts, fh_outside_reads), an allowlisted single-posting read through `supabase/functions/fh-jobs/lib/parse.ts` (imported, not changed), drafts for an outside role on `/api/drafts`, the Saved page rows. Reviewer and security-reviewer | Server side and migration committed (70dd216), not applied; page side waits on the user's choice of list placement |
| 2026-11-30 | data-scout (session fh-data-scout, worktree `../foothold-parse-fix`, branch `parse-fix`) | `fh-jobs/lib/parse.ts` plain(): the whitespace regex is quadratic on long runs of \r or nbsp (40k chars: 2.5 to 3.4 s, found by the outside-roles review); make it linear, same output | Sent 2026-11-30 |
| 2026-11-30 | web-ui (session fh-ci, worktree `../foothold-matches-speed`, branch `matches-speed`) | Signed-in Jobs asks for roles without waiting on the browser's profile read: the server reads the caller's own profile in `app/matches/layout.tsx` and hands it over through `components/profile/InitialProfile.tsx`. Touches `app/matches/*`, `components/profile/useProfile.ts`, `components/auth/useSessionDb.ts` (every page), `components/matches/MatchesScreen.tsx`, `lib/profile/initial.ts`. No migration | Merged and live 2026-11-30 (989c577). Live, signed in, one run in a hidden pane: roles start with the profile read, 175 ms after Clerk (was 1,272 ms), list in 951 ms after Clerk (was 4,267 ms) |
| 2026-11-30 | lead | `/jobs` (the old Nudge page) redirects to `/matches` and is open exactly, so a signed-out visitor lands on Jobs (user: redirect, not delete) | Live 2026-11-30 (ea38d7d); live /jobs answers 307 to /matches |
| 2026-11-29 | web-ui (session fh-landing-pages, worktree `../foothold-public-cache`, branch `public-cache`) | Signed-out speed: Jobs and Companies start without waiting for Clerk; the unfiltered Jobs page, the numbers strip and Companies page 1 from a 5-minute server cache (anon key, public functions only). Touches `app/matches/page.tsx`, `app/companies/page.tsx`, `components/matches/LandingRoute.tsx`, `lib/public/` | Handed back 2026-11-29: 4 commits (150644c), reviewed, 1571 tests pass; not merged |
| 2026-11-29 | web-ui (session fh-ci, worktree `../foothold-speed`, branch `speed-chain`, from main 8890c11) | Shorten the signed-in chain: the Assignment 5 store (`DataSync`, `Notifier`) out of the root layout into the old pages only; Foothold's pages ask for their data without waiting on the shell. Touches `app/layout.tsx`, `components/Notifier.tsx`, the old pages' layouts, the shell's reads. Not the Saved page or tracker files (fh-web-ui), `app/jobs/page.tsx` gets the one DataSync element (a layout there would wrap the three landing pages) | Handed back 2026-11-29: 4 commits on `speed-chain` (91ca3e8), reviewed twice, 1590 tests pass; not merged |
| 2026-11-29 | speed (session fh-landing-pages, measuring only) | Where the homepage and Jobs load time goes: live and local timings, Vercel function durations, read-only explain analyze, Clerk waits. Changes nothing; reports numbers and proposed fixes for the user to choose | Sent 2026-11-29 |
| 2026-11-29 | web-ui (session fh-web-ui, worktree `../foothold-tracker`, branch `tracker`, from local main 8890c11) | The tracker, `docs/tracker.md`: Saved as the tracker, stages and Closed reasons, the one-tap Sent it?, the 7-day nudge and follow-up draft, adding an outside role by link or form. Owns `apps/web/src/` for this, a migration for `fh_decisions` and outside roles (lead applies, reviewer first), an allowlisted posting fetch (security review) | Merged into local main 27d54ad, migration applied 2026-11-29; outside roles deferred until after the fair |
| 2026-11-29 | web-ui (session fh-web-ui, worktree `../foothold-web-clera`, branch `web-clera`) | Clera lessons 19 (fit checklist with "the post doesn't say"), 21/15/11 (missing data named, a line under each title, filters show their value), then 10/20 (why few matches, by reason). Pages in `apps/web/src/`; owns the Jobs filter bar and `app/roles/[id]/`. Not the Profile page or the "What they ask for" line (lead), not `lib/alumni/` | Sent 2026-11-29; design one question at a time with the user |
| 2026-11-29 | judge-eval (session fh-judge-extract, worktree `../foothold-judge-clera`, branch `judge-clera`) | Clera lesson 1: requirements read from the posting (sponsors or not, OPT/CPT, citizenship or clearance, relocation, years asked) as yes / no / not stated with the quoted sentence; `supabase/functions/fh-signals/`, `evals/signals/`, `apps/web/src/lib/judge/`, a migration the lead applies that also adds the filter params to `fh_roles`, `fh_roles_facets` and `fh_public_roles` (data-scout idle; lead agreed 2026-11-29, facets timing measured before and after, grants kept). The filter UI goes to web-ui | Applied 2026-11-29 by the lead (300000 to 300300, after a rolled-back trial), fh-signals v3 deployed (version 6), rules run over all 37,039 open postings (0 emptied, 3,230 with pending sentences for the model task, not run). Branch `judge-clera` not merged |
| 2026-11-29 | web-ui (session fh-landing-pages, worktree `../foothold-landing-clera`, branch `landing-clera`) | Clera lessons 9 (FAQ computed from Foothold's own counts on the company page) and 8 ("Ask your AI about this" links, public role facts only). New components plus `app/companies/[id]/`; the role page shows them through `CompanyScreen`, no insertion needed | Merged into local main 2026-11-29 (bd25679), not pushed |
| 2026-11-22 | foothold·招聘原文提取 (side session, worktree `../foothold-judge-extract`, branch `judge-extract`) | v2 Judge signals (years, salary, visa, equity, 401(k)) with quotes, `docs/judge-signals.md`: `fh_posting_signals` migration, `supabase/functions/fh-signals/`, `evals/signals/`, Jobs filters and role lines in `apps/web/src/`, the matching functions. Design agreed by the user question by question | Done 2026-11-22: applied, deployed, rules run over all open postings, squash-merged into main |
| 2026-11-10 | lead | Jobs worker (fh-jobs): batches over every company | In progress |
| 2026-11-22 | web-ui (session "foothold·实习应届远程专题页", worktree `../foothold-landing-pages`, branch `landing-pages`) | Internship, new-grad and remote landing pages on Jobs: new routes, a small entry point, public paths in `lib/auth/routes.ts`; no database change. Design agreed by the user question by question (3 questions); reviewed; the user saw it locally (port 3102) signed in and out | Merged into main (6afe8d1). Worktree `../foothold-landing-pages` idle; left in place because it holds the user's env link |
| 2026-11-22 | lead | Jobs and Companies open to signed-out visitors: `20261122100000_foothold_public_browse.sql` (four definer functions for anon), public paths, the Companies page, signed-out Jobs and company pages, the numbers strip. Design agreed by the user question by question; reviewed | Not committed |
| 2026-11-21 | lead | v2 step 2, the drafts' harness: `20261121140000_foothold_draft_harness.sql` (`fh_profiles.pitch`, `fh_draft_edits`), two-step drafting in `apps/web/src/lib/drafts/`, `/api/pitch`, the profile's intro and kept edits, Try another angle. Design agreed by the user question by question; reviewed | Not committed |
| 2026-11-21 | lead | v2 step 1, one flow and one card: `fh_company` migration, `/companies/[id]` and `/roles/[id]`, Today as a list, Saved and All roles linking to the company page, a chosen role for drafts. Touches `apps/web/src/` and `supabase/migrations/20261121100000_foothold_company_page.sql`; the user agreed the design question by question | Not committed |
| 2026-11-11 | ci-baseline (one-off session, branch `chore/ci-baseline`) | CI workflow, `typecheck` script, README "Checks"; touches `.github/`, `package.json`, `README.md`, `apps/web/src/lib/harness/guard.test.ts` | Committed, not pushed |
