# Rules v3 (requirements): hand check on the held-out sample3 (2026-11-29)

Rules version 3 (commits 3f4f0ef, bd01d0f) were written without opening `sample3.json`: 77 open job-board postings,
no company board from the earlier samples. This is the first time any rule ran on it. Checked by Claude (the side
session "foothold·招聘原文提取") in `sheet3.md`, reading the posting text around each doubtful line; a hand check by the
agent, not the user's labels. Definitions: the four the user agreed on 2026-11-29 (`docs/judge-signals.md`).

Precision: is each stored yes / no right, given its quote and the posting?

| Signal | Stored | Correct | Precision |
|---|---|---|---|
| Sponsorship | 27 | 26 | 96% |
| OPT/CPT | 10 | 9 | 90% |
| Citizenship or clearance | 17 | 14 | 82% |
| Relocation | 14 | 14 | 100% |

Errors:

| # | Signal | Stored | Right | Cause |
|---|---|---|---|---|
| 8 | sponsorship | yes | no | "This includes, but is not limited to: F1-OPT, F1-CPT, H-1B, TN, L-1, J1, etc." lists the statuses the previous sentence refuses ("not considering candidates that need any type of US work authorization now or in the future"); read alone as a positive |
| 8 | citizenship | no (from sponsorship) | not stated | follows from the sponsorship error |
| 14 | opt_cpt | yes | not stated | a Global Mobility Lead's duties ("Manage employment-based immigration casework ... F-1 OPT/CPT"), not an offer to candidates |
| 30 | citizenship | yes | not stated (unclear) | "Visa: US citizen / visa only" can mean citizens or visa holders |
| 31 | citizenship | yes | doubtful | "Active Israel Security Clearance": a clearance is required, but the page calls this "US citizens only"; counted as wrong |

Recall, looked at by searching the texts of postings with nothing stored (not a full recall measure):
- Missed: #46 "eligible for work authorization through a sponsorship path that Cala Health is able to support. Sponsorship
  decisions are made individually" (conditional sponsorship, should be yes).
- Correctly left out: "willing to relocate" (#50, #51, #59), relocation as an HR or fleet duty (#52, #60), ITAR as a
  duty (#28), "Security Clearance ... nice to have" (#32), CPT as a phlebotomy certificate (#9), equal-opportunity lines.
- Sent to the model as intended: #1 and #2 (no new H-1B from abroad, but transfers and F-1 OPT changing to H-1B
  accepted), #40 and #53 (a bare "Visa sponsorship" / "Sponsorship available." under a heading).
- 28 of the 77 texts stop at the 6,000-character cut the database applies; a requirement after the cut cannot be read.

After the errors above are fixed, sample3 is no longer held out.

## After the fixes (51230f9): same sample, no longer held out

The fixes were written from the error table above with synthetic tests; data-scout did not open `sample3.json`. Running
them on sample3 (`sheet3-tuned.md`) changed only the lines below; nothing else moved, and 0 quotes fail the word-for-word
check. These figures are tuned on this sample and are not a held-out measure.

| # | Before | After |
|---|---|---|
| 8 | sponsorship yes, citizenship no (from sponsorship), opt_cpt pending | sponsorship no ("not considering candidates that need any type of US work authorization now or in the future"), opt_cpt no (the list) |
| 14 | opt_cpt yes (a job duty) | nothing |
| 3 | opt_cpt pending (a job duty) | nothing |
| 30 | citizenship yes | citizenship pending, for the model |
| 31 | citizenship yes (Israeli clearance) | nothing |
| 46 | nothing | sponsorship yes (conditional), citizenship no from it |

| Signal | Stored | Correct |
|---|---|---|
| Sponsorship | 28 | 28 |
| OPT/CPT | 9 | 9 |
| Citizenship or clearance | 15 | 15 |
| Relocation | 14 | 14 |
