# Foothold v2: what changed since v1, and why

v1 was submitted on 2026-11-17. v2 is live at https://foothold.vercel.app for the project fair on 2026-12-01. Area of
focus: **AI**. Every change below is in `log.md` with its date, the user's words and the numbers; this page is the
summary.

## 1. What people did with v1, and what v2 changed because of it

The v1 test (`docs/v1-user-tests.md`, two people, 2026-11-17) found three problems. They were the first three things
fixed.

| Seen in the v1 test | What v2 does |
|---|---|
| The card is too long (2.3 screens) | Today shows five short cards on one page. Each opens a company page with one action card: why it fits, the best role, Write a message; the rest is below it |
| All roles and the cards are not connected | The company is the unit. Every role in Jobs opens its company page with that role chosen, so saving and writing happen in one place whichever way the person came in |
| The flow is not smooth | One path: Today or Jobs, then a company page, then a draft, then Saved. Saved is now a tracker (section 4) |

## 2. The AI work (the area of focus)

| What | How it works | How it is checked |
|---|---|---|
| A harness for the drafts | Standing rules, the person's own one-line introduction, the chosen role's posting text, a plan step (role, angle, resume line) checked against the sources, then the email. Code checks refuse a claimed title, stock phrases, a referral ask, words copied from the company, and subjects over 8 words; a failing model hands over to a stronger one inside the route's 60 s. The way the person edits drafts is kept (last five) and fed into the next one | `evals/drafts`: 12 real roles, a second model judges against three bars the user chose (true to the resume, reads as a person, fits the role) and every problem must quote the letter. Baseline 4 of 9 passed; the fixes it found are in `log.md` (2026-11-22) |
| Judge: what a posting really asks for | Years of experience, salary, visa, equity, 401(k), and four requirements (sponsorship, OPT/CPT, citizenship or clearance, relocation), each yes / no / unclear / not stated **with the sentence it comes from**. Rules first; Gemini only for sentences the rules cannot settle. Run over all 37,039 open postings | `evals/signals` and `evals/new-grad`: held-out real postings hand-checked; requirements precision 27/28, 9/10, 14/17, 14/14 before fixes, all correct after (on a sample no longer held out) |
| Graduation window | Read from the posting and from the person's resume, shown as fits / close / outside, with both sentences | 80 real postings that mention graduating: 37 windows read, the rest state no date |
| Alumni to write to | People at the company from the person's schools, found through Brave Search, one search per school, schools taking turns; only titles and links, nothing stored, no emails guessed | Unit tests on saved real search answers |

## 3. Finding roles

- Jobs and Companies open to signed-out visitors; three landing pages (internships, new grad, remote).
- Filters with counts, and new ones from the requirements: Work rights (sponsors, won't sponsor, citizens only, OPT/CPT,
  relocation). A role whose post does not say stays in.
- One Experience filter in place of Level and "Up to N years" (user, 2026-11-30): Internship, New grad 0-2, 3-5, 6+,
  Not stated. The years the posting asks for decide; with none, the title does; a Senior, Staff or management title
  is never New grad. Live 2026-12-01; old links still load.
