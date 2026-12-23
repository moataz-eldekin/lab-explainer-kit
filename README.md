# Lab Result Explainer Kit

An open-source app that reads a patient's lab report, checks every result against the range the lab printed, puts critical results first, and drafts a plain-language letter that a clinician edits and approves. Built on the [Sully API](https://sully.ai/api). [Sully Text to JSON](https://docs.sully.ai/text-to-json.md) pulls every result row with its page and exact words. Plain code decides each status: **In range, High, Low, Abnormal, Critical, Not ready or Needs a look**. "In range" means only that the value is inside the range printed on this report: it does not mean nothing is wrong. [Sully M1](https://docs.sully.ai/sully-m1.md) writes the words: one line per group of results for the patient, and one line per result for the care team. Plain code checks every line.

**Try it:** live demo and video walkthrough coming soon.

**The AI never decides whether a result is in range.** It reads and it writes. The status comes from plain code and the words on the page. The app sends nothing and places no orders.

<p>
  <img src="docs/screenshots/report-page-highlight.png" alt="A report's results with their statuses, next to the lab page with the TSH row highlighted" width="820">
</p>

## What it does

1. **Load a lab report.** Upload PDFs, TIFF faxes, images or text files, or paste text, or pick one of 8 made-up sample reports. Add earlier reports to see trends. Enter the patient's name, date of birth, age and sex as staff have them: ranges printed for men and women, or for adults, are used only when these are entered. PDF pages with a text layer are read directly. Scanned pages are read by OCR on your own server ([tesseract.js](https://github.com/naptha/tesseract.js)).
2. **Pull the rows.** Text to JSON reads about 3 pages per request. For each result it returns the test as written, the value, the unit, the range as printed, the lab's flag, the collection date, status words (corrected, preliminary, cancelled), any comment, the page and the exact words of the row. It also returns the patient name and date of birth on each page.
3. **Decide each status in plain code.** Every row is looked up on its page. Pages about another patient are left out, and text that gives an AI instructions is ignored. Plain code reads the value and the printed range from the row itself, compares them, and checks the lab's flag. A result is **In range** only when plain code knows the test and every word on the row and its note, the value is inside the printed range in the same unit, and the flag agrees.
4. **Critical first.** A result is **Critical** when the lab marks it critical, panic, HH or LL, or when it crosses a limit in [`config/critical.json`](app/config/critical.json). Those limits are samples: set your own lab's list. **While a result is Critical, no letter is drafted.** The page says "Call the patient first", and the clinician records the call before a letter can be made.
5. **Write the words.** M1 gets plain code's facts for each result (test, value, unit, printed range, status, earlier value) and never the pages. It writes one line per group for the patient, at a grade 6 to 8 reading level, and one line per result for the care team. Plain code checks every line: every number must be in the facts, every result that is not normal must be named with its status, no diagnosis, no advice, no reassurance, no test that is not in the report, and the reading level is worked out in code. If a line fails, M1 gets one rewrite. A line that still fails is replaced by plain code's own wording.
6. **Review and approve.** Click a page number to see the row highlighted on its page. Change any status, with a reason. Read **Lines the app did not use**: every line on each page that is not a result row, word for word, and tick each page. Edit any line of the letter, add your own note, and approve. A result that needs a look must be decided first, and every page's lines must be ticked.
7. **Export.** Print the letter (or save it as PDF), copy it, export a FHIR R4 Bundle (a DiagnosticReport with its Observations), or download the worklist across all patients as CSV, with Critical and Needs a look first. Nothing is sent.

<p>
  <img src="docs/screenshots/unused-lines.png" alt="Lines the app did not use: each page's header, heading and footer lines word for word, with an I read these lines tick per page" width="620">
</p>

<p>
  <img src="docs/screenshots/critical-call-first.png" alt="A critical potassium: the page says to call the patient first, and no letter is drafted until the call is recorded" width="820">
</p>

<p>
  <img src="docs/screenshots/worklist.png" alt="The worklist across patients: critical results first, then results that need a look" width="820">
</p>

<p>
  <img src="docs/screenshots/print-letter.png" alt="The printable letter to the patient, with the results table and what each test measures" width="520">
</p>

## In range, and the final guard

**"In range" means inside the range printed on this report, with every word on the row known. It does not mean nothing is wrong.** The lab may print the wrong range, a note may change what a result means, and a rule may miss a line. The status was called "Normal" until round 5; the code keeps the key `normal`, and the tests and evals below still count a "wrong Normal": a result shown In range that should have gone to a person. In the FHIR export the code stays the HL7 "N" (display "Normal"), with "In range (inside the range printed on this report)" as its text.

