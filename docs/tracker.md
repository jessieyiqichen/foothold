# Tracker: following a role after you save it

Agreed with the user on 2026-11-29, one question at a time, each from a mockup. Why: Clera has a tracker (Matched, Sent,
Talking, Interviewing, Offer) and Foothold stopped at "Reached out"; the user's rule is that Foothold has every feature
a competitor has, and does it better where it can.

## The five decisions

| Question | Decision | Why |
|---|---|---|
| Where it lives | The Saved page becomes the tracker: one list, a stage on each row, a "Needs you" group on top, a filter by stage. No new page, no board | Saved and Reached out already live there; a list works on a phone; the design system already gives Saved its cards and rows |
| Stage names | Saved, Reached out, Replied, Interviewing, Offer; and from any stage, Closed with a reason: No reply, Turned down, I passed. Skipped ("Not for me") stays apart and never shows here | Foothold's own words: the person picks and writes, Foothold does not "match" or "send". The existing saved and reached_out rows keep their meaning |
| How a stage moves | Saving puts a role in Saved at once. After "Copy message" on a draft, a one-tap question: "Copied. Sent it?" with "Mark reached out" and "Not yet". Replied, Interviewing, Offer and Closed are set by hand on the row | A copied message is not a sent one; the follow-up clock must start only when the person says it went out. Foothold cannot see mail or LinkedIn |
| Follow-up nudge | 7 days after Reached out with no change, the role moves into "Needs you": "Reached out Nov 21, no reply in 8 days", with Draft a follow-up (a short second note built from the first message, counted against the same 10 drafts a day), They replied, Close it, Remind me in 7 days | A working week is the usual advice for a cold note; Clera has no follow-up draft |
| Adding a role found elsewhere | "+ Add a role you found elsewhere": paste a link first. A link from a hiring system Foothold already reads (Greenhouse, Lever, Ashby and the rest fh-jobs knows) fills in title, company and posting text, so the fit checklist and drafts work for it. Any other link: a form (Title*, Company*, Notes) with the link kept, never fetched | Every role can be added; the ones Foothold can read get everything a listed role has |

## Limits that come with it

- Only hosts on an allowlist of known hiring-system APIs are fetched, by Foothold's server, through the same parsers
  fh-jobs uses; any other URL is stored as text and never opened (no SSRF, no LinkedIn crawling).
- An outside role belongs to the person who added it: row-level security, as fh_decisions.
- No mail reading, no relay inbox: stages after Reached out are the person's word.

## Status (2026-11-29)

- Live on the database, merged into local main (27d54ad): stages, Closed reasons, Sent it?, the 7-day Needs you with
  its four actions, follow-up drafts.
- Adding a role found elsewhere: first deferred until after the 2026-12-01 fair (user's decision, 2026-11-29), then
  started on 2026-11-30 (user: "都可以做，这些事情"), on branch `outside-roles`. Four pieces when it is
  picked up: a per-person table (reviewer); the allowlisted single-posting fetch, reusing `fh-jobs/lib/parse.ts` and
  `LINK_HOSTS` in `apps/web/src/lib/jobs/boards.ts` (reviewer and security-reviewer); drafts for an outside role (the
  route reads fh_companies and fh_postings by company id today); where outside roles sit in the list (a design question
  for the user).
