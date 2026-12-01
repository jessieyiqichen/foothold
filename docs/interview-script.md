# Foothold: project interview script (about 6 minutes, then questions)

Before you start: sign in to the demo account on foothold.vercel.app, at 1440 wide. Open these in tabs, in order:
Jobs, Companies, Thinking Machines Lab, Research, Model Behavior (`/roles/94967`), Tracker.
Backup role: Prime Intellect, Applied Researcher, Scientific AI (`/roles/10634`). Both checked live on 2026-11-30.
(Anthropic Research Resident, the first pick, was taken down by Anthropic on 2026-11-30; don't use it.)

Lines in quotes are what to say. Lines in [brackets] are what to click. Don't read it word for word: one sentence
per page is enough.

---

## 0. Opening (30 s)

"Foothold helps international students find startup roles they can actually get, and write to someone there.
For v2 my focus area was AI. You gave me two notes yesterday, so I'll start with those."

## 1. Jobs (40 s): your note on the labels

[Jobs tab]

"You said the labels next to each job were hard to read. So now it's a table, and every column has a name:
the kind of work, the location, the pay.
If a posting doesn't give the pay, it says 'Not stated'. If we haven't read it yet, it says 'Not read yet'.
It never leaves you guessing."

## 2. Companies (30 s): your note on the delay

[Click Companies in the nav]

"The delay was real. The page was asking the database twice, and on a cold start those requests piled up,
sometimes 5 to 20 seconds. Now the first page comes with the HTML, a placeholder shows in under a tenth of a
second, and the list is there in under a second."

## 3. A role page (1 min 30 s): the AI reads the posting

[Thinking Machines tab]

"This is the part I care most about. For an international student, the first question is: will they sponsor
my visa? That's usually buried in the posting.
Foothold reads every posting, about 37,000 of them, for visa sponsorship, OPT, citizenship, years of
experience and pay. Rules first, and the model only for the sentences the rules can't settle."

[Under "How it fits you", click "Why ▾", so the posting's sentence shows]

"And it always shows the sentence it read it from. Here: "Visa sponsorship: We sponsor visas." So you don't have to trust the AI. You can check it in one second."

(The visa line shows only if the demo profile says you need sponsorship: check this before the interview. "At a
glance" lists "Sponsors visas" without its sentence. Fallback: on Jobs, click a pay figure in the Pay column, which
shows its sentence the same way.)

## 4. Write a message (1 min 30 s): the draft harness

[Click Write a message]

"Then it drafts a short note to someone at the company. It doesn't just prompt and print.
First it plans: which role, which angle, which line from my resume. That plan is checked against my resume.
Then it writes, and code checks the draft: no job title I don't have, no copying the company's own words,
no asking for a referral in the first note. If a draft fails, a stronger model takes over."

[While it loads, or when it shows]

"To tune this I built an eval: 12 real roles, and a second model judges each draft on three things.
Is it true to the resume, does it sound like a person, does it fit the role. At the start 4 of 9 passed;
the fixes are in the log."

## 5. Tracker (1 min): what happens after

[Copy the draft. When "Sent it?" shows, point at it. Then the Tracker tab]

"Foothold can't see my email, so after I copy a message it asks 'Sent it?' instead of guessing.
In the Tracker each role has a stage: saved, reached out, replied, interviewing.
If I reached out and nothing changed in 7 days, it moves up into 'Needs you' with a follow-up draft."

## 6. Close (40 s): no clicking

"Two more things behind the scenes. Evals for the posting reader too, checked by hand against real postings.
And a security pass: every table is locked to its owner, every AI call has a rate limit and a token cap,
and new accounts get a smaller daily limit so nobody can burn the budget.
Next I'd move the server next to the database for speed, and let people add roles they found elsewhere."

---

## If they ask

| Question | Say |
|---|---|
| Why AI as the focus? | "Reading postings and writing the first note take the most time and go wrong most often. So the AI goes there, and every judgment shows its source." |
| How do you know it's right? | "Evals. Drafts on 12 real roles with a model judge; the posting reader on postings I checked by hand. I measure before and after every fix." |
| Hardest part? | "Stopping the model from inventing things about me. The fix was to make it plan first and check the plan against my resume in code, not in the prompt." |
| What would you do next? | "Speed: put the server next to the database. Then adding roles found elsewhere, and a real domain so sign-in moves off the dev setup." |
| Why not just use ChatGPT? | "ChatGPT doesn't know which of 37,000 postings sponsor visas. And it won't check its own draft against your resume. Foothold does both, and there's a button to ask Claude or ChatGPT with the facts already typed in." |

## If something breaks

| What happens | Say, then do |
|---|---|
| The draft fails | "That's the code check refusing a draft, which is the point." Click Write again |
| A page is slow | "That's the cold start I mentioned." Keep talking, it comes |
| The role page won't load | Switch to the Prime Intellect backup tab |