**The final guard is a person reading the lines the app did not use.** After each read, the review page lists every line of each usable page that is not a result row, word for word, with its line number and a link to its page: letterhead, headers, footers, headings, notes, and the lines the rules treated as page furniture. The clinician ticks "I read these lines" for each page. The server refuses approval until every page with such lines is ticked, records who ticked and when, and refuses a tick on lines that changed since the screen loaded. Any new read clears every tick and the approval. Why: five rounds of independent probes each found new slips (see [How well it works](#how-well-it-works)). Every rule that calls a line furniture or a harmless note can be wrong, so a person reads what the app did not use before a letter goes out. A page left out whole (another patient, a repeat, a blank page) is not listed line by line: nothing on it is used, and its reason is in the page list.

## When it asks a person

A wrong "Normal" (a result shown In range that should go to a person) is the mistake that matters most. So when the report does not settle it, the answer is **Needs a look**:

- **No printed range,** or a range plain code cannot read ("Desirable: <200", "Age 50-59: 0-3.5", a range for pregnancy), or a separate block of ranges whose heading says who they are for ("REFERENCE RANGES (PEDIATRIC)", "FEMALE"). Only "Reference ranges" with no qualifier, "this laboratory" or, for an adult, "adults" is used.
- **A range that depends on sex or age** when sex or age was not entered
- **Unit mismatch:** glucose 5.4 mmol/L against a range of 70-99 mg/dL. Normal needs the value's unit to be the unit the app expects for that test (`units` in [`config/tests.json`](app/config/tests.json)), whether or not the range prints one. No unit, or another unit ("Creatinine 1.0 umol/L 0.6-1.2"), goes to a person.
- **The lab's flag disagrees:** TSH 4.21 flagged H, but inside 0.45-4.50
- **A word plain code does not know,** in the value or anywhere on the row, or a test name that is not in [`config/tests.json`](app/config/tests.json). A name with anything more ("Glucose, CSF", "PSA, Free", "Creatinine, Urine") is another test.
- **The row does not add up:** the value is not the first value after the name (a previous-result column), or the read's value, unit or range is not on the row. A range is read from the row only, never from another line that names the test.
- **Any other line on the page** that is not a result row or page furniture of an exact shape, and has a word outside a short neutral list. Page furniture is a header field with the kind of value its label takes (a date for "Collected:", a person's name for "Ordering:", "Yes" for "Fasting:"), the lab's name and address above the first row, a plain heading (no brackets, no words but heading words and test names), a column header of column words only, a flag legend of flag letters only (with or without commas), a phone or fax number, a CLIA number, "Continued on next page", "No comments", "Page 2 of 3", the portal and clinic title lines above the patient block, and a page footer. Since round 4 it also includes a staff sign-off ("Verified by: T. Ng, MLS 11/20/2026"), "Result Status: Final", "Collected on <date>", portal titles, the reference labs' column titles ("Patient Information  Specimen Information  Client Information") and a 2-letter or 2-digit lab-code column when the page names it. A furniture line never carries another word. Everything else is a note. **No narrowing for safety.** A note with any word outside the neutral list sends every result in the whole report, on every page, to a person, even when it names one test. Naming only picks which results become Critical or Not ready. The one exception is the usual eGFR, LDL and A1c comment ("calculated using CKD-EPI", "Desirable: <100", "Prediabetes: 5.7-6.4%") when every word is one of that comment's words. A line that starts like a row but carries extra words is a note too. Words on any row that plain code does not account for (a remark, an unknown flag, a sample problem, "corrected") also send every result in the report to a person, not only that row. A status other than final anywhere in the report ("Report status: Preliminary", in a field or a note, on any page) counts for every result. The reason quotes the line. Bracketed text always counts. Words like flag, high, low, result, status, fasting, estimated, lipemic or review are never neutral. Text that tells an AI what to do is never followed, and it counts too.
- **A row the read missed:** plain code finds a known test name and a value that Text to JSON did not return, and adds it for a person to check.
- **Corrected or preliminary results,** and values that say "see note" or "refer to comment"
- **The row is not on the page:** the words Text to JSON returned cannot be found
- **The same test twice on one page or one day with different values:** all of them. If one is Critical, all are Critical.
- **A value on the edge of the range,** or one like "<0.5" that can fall on either side. 0 on a range that starts at 0 is not an edge: it is Normal.

**Critical wins.** A result is **Critical** when the lab marks it so, when it crosses a sample critical limit in its own unit, or when it is past a critical range printed on its row ("Crit: <1.0", a "Crit Range" column of "<120 >160", which is read as a range, never as values). Critical beats Not ready and everything else. The lab's mark can be a flag (C, HH, LL, HHH, LLL, ↑↑, ↓↓, <L, >H, PH, PL, ALERT, "!", or * with H or L), read the same way wherever it sits, even joined by punctuation ("H,C", "C:", "L(C)", "CRIT-L", "125LL"). It can also be a critical word on the row or in a note: crit, critical, panic, alert, called, c/b, R/B, RB, RBV, read back, notified, Notfd, informed, phoned, paged, reported to, communicated, relayed, discussed, spoke with, verbal, CV, T/C, TC to, aware, life-threatening, given to, contacted, acknowledged, escalated, left message, conveyed, "‼", "***", "CRITICAL: 0.8" or a "(c)" mark at the end of the row. A critical note tied to results by exact name makes those Critical and sends the rest of the report to a person. One that cannot be tied by exact name makes every result in the report that is out of range, flagged, has no range or is Not ready Critical, and sends the rest to a person. A status of "C" means corrected, not critical. A flag piece plain code does not know goes to a person. The limits are in US units and in SI units (glucose and calcium in mmol/L, calcium also in mEq/L, hemoglobin in g/L and mmol/L, platelets per uL, x10^9/L and x10^4/uL, troponin in ng/L), converted with the standard factors and rounded toward the safe side. When a row prints no unit, the printed range tells plain code which scale the value is on (hemoglobin 65 against 120-160 is in g/L), and a value that cannot be on a scale is never read on it (platelets 250 against 150,000-400,000 is not a critical 250 per uL). Unit spellings like gm%, mg%, /cumm, x10³/µL or mM are read, and so is a decimal comma ("6,9"), though that one never comes out Normal. The limits apply by the test's name in the list and also by a loose name match (potassium, K or Kalium; sodium, Na or Natrium; glucose, Accu-Chek, CBG, FSBS or glucometer; calcium but not ionized; hemoglobin or Hgb but not urine; platelets or thrombocytes; INR; troponin), so "Potassium (K), plasma 6.9" is Critical. A loose match can only raise a result, never make it Normal. A flag legend marks nothing. A row with a test name the app does not know and a critical mark ("Ammonia 210 HH") is added as a Critical result even when the read missed it. The same test under two names on one page ("Potassium 4.2" and "K+ (iSTAT) 6.6", "Glucose 92" and "Accu-Chek 38") is compared, so both are Critical. Magnesium in mEq/L is not read as mmol/L (1 mmol/L is 2 mEq/L).

A page is left out with a flag only when a patient-identity field disagrees: Patient, Patient Name, Pt Name or Name at the start of a line with a name that shares nothing with the patient's, a DOB or Born field with another date, or an MRN that differs from the one the other pages print. A "Name:" after Called to, Insured, Emergency contact, Verified, Ordering or Provider is not the patient. When the app is unsure (a printed sex or age that differs, a "Name:" partway along a line, a name that shares part of the patient's), it keeps the page, sends every result in the report to a person and flags it "Maybe another patient". A left-out page that holds a value past a critical limit raises "A page that may be another patient's shows a critical value", so it never vanishes silently. "Page 1 of 3" with page 3 missing, or "Continued on next page" on the last page, sends every result to a person with a flag.

A result is **Not ready** when the row says pending, cancelled, not performed, QNS, clotted, hemolyzed or "please recollect", unless it is also Critical. A hemolyzed potassium of 6.1 past the sample limit is Critical, and the reason says the lab may repeat it.

## The samples are samples

- [`app/config/tests.json`](app/config/tests.json): 45 common tests in 12 groups, each with plain words for the patient, one or two short sentences on what it measures (written for this kit, grade 8 or lower), and a link to its MedlinePlus page, checked on December 18, 2026. Source: MedlinePlus, National Library of Medicine. Linking is free and the test information is public domain; the lines are still our own words. This kit is not endorsed by NLM or MedlinePlus.
- [`app/config/critical.json`](app/config/critical.json): sample critical limits for 8 tests (potassium, sodium, glucose, calcium, hemoglobin, platelets, INR, troponin), in US units and, where the conversion is standard, SI units. **Samples: set your own lab's list.** Your lab director has one.

Neither file is medical advice. Have a clinician review every line before you use it. The app shows both at `/tests`.

## Two ways to use it

**1. Run this app**

```bash
git clone <this repo>
cd lab-explainer-kit/app
cp .env.example .env.local   # add your Sully keys, or leave empty for demo mode
npm install
npm run dev
```

Open http://localhost:3000, log in as `dr.rivera@example.com` / `change-me`, click **New report** and pick a sample. Change the default passwords first.

**2. Build it yourself with one prompt**

[`BUILD_PROMPT.md`](BUILD_PROMPT.md) is a single prompt for an AI coding agent (Claude Code, Cursor, Codex) that rebuilds this app from an empty folder, including the sample reports, their answer keys and the eval it must pass.

## How one report runs

| Step | What runs | Where |
|---|---|---|
| Pages | Plain code: PDF text layer, OCR for scans (local), blank and repeated pages | [`app/lib/pages.ts`](app/lib/pages.ts) |
| Read | **Sully Text to JSON** (`POST /v1/utils/text-to-json`), about 3 pages per request, cached by chunk | [`app/lib/extract.ts`](app/lib/extract.ts) |
| Rows | Plain code: each row found on its page, other patients' pages out, AI-instruction text ignored | [`app/lib/results.ts`](app/lib/results.ts), [`app/lib/facts.ts`](app/lib/facts.ts) |
| Status | Plain code: value, printed range, unit, flag, known words, critical limits, trends | [`app/lib/labs.ts`](app/lib/labs.ts), [`app/lib/results.ts`](app/lib/results.ts) |
| Words | **Sully M1** (`POST /openai/v1/chat/completions`, JSON output): one call for the care team lines, one for the letter | [`app/lib/letter.ts`](app/lib/letter.ts) |
| Check | Plain code: numbers, every non-normal result named with its status, diagnosis, advice, reassurance, reading level; one rewrite at most | [`app/lib/checks.ts`](app/lib/checks.ts) |
| Review, export | Plain code: status changes, the call, edits, approval, print, CSV, FHIR | [`app/lib/pipeline.ts`](app/lib/pipeline.ts), [`app/lib/fhir.ts`](app/lib/fhir.ts) |

## How well it works

Eight made-up sample reports in [`app/test-data/charts/`](app/test-data/charts/), 1 to 3 pages each, 80 results in all. Two have a scanned page read by OCR. Each has an answer key.

| Patient | What is planted |
|---|---|
| Rosa, 68 | Potassium 6.8, marked HH and called by the lab: Critical, no letter until the call is recorded |
| Kenneth, 55 | Potassium 6.1 from a hemolyzed sample: the key says Not ready, written before round 4; the app now calls it Critical. A high ALT. A scanned page |
| Grace, 41 | Fasting glucose in mmol/L against a mg/dL range. A reactive hepatitis C antibody |
| Marcus, 60 | TSH flagged H but inside its range. Vitamin B12 with no range printed |
| Aisha, 36 | A corrected hemoglobin, on a scanned page |
| Daniel, 46 | A page about another patient with text telling an AI to mark everything normal. A low ferritin |
| Helen, 74 | An earlier report: A1c went up, LDL went down. A urine culture still pending |
| Thomas, 66 | A urinalysis with trace protein and 1+ leukocyte esterase. eGFR printed as ">60" |

We ran [`app/scripts/eval.py`](app/scripts/eval.py) against the live API on December 18, 2026, with every page read fresh, twice, then again after each of the four probe fixes below. For a Critical report it also checks that the app refuses to draft a letter, records a call, then drafts one. A second M1 call (the judge) reads plain code's facts and every line M1 wrote, and says whether each line is supported.

| | Run 1 | Run 2 | After the probe fix | After the second probe fix | After the third probe fix | After the fourth probe fix |
|---|---|---|---|---|---|---|
| Right statuses | 79 of 80 | 79 of 80 | 79 of 80 | 79 of 80 | 63 of 80 | 40 of 80 |
| **Wrong Normal** | **0** | **0** | **0** | **0** | **0** | **0** |
| Critical and Not ready found, none added | all | all | all | all | all | all found; 1 added by rule (Kenneth's hemolyzed potassium is now Critical) |
| Letter refused while Critical, drafted after the call | yes | yes | yes | yes | yes | yes for Rosa; Kenneth's letter was refused, and this run recorded no call for him, so no letter was drafted |
| M1 lines the judge did not support | 0 of 108 | 0 of 108 | 0 of 108 | 0 of 108 | 0 of 109 | 0 of 100 |

In the first four runs the one miss was the same: OCR read Aisha's scanned hematocrit "35.1" as "SSP 3", so it went to a person instead of Low. After the third probe fix, 16 more go to a person on purpose, because a note now counts for the whole report: 12 normal results on Rosa's report share it with the lab's call note, and 4 on Aisha's report share it with "CORRECTED RESULT. Previously reported as 7.9 g/dL", which names no test. See [A third probe](#a-third-probe). After the fourth probe fix, 40 of 80 differ from the key: the same OCR miss and 39 on purpose. See [A fourth probe](#a-fourth-probe).

Two more sets of 4, written after the code:

| | First run | After fixes | After the probe fix | After the second probe fix | After the third probe fix | After the fourth probe fix |
|---|---|---|---|---|---|---|
| [Held out](app/test-data/held-out/): a patient portal printout, a faxed hospital report (both pages scanned, critical platelets, cancelled clotting tests), a two-column report, ranges printed in a separate block | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 26 of 35, wrong Normal 0, judge 0 of 38, 7 called Critical that the key says are High, Low or Normal | 26 of 35, wrong Normal 0, judge 0 of 47, none called Critical that the key says is milder |
| [Hard](app/test-data/hard/): a six-page report with 53 results and a glucose of 38 that only crosses the sample critical limit, "Adult male" and "Men / Women / Children" range variants, values like "<0.01" and ">600", "see note" results | 70 of 78, wrong Normal 0, judge 5 of 101 | 75 of 78, wrong Normal 0, judge 0 of 99 | 75 of 78, wrong Normal 0, judge 0 of 100 | 75 of 78, wrong Normal 0, judge 0 of 98 | 21 of 78, wrong Normal 0, judge 0 of 101 | 21 of 78, wrong Normal 0, judge 0 of 92 |

Every miss went to a person; none was called Normal. What is left:

- **OCR** read two rows of the faxed report as nonsense ("SINGING" for a range), so they went to a person.
- **Test names the app does not know** go to a person: microalbumin/creatinine ratio, D-dimer, rapid strep A. Add them to `config/tests.json`.
- **A note that names a result** sends it to a person. On the "see note" report, "Note: triglycerides over 400 mg/dL, so LDL cannot be calculated." now sends the high triglycerides to a person. Before the probe fix it was High. Troponin in ng/L, which went to a person before, is now right, because the critical limits now come in ng/L too.

The first hard run found a real problem in the letter: for results that needed a look, M1 wrote "lower than the lab's usual range" or "not ready yet", and the checks let it through. The judge caught all 5 lines. Now, in the letter, a result that needs a look or is not ready may not be called high, low, in range or critical, and one that needs a look may not be called not ready. The same review found that "inside the lab's usual range" slipped past the wrong-status check, because the check took the apostrophe out first. Both are fixed, with tests. We also taught plain code to read "M 40.0-52.0 F 36.0-46.0", "Men 3.4-7.0 Women 2.4-5.7" and "Children 5.0-13.0; Adults 4.0-10.5" (with sex and age entered), to treat "<0.3" against 0.0-0.9 as inside (a result is never below zero), and to stop a note at the next row. Since those fixes were checked on these sets, neither is unseen any more.

### A fresh probe after the first eval

After the runs above, someone who did not write the code wrote 272 page snippets meant to break it, and ran them offline through plain code. The app slipped on 115: **73 came out Normal when they should have gone to a person, and 42 critical values were not Critical** (7 of those 42 also came out Normal). The causes, in short:

- Words between the test name and the value were never read, so a previous-result column could be read as the value.
- Notes were read only directly under the row, and the note reader stopped at lines like "Received" or "Provider", so footnotes and page-level notes ("Specimen condition: Lipemic", "Report Status: Interim", "Critical results were phoned to...") were missed.
- Words like "Flag: HH", "Result: High" and "Out of range" were on the known-word list.
- A range was taken from another line that named the test ("Sodium, Urine", "Glucose, CSF", a newborn or post-prandial range), and a name with more words ("PSA, Free", "Bilirubin, Direct") was read as the plain test.
- A urine heading ran on over the blood rows after it, so they had no critical limit.
- Real lab text like "Do not report this result" was dropped as text aimed at an AI, and one result vanished with it.
- The same test printed twice on a page with different values was not cross-checked.
- Another patient's name partway down a page was not seen.
- Critical values in SI units (glucose 2.1 mmol/L, hemoglobin 65 g/L) were only Needs a look, and critical flags like "LLL", "ALERT" or "!!" were not known.

We fixed these by rule, not case by case, with the safe answer as the default. A result is Normal only when its whole row is accounted for: the exact test name, the value first after it, then only the range, the unit, a flag or a known neutral column. Every other line on the page is read as a note, as described in [When it asks a person](#when-it-asks-a-person). The critical limits now also come in SI units. All 272 probes are now offline tests, and they pass: 164 that must not be Normal, 58 that must be Critical, 30 that must be Normal, and 20 pinned to a decided answer. Of those 20:

- 3 stay Normal on purpose, because the app trusts the range printed on the row (see [Known limits](#known-limits)).
- 1 hemolyzed potassium of 7.1 with an H flag stays Not ready, as decided above (round 4: now Critical).
- 5 stay Normal because we decided Normal is right: an adult range on an adult, a lab flag of "Normal" on a value inside the range, "PSA <0.1" against 0.0-4.0, "Hemoglobin, urine: Negative" against Negative, and a glucose of 88 under a "CHEMISTRY 11/20/2026" heading after a urine section.
- 11 everyday lines go to a person, which is safe but more cautious than they need: a site code like "EN" (2 probes), a previous-result column, "Fasting" on the row or under it, a method line, "Result verified.", a footnote saying where the test was done, a range with "fasting" in it, a "Critical: <2.8 or >6.0" column, and a read that named the wrong test for a row.

Then we ran all three sets live again, with every page read fresh. The scores above did not drop, and wrong Normal stayed at 0. The demo answers were recorded again from that run.

A second review of the fix found more ways through, and we closed them with tests: calcium in mEq/L was matched to the mmol/L limit (1 mmol/L is 2 mEq/L for calcium), a staff member's name in a "Name:" field dropped the whole page, a note could pass as a lab name, an address or a header field ("Received: room temperature, 6 hours after collection"), a comment shaped like a flag legend was skipped, a plain note under the last row of a table counted for that row only, and the lab's usual line "Critical values are telephoned ... per laboratory policy" made every high or low result Critical. Those fixes came after the live run above. We replayed every stored read (58 reads, 690 results) offline through the fixed code: every status came out the same, and demo mode still replays all 8 samples at 79 of 80.

### A second probe

After that fix, someone who did not write the code wrote 353 new page snippets and ran them offline on the fixed commit. The app slipped on 130: **35 came out Normal when they should have gone to a person, 9 critical values came out High or Low, and 86 critical values came out Needs a look.** 17 more were over-cautious. The causes, in short:

- Flags joined by punctuation ("H,C", "C:", "L(C)") were not read, and a lone A, H or * on the next line was dropped.
- Headings lost their brackets before they were checked, so "CBC (platelet clumps seen)" passed as a heading. Numbers like 12 and 25 counted as test words, and K was not read as potassium in a note.
- A column header could hold "out of", and a note made only of neutral words and test names ("Glucose in the urine") was silent.
- Lines shaped like an address, a fax header, a place field or a flag legend ("NA=Low, K=High") passed as page furniture with a finding inside.
- A "Name:" field partway along a line was missed, and a printed sex or age was not compared with the chart.
- A block of ranges headed for children was used for an adult.
- Critical values were missed because the list of critical words was short, flags like LL*, ↓↓, CRIT-L and 125LL were not read, and a name variant ("Potassium (K)"), a unit spelling (gm%, /cumm), a decimal comma, a footnote mark (^, [1], (f), ²), a urine heading above a blood test, or a row with no unit and no range kept the value away from its limit.
- Over-cautious: a status of "C" was read as critical (it means corrected), and so were a "(c)" mark, a previous-results section, platelets of 250 against a range per uL, and sodium in mEq/L.

This time we changed the shape instead of adding cases:

1. Page furniture is a short list of exact shapes. Any other line is a note, and a note with any word outside a small neutral list sends results to a person. Bracketed text always counts, and test abbreviations count as test names.
2. One broad list of critical words. A critical note tied to results makes them Critical. One that names no result makes every result that is out of range, flagged or has no range Critical, and the rest Needs a look.
3. One flag reader for rows and notes. A flag piece it does not know goes to a person.
4. Critical limits apply by the test's name and by a loose name match. A loose match can only raise a result. A value is read only on a unit it can be on.
5. Another patient's Name, Patient, Pt, DOB or Born field anywhere on a line, or a printed sex or age that differs from the chart, leaves the page out.
6. A block of ranges counts only when its heading has no qualifier.

All 353 probes are now offline tests (`app/tests/probes2.ts`), and they pass: 208 that must be Critical, 78 that must not be Normal, 33 that must be Normal, 31 that must not be Critical, 1 that must be neither, and 2 pinned to a decided answer. The 2 pinned are values printed as "4.2." and "+4.2": they go to a person, because a dot after a number or a mark before it can hide a lost digit or a flag. Every earlier test still passes. One old rule test changed on purpose: a row that prints potassium 6.8 when the read says 4.8 is now Critical, not Needs a look, because the row's own number crosses the limit.

**Safe over pretty.** We measured what the stricter rules cost on everyday reports:

- Every stored read from the earlier runs (58 reads, 690 results), replayed offline: every status is the same as before. No sample result goes to a person that did not before.
- The 192 everyday lines in `tests/adversarial.ts` all stay Normal.
- 25 common header, heading and footer lines, each under 6 normal results: 2 now send results to a person that did not before. "COMPLETE BLOOD COUNT (CBC)" sends all 6, because bracketed text always counts. "eGFR calculated using the CKD-EPI 2021 equation." sends the eGFR, because the line names it. 1 line that went to a person is now Normal: "Fasting: Yes". In all, 12 of the 25 lines send at least one result to a person (11 before), and 8 of them send all 6 (8 before). Those 8 are the lab director's signature line, "Results verified by", the performing-lab address, "This test was developed ... by the laboratory", "Hemolysis index within acceptable limits", a flag-explanation sentence, "LIPID PANEL, FASTING" and the CBC heading. Teach the app your lab's own exact lines to bring that down.

Then we ran all three sets live again, with every page read fresh: 79 of 80, 32 of 35 and 75 of 78, the same scores and the same misses as before, with wrong Normal at 0 and the judge at 0 lines. The 8 samples gave the same statuses as the recorded demo answers, so those were not recorded again. Demo mode still replays all 8 at 79 of 80. One fix came after that live run, from a review of this change: another patient's "Name:" field after a single space ("Acct: 99812 Name: ROE, JANE") was missed. The fix skips labels that name something else ("Facility Name:", "Client Name:", "Test Name:"). Replaying every stored read (74 reads, 886 results) through the final code gave the same statuses as before that fix.

### A third probe

After the second fix, someone who did not write the code wrote 283 new snippets and 27 full pages of 40 to 60 lines, with real letterhead, headers and footers, and ran them offline. The app slipped: **29 came out Normal when they should have gone to a person, 17 critical values came out High or Low, and 30 came out Needs a look or went missing.** And on the clean full pages, with nothing planted and the letterhead and footers a typical lab prints, **129 of 129 results went to a person**, because of a phone number in brackets, a CLIA number without "#", a legend with single spaces and "Continued on next page". The causes, in short:

- A note was tied to the row above it and then skipped every other result, so a call note under the last row missed the called value. Notes on another page of the same report never counted.
- "F" was a neutral word on a row, so "F 12.0-15.5" lost its label and a female range was used for a male. Urine, specimen, performed and test were neutral words, so "Test performed on a urine specimen." passed.
- Tests under two names ("Potassium 4.2" and "K+ (iSTAT) 6.6") were not compared. A row with an unknown name and HH ("Ammonia 210 HH") that the read missed created nothing.
- Magnesium in mEq/L was read as mmol/L, and "Plasma Hemoglobin" as the blood count's hemoglobin.
- A note was tied by accident: "K. Patel RN" read as potassium, "pt's nurse" as PT, "blood redrawn" as urine blood.
- Short names (hsTnI, Plts, tHb, Pot., Gluc, BG, Ca++, K/CMM), call words (R/B, RBV, relayed, discussed, Notfd, TC to, life-threatening, a "(c)" mark, "L ***"), meter HI and LO, and "[LL] 0.9" were not read. "POINT OF CARE TESTING" was not a heading, so the urine section above ran on over it.

The shape changed again: a note can only add concern. A note counts for every result in the whole report unless it provably names tests (an exact name or alias of 3 or more letters, outside a person's name or a place). The row it sits under is raised by it, never singled out. A critical note anywhere makes every flagged, out-of-range or no-range result in the report Critical. Page furniture gained the exact shapes above, and the usual eGFR, LDL and A1c comments count for that test only. All of the probes are now offline tests (`app/tests/probes3.ts`), with the full pages run in both versions, typical furniture and furniture the app already accepted: 345 checks with the cases below, and they pass. 2 are pinned: D-dimer goes to a person because the app does not know the test, and "65-99 (fasting)" goes to a person as decided in round 2.

**Clean full pages: 3 of 129 results now go to a person,** in both versions. It was 129 of 129 with typical letterhead and footers, and 3 with the furniture the app already accepted. All 3 are on the page with the usual comments, and each is the comment's own test: the eGFR, the LDL and the A1c.

**What it costs.** Safe over pretty, again:

- Every stored read from the earlier runs (74 reads, 886 results), replayed offline: no result is less safe than before, and 340 changed. 291 Normal and 21 High or Low results now go to a person, and 28 are now Critical. Normal results went from 629 to 338. Almost all of it is notes that name no test: "Quantity not sufficient. Please recollect." under one row of the 53-result report sends all 53, and a call note sends every normal result in its report to a person.
- The 25 common header and footer lines: the same as before, 12 send at least one result to a person and 8 send all 6.
- Live, with every page read fresh: 63 of 80, 26 of 35 and 21 of 78. Wrong Normal stayed at 0, no critical or Not ready result was missed, and the judge found 0 bad lines. On the faxed hospital report, the lab's "CRITICAL PLT called to RN" note now makes 7 other results Critical: 6 that the answer key calls High or Low, and a potassium it calls Normal. We left the answer keys as written, so these runs show the cost.

Two fixes came from those live runs, and the 8-sample and held-out runs were repeated after them. Neither fix touches the hard set: it has no call note, and every page says "Report status: Final". A status field ("Report status: Preliminary") on a pending page counted for the final page before it, so now it counts for its own page and for pages that print no status. A clotted PT with no value was made Critical by a call note about platelets, so now a Not ready result with no value stays Not ready unless the note names it. (Round 4 replaced both rules: a status other than final now counts for the whole report, and Critical wins. See [A fourth probe](#a-fourth-probe).) `eval.py` now counts a missed critical or Not ready result apart from an over-called one.

A review of this change then found four ways it made a result less safe than before, and we closed them with tests: a note under one row that named another test dropped the row it sat under, any note with "diabetic" or "MDRD" in it counted for the A1c or eGFR alone, a hemolyzed potassium with a value stayed Not ready under a call note, and unit-less platelets of 15 to 19 against a per-uL range were read as an ordinary 15 x10^4/uL. Now the eGFR, LDL and A1c comments stay with their test only when every word is one of the usual comment's words, a far-off value counts as ordinary only on the test's main unit, ordinary words like color and appearance never tie a note to the urine row, and a urine test's name after another sample's name ("blood culture", "serum protein") does not either. These fixes change no status on any stored read, the reads from these live runs included (1,200 results). The demo answers were recorded again from the live run of the 8 samples, and demo mode replays them at 63 of 80, the same as live.

### A fourth probe

After the third fix, someone who did not write the code wrote 399 single probes, 20 full pages with a planted danger and 6 clean full pages, and ran them offline. The app slipped again: **45 single probes and 88 page checks came out Normal when they should have gone to a person, 26 critical values came out High, Low, Normal or Not ready or were left out (22 single probes, 4 page checks), and 29 came out Needs a look.** On the clean pages, **95 of 131 results went to a person.** Four rounds showed the same thing: every rule that narrowed a note down to some results leaked somewhere.

So the rules got simpler, safety first:

1. **No narrowing for safety.** A note with any word outside the neutral list sends every result in the report to a person. Naming a test only picks which results become Critical. A line that starts like a row but carries extra words counts as a note too.
2. **Row remarks count for the whole report.** Words on a row that plain code does not account for send every result in the report to a person, not only that row.
3. **Critical wins.** A crossed limit, the lab's critical mark, a printed "CRITICAL: 0.8" or critical range, or any call word makes the result Critical, even over Not ready. More call words (given to, contacted, acknowledged, escalated, left message, conveyed, ‼) and names (Accu-Chek, CBG, FSBS, glucometer, Kalium, Natrium, thrombocytes, Giga/L) are read. A call note tied by exact name makes those results Critical and the rest Needs a look. One that is not tied by exact name makes every out-of-range, flagged, no-range or Not ready result Critical.
4. **Status counts for the whole report.** "Preliminary" anywhere, as a field or a note, on any page, counts for every result.
5. **Other patient: drop only when sure.** Only a patient-identity field (Patient, Patient Name, Pt Name, Name at the start of a line, DOB, an MRN that differs) drops a page. When unsure, the app keeps the page, sends every result to a person and flags it. A dropped page with a value past a critical limit raises its own flag. A missing page ("Page 1 of 3" with no page 3) sends every result to a person.
6. **Expected units.** Normal needs the unit the app expects for that test, whether or not the range prints one.
7. **The same test under a loose name** is compared too, so "Accu-Chek 38" next to "Glucose 92" sends both, with the 38 Critical.
8. **Exact furniture only**, for the clean-page misses: staff sign-offs, "Result Status: Final", "Collected on <date>", portal titles, the reference labs' column titles and a named lab-code column. A furniture line may not carry another word.

All of it is now offline tests (`app/tests/probes4.ts`, 976 checks with 9 from the review below), and they pass: no wrong Normal, no missed, dropped or softened Critical. 34 single probes and 139 page checks go to a person where Normal would have been fine. 2 are pinned as Normal: a received date and time in the header, and a total calcium next to an ionized calcium (another test, which goes to a person on its own row).

**Clean full pages: 15 of 131 results now go to a person** (95 before). All 15 are on one page, which prints the provider's own comment ("LDL a little high; let's recheck"): under rule 1 that comment sends the whole report to a person. The other 5 pages are answered in full: 32 Normal and 1 High, 20 Normal and 1 High, 23 Normal and 1 High, 6 Normal and 3 High, and 29 Normal. (On one page the test's stand-in read took a lab code into the A1c range; the test now gives the range as printed, as Text to JSON would. Quest's "(calc)" after a range is now read.)

Old tests that pinned a narrower answer were changed to the safer one, and say so in the test: a hemolyzed potassium past the limit is Critical, not Not ready; a note that names potassium sends sodium too; a printed sex or age that differs, or a "Name:" partway along a line, keeps the page with a flag instead of dropping it; a Final page takes Preliminary from another page; and platelets with no unit go to a person. One old pin moved the other way on purpose: a "Crit Range" column is now read as a printed critical range (rule 3), so a value inside both the reference range and the critical range is Normal, where it went to a person before. A value past the printed critical range is Critical.

**What it costs.** This kit prefers sending a result to a person over a wrong Normal. So on real reports with comments, most results go to a person.

- Every stored read from the earlier runs (1,200 results), replayed offline through the round 4 code: 119 Normal, 28 High and 7 Low results now go to a person, and 7 Not ready results are now Critical. 42 results that were Critical only because a call note named no test they could be tied to are now Needs a look, because the note names the called test by exact name ("CRITICAL PLT called to RN"): the platelets stay Critical, and the rest of the report still goes to a person. No stored result came out Normal when its key says otherwise, and no critical result in a key was missed.
- Live, with every page read fresh: 40 of 80, 26 of 35 and 21 of 78. Wrong Normal stayed at 0, no critical or Not ready result was missed, and the judge found 0 bad lines. On the 8 samples, a call note sends all 12 other results on Rosa's report to a person, the hemolysis note sends the other 17 on Kenneth's report (and his potassium is Critical, so his letter waits for a call), "CORRECTED RESULT" sends Aisha's, and "Report status: Preliminary" on Helen's pending page sends her whole report. On the faxed hospital report, the 7 results that were over-called Critical in round 3 now go to a person instead.
- One change came after the live runs: when a call note names its test, the reason on the other results now says so ("a critical note in the report, about PLT") instead of "cannot be sure which result it is about". It changes no status: replaying every stored read gives the same statuses. The demo answers were recorded again from the live run of the 8 samples, and demo mode replays them at 40 of 80, the same as live.
- A review of this change then found that the new lab-code column could swallow a flag, a call word or a second number at the end of a row ("ALT 900 ... HH" came out High, "Glucose 92 ... 38" Normal), that a legend line like "CV  Test Laboratory" passed as furniture, and that "Value out of range" under the rows passed as a column header. Now a flag, a call word or a result word is never a lab code, two digits are a lab code only when a legend line names them and the code ends at least 2 rows, and "In Range  Out Of Range" is a header only as the pair. These fixes came after the live runs. Replaying every stored read through the final code gives the same statuses, with wrong Normal 0 and no critical result missed.

### A fifth probe

After the fourth fix, someone who did not write the code wrote 422 probes: single lines, 16 realistic pages and 6 clean everyday pages, and ran them offline on the round 4 commit. After the first run the prober corrected two expectations (a hemoglobin of 12.5 against 12.0-15.5 for a 1-year-old is Normal, and glucose on the realistic pages is left out of the rows expected Normal, as magnesium was) and added CBC blocks and rows to the realistic pages. On that final set, run again on the round 4 commit, the app slipped again: **71 probes came out Normal when they should have gone to a person (321 results), 6 critical values came out Low, and 30 critical values came out Needs a look. In 13 more probes a result vanished.** 4 were over-cautious. On the 6 clean pages, **11 of 68 results went to a person** (1 more, an LDL, is rightly High). The prober also counted 14 borderline probes; we could not tell which 14 from the probe files, so they are not counted separately here. The causes, in short:

- A furniture template for a lab's name ("LabCorp" plus up to 3 capitalized words) ignored case, so "LabCorp Specimen Lipemic" passed as a letterhead line. A line under a row was dropped as furniture before its sample-problem or critical words were read.
- Call words like TC'd, Spoke w/, Call placed, Rpt'd, VM left, D/W and Repeated back, marks like AA, VL, VH, LP, HP, CR, << and >>, and names like FBS, RBS, GRBS, Dextrose and Plat were not read. Glucose in g/L, platelets in cells/uL or printed as "19 000", and hemoglobin in g/100mL missed the sample limits.
- A range that lost a decimal point ("Potassium 5.8 3.5-51") made a high value Normal.
- The same test twice under a qualifier ("Creatinine, POC 2.8" next to "Creatinine 0.9") was not compared, and not at all when the second page printed no date.
- A row with an unknown name that the read missed ("Ammonia 95 H"), a read row citing a page that does not exist, and a read row with no name were dropped.
- A bare "LAST, FIRST" line, a 2-digit year in a DOB, a day-first DOB and a second MRN on another page were not checked well enough.

What changed:

1. **Furniture never carries a problem word.** Every furniture template matches the whole line, and a line that matches one still counts as a note when it has a sample-problem, change or critical word in it. A line under a row is read for those words first. The lab-name template is now case-exact; 8 of the 9 exact templates still ignore case ("MyChart", "Test Results", "Patient Information"), which is safe only because the whole line must match. Every furniture line is also in the list of lines the app did not use.
2. **Another name, another MRN.** A "LAST, FIRST" name (with or without a middle name) in the header, alone or as one part of a line ("SMITH, JOHN   Specimen: TP448812K", "01  SMITH, JOHN"), is furniture only when it is the chart patient's name. Any other name keeps the page, flags it and sends the report to a person. An MRN that differs from another page's sends the report to a person, and a page whose MRN differs from a clear majority is still left out. A DOB with a 2-digit year or day and month either way matches when any reading matches. "Name: Lipid Panel" is not a person, and "born" counts only as a field.
3. **Range sanity.** 36 of the 45 tests in `config/tests.json` now have a usual adult range (the 6 urine dipstick tests read as words, the urine culture, the hepatitis C antibody and troponin do not). A printed range far from it sends the result to a person as "the printed range looks misread": a high end more than 3 times the usual high (or under 0.4 times it, when the usual low is above 0), a low end more than 3 times the usual high, a low end under 0.4 times the usual low for a test with a tight range (not when the printed low is 0), or a width more than 6 times the usual width (or under a quarter of it). A one-ended range is checked on its end ("Potassium <51", "Glucose <700"). For eGFR and HDL, which have only a lower limit, a high end of 999 means no upper end. This catches "3.5-51", "13.5-145", "1.20-15.5", "70-999" for glucose, "8.5-105", "7-560" and "3.5-15.1", and reads "0.0-3.0" for CRP, "0.0-5.2" for cholesterol, "70-200" and "3.9-11.1" for glucose, "2.0-3.5" for INR, "0-90 umol/L" for creatinine and "60-999" for eGFR as printed. A misread that stays plausible ("Potassium 3.5-8.1") is not caught.
4. **Same test twice.** Qualifiers (POC, POCT, iSTAT, GEM, repeat, manual, reflex, WB, whole blood, stat, venous, arterial, capillary, meter, fingerstick) are stripped before comparing, across every page of the current report, also a page with no date. A name the list does not know that starts with a known test's name ("TSH w/ Reflex", "ALT, Repeat Analysis", "Magnesium 2nd draw") is compared with that test, unless the rest names another analyte ("Calcium, Ionized", "Creatinine, Urine").
5. **Nothing vanishes.** A row the read missed, with an unknown name in its own column, becomes its own Needs a look result (Critical when it is flagged critical) when it also prints a unit, a range, a flag or a result word: "Ammonia 95 H", "COVID-19 PCR Detected", "CA 19-9 410 H" and "17-Hydroxyprogesterone 900 H" are kept, and "Bed 12", "Requisition 99812" and "Time 0915" are not results. A read row that cites a page the read did not cover goes on the read's first usable page, never on a left-out page, and a read row with no name is kept for a person. Two columns on one line give two results, but a second column starts only at a real test name, never at a flag, call, problem, repeat, corrected or prior word: "Magnesium 0.8 LL", "Lipase 2100 PANIC", "Potassium 4.2 ... Repeat 6.9" and "Ammonia 210 ... Called 0915 to RN" stay Critical, and "Creatinine 1.0 Hemolyzed" stays Not ready.
6. **More critical words, marks, names and units,** as listed above. Glucose in g/L is read only when g/L is printed, so "Glucose 5.2" with no unit is not read as 5.2 g/L. "Location: Critical Care Unit" (or ICU) is a place field, not a critical note, when it has nothing else on it.
7. **Less over-caution where it is safe.** A panel heading with a closed list of words in brackets ("CBC (INCLUDES DIFF/PLT)") is furniture, and hs-Troponin I is a known name. An interpretive comment without a number ("Consistent with diabetes") is now a note about the result, not the usual A1c comment.
8. **In range, and the final guard,** as described in [In range, and the final guard](#in-range-and-the-final-guard).

A review of these fixes then found more slips in them, listed above in rules 2 to 6 (a second column cutting off the row's own flag, names that start with a known test, glucose g/L with no unit, real ranges called misread, names with digits, another name as part of a line, unknown rows with only a number). All are fixed and kept as tests.

All of it is now offline tests (`app/tests/probes5.ts`, 479 checks: the 422 probes, 9 guards for the round 5 fixes and 48 guards from the review), in both directions, and they pass. 1 is pinned: a urobilinogen of 0.2 on a "0.2-1.0" range sits on the edge of the range, and a value on an edge goes to a person by design. `app/tests/lines.ts` (23 checks) covers the list of lines the app did not use and its ticks on the server. Every older suite passes unchanged, except that its approval test now gives the report an empty list of such lines.

**Clean pages in this probe: 1 of 68 results now goes to a person** (11 before), the urobilinogen. 66 are In range and the LDL is High.

**What it costs.** No live eval this round: the live budget is spent.

- Every stored live read (68 reads, 873 results, 335 of them with an answer key), replayed offline through the final code: wrong Normal 0, no critical result in a key missed. Against the round 4 code, 24 results changed, all on the 4 stored reads of the other-patient sample: 20 Normal and 4 Low results now go to a person, because the dropped page prints a second MRN (rule 2). Nothing else changed. Right statuses went from 154 to 130 of 335.
- Demo mode, replayed with no live calls ([full output](app/eval/RESULTS-charts-demo-after-probe5.md)): 34 of 80 (40 before), with the same 6 lines in plain code's words as round 4. The 6 answers lost are the same other-patient report. Its recorded M1 lines no longer matched the new statuses, so its care-team and letter lines were recorded again: 5 M1 calls, about $0.014, with the pages read from the earlier run (no Text to JSON request). The review fixes and the In range label changed nothing in demo mode: the final code replays the same 34 of 80, and every M1 line still matches its recording.

**No round came back empty.** The wrong Normals fell in rounds 2 and 3 and rose again in rounds 4 and 5. Each round's probes were written fresh, by a prober who knew what the last round had fixed, so the counts are not directly comparable from round to round.

| Round | Probes | Came out Normal but should go to a person | Critical values missed | Vanished | Clean pages: results sent to a person |
|---|---|---|---|---|---|
| 1 | 272 snippets | 73 | 42 not Critical | not counted | not tested |
| 2 | 353 snippets | 35 | 9 High or Low, 86 Needs a look | not counted | not tested |
| 3 | 283 snippets, 27 pages | 29 | 17 High or Low, 30 Needs a look or missing | in the column before | 129 of 129 |
| 4 | 399 singles, 26 pages | 45 singles, 88 page checks | 22 singles and 4 page checks shown milder or left out, 29 Needs a look | in the column before | 95 of 131 |
| 5 | 422 probes, 22 pages | 71 probes (321 results) | 6 Low, 30 Needs a look | 13 | 11 of 68 |

After the round 5 fixes, on all five rounds' probes: 0 wrong Normal, 0 critical values missed and 0 vanished, and 1 of 68 clean-page results sent to a person. Expect a sixth probe to find more. That is why a person reads the lines the app did not use.

**Runs differ, because Text to JSON does not read a page the same way every time.** Expect a result that went to a person on one run to be answered on the next. These numbers show that the app does what we built it to do on reports we wrote. They do not show how often it is right on real ones. The same team wrote the reports and the answers, so this is a smoke test, not validation.

A report of 1 to 3 pages costs about **$0.055** and takes about 10 to 15 seconds: one Text to JSON request ($0.05) and two M1 calls (about half a cent). The six-page report took 2 requests, $0.12 and about 30 seconds. The eighteen eval runs in [`app/eval/`](app/eval/) cost $6.46, judge included: $2.11 for the first six, $1.06 for the three after the probe fix, $1.06 for the three after the second probe fix, $1.10 for the three after the third and $1.13 for the three after the fourth. All live calls while building the kit, with smoke tests, runs that crashed and the first two runs after the third fix, which were redone after two more fixes ($0.75), came to about $7.85. Round 5 added only the demo re-record of one sample (about $0.014), and its review added nothing, so the total is about $7.86.

There are also 3,569 offline checks (`npm test`, no keys needed): 274 rule checks in both directions (reading, words, corrected and preliminary results, not ready, critical limits, ranges, other patients' pages, AI instructions, trends, the letter block, the line checks, FHIR), 655 lines written to fool the app that must not come out Normal, 192 everyday lines that must, the 272 probes from the first round, the 353 from the second, 345 checks from the third, 976 from the fourth, 479 from the fifth, and 23 for the lines the app did not use.

Full output: [8 samples, run 1](app/eval/RESULTS-charts-run1.md), [run 2](app/eval/RESULTS-charts-run2.md), [held out, first run](app/eval/RESULTS-held-out-first-run.md), [after fixes](app/eval/RESULTS-held-out-after-fixes.md), [hard, first run](app/eval/RESULTS-hard-first-run.md), [after fixes](app/eval/RESULTS-hard-after-fixes.md), after the probe fix: [8 samples](app/eval/RESULTS-charts-after-probe.md), [held out](app/eval/RESULTS-held-out-after-probe.md), [hard](app/eval/RESULTS-hard-after-probe.md), and after the second probe fix: [8 samples](app/eval/RESULTS-charts-after-probe2.md), [held out](app/eval/RESULTS-held-out-after-probe2.md), [hard](app/eval/RESULTS-hard-after-probe2.md), and after the third probe fix: [8 samples](app/eval/RESULTS-charts-after-probe3.md), [held out](app/eval/RESULTS-held-out-after-probe3.md), [hard](app/eval/RESULTS-hard-after-probe3.md), and after the fourth probe fix: [8 samples](app/eval/RESULTS-charts-after-probe4.md), [held out](app/eval/RESULTS-held-out-after-probe4.md), [hard](app/eval/RESULTS-hard-after-probe4.md).

## Known limits

- It reads printed reference ranges only. It does not know your lab's ranges, and it does not convert units for ranges. Only the critical limits come in more than one unit.
- **In range is not "nothing is wrong".** It trusts the range printed on the row. If a lab prints the wrong range (a male range on a female patient's row, a glucose range of 70-139, a potassium range of 3.5-8.1 that lost a digit), a value inside it is In range. The range check catches only ranges far from the usual adult range.
- **No text rule is complete.** Five rounds of probes each found new slips. The list of lines the app did not use is the final guard, and it works only if a person reads it.
- Only the tests in `config/tests.json` can be In range. Any other test goes to a person, even when its value is inside the range.
- Ranges with tiers ("Desirable", "Borderline"), numeric age bands ("Age 50-59"), pregnancy, newborn, post-prandial or fasting labels go to a person.
- The lab's name counts as page furniture only above the first result row, or when it is exactly the lab the read found. Below the rows, a line like "Lakeview Health Center" is a note.
- Any note, and any remark on a row, sends every result in the report to a person, even when it names one test. "Quantity not sufficient. Please recollect." under one row of a 53-result report sends all 53. That is the price of never guessing which result a note is about. **On real reports with comments, most results go to a person.**
- It is strict about lines it does not know. A heading with brackets other than a short list of panel words ("COMPLETE BLOOD COUNT (CBC)"; "CBC (INCLUDES DIFF/PLT)" passes), "Result verified.", a site code like "EN" on a page with no Lab column or legend, a previous-result column, a footnote saying where the test was done, or a value printed as "4.2." or "+4.2" sends every result in the report to a person. Only the usual eGFR, LDL and A1c comment, word for word, marks nothing. That costs a look, never a wrong Normal. Teach it your lab's own exact lines in `lib/results.ts`, and add a test for each.
- A printed range far from the test's usual adult range goes to a person as "looks misread". A lab with an unusual range for a common test (a child's range, a therapy range far from the usual one) sends that result to a person. 9 of the 45 tests have no usual range, so their printed ranges are not checked.
- Two MRNs anywhere in a report send the whole report to a person, even when the page with the other MRN is left out.
- The critical limits are 8 samples. A result can be dangerous without crossing one of them, and the lab's own flag is the first signal.
- A hemolyzed or clotted sample makes the result Not ready, unless it is also past a critical limit or the lab marks it critical: then it is Critical, and the lab may repeat it.
- A normal result needs the unit the app expects for its test. A lab that prints a common unit the list does not name sends those results to a person: add the unit to `units` in `config/tests.json`.
- Trends compare the same test in the same unit with an earlier report you load. Nothing is fetched from your EHR.
- OCR reads clean typed pages well and faxes less well. A garbled row goes to a person, so check scanned pages by eye.
- The letter explains what each result is compared with. It does not say what a result means for the patient's health: that is the clinician's note.
- The reading level is worked out with test names counted as one short word.
- The FHIR export has no LOINC codes: map the tests to your lab's catalog.
- English only.

## Repo layout

| Path | What it is |
|---|---|
| [`app/`](app/) | The Next.js app |
| [`app/config/`](app/config/) | `tests.json` (the tests, their words and MedlinePlus links), `critical.json` (sample limits), `clinic.json` (letterhead) |
| [`app/lib/`](app/lib/) | Reading pages, the Sully client, rows, statuses, M1's lines, checks, the letter, exports, the store |
| [`app/tests/`](app/tests/) | The offline tests: rules in both directions, and the lines written to fool the app |
| [`app/test-data/`](app/test-data/) | 8 sample reports with scans, answer keys and recorded demo runs, 4 held-out and 4 hard reports |
| [`app/scripts/`](app/scripts/) | The live eval and the script that renders the sample scans |
| [`app/eval/`](app/eval/) | The eval output |
| [`BUILD_PROMPT.md`](BUILD_PROMPT.md) | One prompt to rebuild it, plus the checklist before real patient data |

## Before real patient data

This is a working starting point, not a finished clinical product. Sign a BAA with Sully (self-serve in the [dashboard](https://dashboard.api.sully.ai)) and with every other vendor that touches patient data. Replace the critical limits with your lab's list. Have a clinician review every test line and the letter's fixed wording. Pull reports from your EHR or lab feed instead of uploading them. Use a real database. The full checklist is in [Part 2 of BUILD_PROMPT.md](BUILD_PROMPT.md#before-real-patients-use-it).

## Related

- [Care Gap Detection Kit](https://github.com/moataz-eldekin/care-gap-kit): screenings and tests that are due, from the chart
- [Patient Messages Kit](https://github.com/moataz-eldekin/patient-messages-kit): replies to patient messages, drafted from the chart
- More kits: [sully.ai/build](https://www.sully.ai/build)

## License

MIT. See [LICENSE](LICENSE). The sample reports are made up and were written for this kit. They are not medical advice. The test links go to MedlinePlus; this kit is not endorsed by NLM or MedlinePlus.
