# Foothold: project fair demo (about 4 minutes, then questions)

For the fair on 2026-12-01. The TA interview script it grew from is `interview-script.md`.

Before you start: sign in to the demo account on foothold.vercel.app, at 1440 wide. Open these in tabs, in order:
Jobs, Thinking Machines Lab, Research, Model Behavior (`/roles/94967`), Tracker.
Backup role: Prime Intellect, Applied Researcher, Scientific AI (`/roles/10634`). Both open on 2026-12-01; the nightly
refresh closes roles a company takes down, so check both again before the fair (17:30).
Jobs lives at `/matches`; the old `/jobs` address redirects there and keeps its filters (fixed 2026-12-01).

## Booth version (the fair is a walk-around: most people stay a minute or two)

Say the opening to everyone, show one thing, then follow what they ask. The full walk-through below is for someone
who stays.

**Opening (30 s).** "Foothold helps international students find startup roles they can actually get, and write to
someone there. The things that decide it for us, visa sponsorship, years of experience, pay, are buried in the
posting. So Foothold reads every posting, and always shows you the sentence it read."

[Thinking Machines tab. Under "How it fits you", click "Why" so the posting's sentence shows]

"You don't have to trust the AI. You can check it in a second."

**Then one of these, by who is in front of you:**

| They are, or they ask | Show | Say |
|---|---|---|
| A classmate who is job hunting | Jobs, tick "Hide roles that won't sponsor" | "A posting that doesn't say stays in: we never guess." |
| Curious about the AI; the instructor or a TA | Write my first message (a draft is saved for Thinking Machines; Write again for a live one) | "It plans first, and code checks the plan against my resume, so it can't invent things about me. I measure it with an eval on 12 real roles." |
| "And then what?" | Tracker | "It can't see my email, so after I copy a message it asks 'Sent it?' instead of guessing. Seven days with no reply, it brings the role back with a follow-up." |
| "How do I find a person?" | Connections, pick two companies (no Find alumni before 18:00) | "I pick the companies, and it searches public pages for people from my schools who work there." |
| They want to try it | Turn the laptop to them, on Jobs | Let them filter and open a role |

**The two questions most people ask:** "Why not just use ChatGPT?" and "Where do the roles come from?" Both are in
"If they ask" at the end.

**At the table:** laptop plugged in and awake, screen bright, the tabs above open and signed in before people arrive.

---

Lines in quotes are what to say. Lines in [brackets] are what to click. One sentence a screen is enough; let people
click.

---

## 0. Opening (20 s)

"Foothold helps international students find startup roles they can actually get, and write to someone there. The
hard part is that what matters to you, visa sponsorship, years of experience, pay, is buried in the posting. So
Foothold reads every posting for you, and always shows the sentence it read."

## 1. Jobs (60 s): find roles you can get

[Jobs tab]

"About 16,000 roles from the last 60 days, from about 1,600 startups' own job boards, refreshed every morning. When a
company takes a role down, it disappears here the next day."

[Experience: pick New grad, 0-2 years, then Show roles]

"Experience is read from the posting: the years it asks for, or the title when it gives none. A Senior title is never
counted as new grad."

[Work rights: tick "Hide roles that won't sponsor"]

"And Work rights hides roles that say they won't sponsor. A posting that doesn't say stays in: we never guess."

[Click a card on the left]

"The role opens on the right, so I can go down the list without losing my place."

(Both demo roles state no years, so they sit under Not stated. Signed in, the profile's Experience includes Not
stated by default, so they are in the list; picking only New grad hides them, so to open Thinking Machines use its tab.)

## 2. A role page (60 s): the AI reads the posting

[Thinking Machines tab]

"Foothold read this whole posting, and about 37,000 others, for visa, OPT, citizenship, years and pay. Rules first,
and a model only for the sentences rules can't settle."

[Under "How it fits you", click "Why" so the posting's sentence shows]

"It always shows the sentence it read. So you don't have to trust the AI: you can check it in a second."

(The visa line shows only if the demo profile says you need sponsorship: check before the fair. Fallback: on Jobs,
click a pay figure, which shows its sentence the same way.)

[Point at Apply on the company's site, and Read the full posting]

"Apply goes straight to the company's own page. The full posting is here too, in its own box."

## 3. Write my first message (60 s): the draft harness

[Click Write my first message: the box opens and the draft starts writing by itself. If a draft is already saved, it
shows that one; click Write again for a fresh one]

"It drafts a short note to someone at the company. It plans first: which role, which angle, which line from my
resume, and that plan is checked against my resume. Then code checks the draft: no title I don't have, no copying the
company's words, no asking for a referral in a first note. If a draft fails, a stronger model takes over."

"To tune it I built an eval: 12 real roles, and a second model judges each draft: true to the resume, sounds like a
person, fits the role."

## 3a. Connections (30 s): who to write to

[Connections tab. Click two company cards, then Find alumni at the bottom]

"A message needs a person. Here I pick the companies I care about, my best fits come first, and Foothold searches
the web for people from my schools who work there. Every name is a public search result with a link, and it says so:
nothing is scraped from LinkedIn."

[Point at a result card, then "Write a message"]

"Each search costs money, so everyone gets a few a day, and the page shows how many I have left."

(Searches reset at 18:00 Chicago time, midnight UTC. The demo account's were used up on 2026-12-01, so before 18:00
show the picking only and do not press Find alumni: results are kept only while a tab stays open, never stored, so a
reload cannot bring them back. After 18:00 the press works again.)

## 4. Tracker (30 s): what happens after

[Copy the draft. When "Sent it?" shows, point at it. Then the Tracker tab]

"Foothold can't see my email, so after I copy a message it asks instead of guessing. The Tracker is a board: saved,
reached out, replied, interviewing. Seven days after I reach out with no change, the role moves into Needs you with a
follow-up draft."

## 5. Close (20 s)

"Behind the scenes: every table is locked to its owner, every AI call has a rate limit and a token cap, and the job
data refreshes itself every morning. It reads each company's own careers page, respecting robots.txt, to find job
boards we couldn't guess."

---

## If they ask

| Question | Say |
|---|---|
| Where do the roles come from? | "The startups' own job boards, from YC and VC portfolio lists and Hacker News. Never LinkedIn or other job sites. A new task reads each company's careers page for its board, and only takes a board named like the company." |
| How fresh is it? | "Every morning each board is read again: new roles come in, roles taken down are closed. 255 came in and 730 closed on the last day I checked." |
| How do you know it's right? | "Evals. Drafts on 12 real roles with a model judge; the posting reader on postings I checked by hand. I measure before and after every fix." |
| Hardest part? | "Stopping the model from inventing things about me. The fix was to make it plan first and check the plan against my resume in code, not in the prompt." |
| Why not just use ChatGPT? | "ChatGPT doesn't know which of 37,000 postings sponsor visas, and won't check its draft against your resume. There's also a button to ask Claude or ChatGPT with the facts already typed in." |
| What's next? | "Searching the web for job boards the careers pages don't link, a real domain so sign-in moves off the dev setup, and adding roles found elsewhere." |

## If something breaks

| What happens | Say, then do |
|---|---|
| The draft fails | "That's the code check refusing a draft, which is the point." Click Write again |
| A page is slow | "Cold start." Keep talking, it comes |
| The role page won't load, or the role is closed | Switch to the Prime Intellect backup tab |
| A filter shows nothing | Click "Clear all" above the list |
| "That's today's searches used up" | "Each alumni search is paid for, so there is a daily cap. It resets at 6 pm." Move on to the Tracker |