- Jobs on a wide screen is a split view (after Simplify, user's screenshot): short cards on the left, the chosen role
  on the right, each scrolling on its own under one row of filters.
- A "How it fits you" checklist on each role: the person's own must-haves against the post, with "the post doesn't
  say" as its own state, never a pass or a fail.
- Missing facts are said out loud ("Pay not stated"), and every page title has one line saying what the page is.
- When few roles fit, "Why only a few" counts what each filter holds back, split into the person's filters and what
  companies ask for, with one key to loosen each.
- A company page answers common questions from Foothold's own counts, and "Ask your AI about this" opens Claude or
  ChatGPT with the public facts typed in.

## 4. Follow-up: Saved is a tracker

Saved, Reached out, Replied, Interviewing, Offer, and Closed with a reason. After copying a draft Foothold asks "Sent
it?" instead of guessing. Seven days after Reached out with no change, the role moves into "Needs you" with a
follow-up draft. Designed with the user one question at a time (`docs/tracker.md`). On a wide screen it opens as a
board, one column a stage (2026-11-30).

## 4a. From the TA's notes and the last days before the fair (2026-11-29 to 2026-12-01)

| The TA or the user said | What changed |
|---|---|
| The labels beside each job were hard to read | Jobs became a table with named columns, then the split view above; a posting not read yet says so |
| Companies was slow | The first page arrives with the HTML |
| Too much small print on a role page | Removed; the FAQ went too, "Ask your AI" and About moved under the Reach out card |
| No way to apply, no way out of a role page | An Apply key to the company's own page; a Back link to wherever the person came from |
| Long postings, long drafts | Read the full posting scrolls in its own box; Write my first message opens the draft in a box over the page |
| "Page not found" on a role that was taken down | The daily refresh compares against every id the board lists, past the 300 it reads, so taken-down roles close (604 closed on the first run) |
| "没有自动跑的，全部改成自动吧" | Every worker task runs on its own each day: board refresh, board discovery, tags, the posting reader, the level labels |
| The data was not big or new enough | A careers task reads each company's own careers page (robots.txt first, AI opt-outs respected, at most 7 requests a company) and takes only a board named like the company. First real runs: 123 roles at 4 companies with no board before; it finishes its first pass over 4,781 companies in about four days. A Brave search task for the rest waits on the user's key |

## 4b. Connections and the last polish (2026-12-01)

Connections began as a second list of the saved companies, and the user said it repeated the Tracker. It is now the
place to choose who to look for: about 1,350 hiring companies as poster cards, the person's best fits first, with a
name search. The person picks cards, as many as they have alumni searches left today, and one Find alumni key shows
who they could write to at each, on the right of a split view (a sheet on a phone). A Tracker card's Find people
arrives with that company already picked. Searches are paid for, so the page reads the person's own count and never
offers more than the server allows; the server still counts for real.

| The user said | What changed |
|---|---|
| Connections and the Tracker were basically the same page | Connections became the company picker above |
| The result cards jumped in size when alumni arrived | Result cards keep one height while searching and after; waiting rows hold the place |
| Two Find alumni keys were a repeat | One key, in the pick bar |
| Today was rigid and plain | A top pick as a large card and the other four as poster cards; the date and how many are saved under the title; waiting blocks instead of a line of "Loading" |
| Could pages look less like text | Every company carries the same coloured initial square on Today, Tracker, Companies, Connections and the role page; page titles carry a small poster shape; the chosen row in Jobs has a mustard bar |
| The first-message box grew when the message showed, then opened empty | The box has one size, the fields are there from the start, and the key that opens it starts the writing |

The last polish was built by three sessions working at once on separate files, then merged, tested and checked in the
browser by the lead session.

## 5. Design and speed

- A design system written down and applied to every Foothold page (`docs/design-system.md`): one link style, keys vs
  cards, tags without frames, six type sizes. Profile page laid out as a column with an index.
- Speed, measured before and after: signed-out Jobs and Companies arrive with 50 rows in the page from a 5-minute
  server cache (about 1.5 s to under 0.3 s, and no more 3 s timeouts); signed-in pages no longer load the old
  Assignment 5 data; Today and Jobs ask for their data alongside the profile instead of after it.
- Slow text processing in two background workers (fh-jobs, fh-scout) made linear: a 40,000-character run of spaces
  took 2.5 to 5 s, now under 2 ms. Reviewed and merged; live once the two workers are deployed.

## 6. What waits, and why

- Clerk's production instance needs a domain the user owns; the fair runs on the development instance.
- The model pass over about 770 unclear visa sentences waits on a new worker key; until then those show as "unclear"
  with their sentence.
- Company logos: the data has no logo field yet, so companies show a coloured initial; the shared component is where
  a logo would go.
- Security: see `docs/security-pass.md`.
