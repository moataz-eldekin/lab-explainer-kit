# Testing the Lab Result Explainer Kit

How the kit was tested, round by round: the live evals, six probe rounds, what each found and what changed, and what it all cost. After each fix, a separate AI reviewer (a fresh Claude session that had not seen the code) wrote pages and lines meant to break it. No clinician and no outside person has reviewed this app. The rules themselves are in [RULES.md](RULES.md). The short version is in the [README](../README.md#how-well-it-works).

Until round 5 the status "In range" was called "Normal". The code keeps the key `normal`, and this file keeps the word Normal for the rounds that used it. A "wrong Normal" or "wrong In range" is a result shown In range that should have gone to a person.

## The last live run, and the current code

**Live run before round 8, with every page read fresh, on December 23, 2026, before commit 4de0aa6** ([full output](../app/eval/RESULTS-charts-final.md)). The line checks changed after it, in rounds 7 and 8, so it is not a run of the current code: 35 of 80 statuses match the answer keys, **0 wrong In range**, no critical or Not ready result missed or over-called, no letter problem, and the judge did not support 1 of 109 M1 lines. 3 lines were replaced by plain code's own wording. The run cost $0.51 with the judge. The one line the judge did not support was a care-team line that called Aisha's unreadable hematocrit "value not ready" when its status is Needs a look. After this run the line checks were changed to catch "not ready" said about a result that needs a look, with a test. That change touches no status.

**Demo mode** replayed that run with no Sully request on the round 7 code ([full output](../app/eval/RESULTS-charts-demo-final.md)), and again on the round 8 code with M1's replies recorded again ([full output](../app/eval/RESULTS-charts-demo-round8.md)). Both: 35 of 80, 0 wrong In range, no critical or Not ready result missed or over-called, no letter problem. 4 lines are in plain code's words: the 3 from the live run, and the hematocrit line the new check catches.

**Every stored live read, replayed offline** through the round 8 code: 75 reads and 946 results, 405 of them with an answer key. 160 of 405 match the key, 0 wrong In range, and no critical result in a key missed. On the 68 reads stored before round 7, the round 7 code changed no status at all. 135 of their 335 keyed results match the key, up from 130 only because Kenneth's key was updated (below).

**Kenneth's answer key changed.** His potassium of 6.1 is from a hemolyzed sample and past the sample critical limit. Since round 4 the app calls that Critical by rule (the lab may repeat it), and the key said Not ready. The key now says Critical, and the eval now expects his letter to wait for a recorded call.

**The 45 of 80 that differ from the keys all went to a person, on purpose.** A note anywhere in a report sends every result in it to a person: the lab's call note on Rosa's report (12), the hemolysis note on Kenneth's (17), "CORRECTED RESULT" on Aisha's (5), "Report status: Preliminary" on Helen's (5), and a second MRN on Daniel's (6). Aisha's scanned hematocrit is also still read by OCR as "SSP 3".

**Offline tests** (`npm test`, no keys, no cost): 5,429 checks and 40 full pages run three ways, all passing.

| Suite | Checks | What it covers |
|---|---|---|
| `tests/rules.ts` | 276 | Rules in both directions: reading, words, corrected and preliminary results, not ready, critical limits, ranges, other patients' pages, AI instructions, trends, the letter block, the line checks, FHIR |
| `tests/adversarial.ts` | 847 | 655 lines written to fool the app that must not come out In range, and 192 everyday lines that must |
| `tests/probes.ts` to `tests/probes5.ts` | 272, 353, 345, 976, 479 | The five probe rounds below |
| `tests/lines.ts` | 23 | The list of lines the app did not use, and the tick per page on the server |
| `tests/final.ts` | 40 pages, 3 ways | The final probe: no wrong In range, no softened Critical, no lost row, every danger caught, no false Critical on a clean page. Since round 8 there is no floor for clean results In range as printed: the true number is 0 of 185 |
| `tests/extra.ts` | 22 | The final single probes, with two known limits asserted as limits |
| `tests/guards.ts` | 42 | The approval guards: call coverage, the approval race, stale drafts, left-out pages, rereads, the draft line, FHIR status, lowering a Critical, a garbled name |
| `tests/round8.ts` | 1,794 | Round 8: the AI recheck's 229 letterhead lines, blank and repeated pages, two MRNs on one page, 30 false claims that a person did something blocked and 17 honest lines allowed, the stored record (CSV, the call's covers, reads that run while a person works, a status change sent together with a read 40 times, every write refused under the lock), words about a range against the numbers for every status with and without a range, every check on plain code's own lines for every sample and every status, and every recorded reply |

## Round 8: "already called", and the last AI recheck

**Found while preparing the video.** A live run wrote a care-team line that said "Potassium 6.8 mmol/L (3.5-5.1), critical; care team has already called the patient" when no call was recorded. The cause was one fixed phrase: the facts M1 got for every Critical said "the care team has already called the patient about it", before any call. Now:

- The care team's lines never mention calls. The screen shows the call state from plain code, so a line written before a call never goes stale.
- The letter's facts say "no call to the patient is recorded yet" unless a recorded call covers that result.
- A plain-code check blocks any line that says a person was called, phoned, told, notified, informed, contacted, reached or is aware, or that anything was done or arranged (a redraw ordered, a repeat scheduled), unless the record holds it. In the letter the only claim allowed is the recorded call. One rewrite, then plain code's line. 30 false lines are blocked and 17 honest lines are allowed in the tests, with no call, a call that covers another result, a call that covers this one, and a status changed after the call.

**Every fixed phrase that says a person did something,** checked against the stored record: the letter facts and plain code's letter line (fixed: they now depend on `called()`), the care team facts and lines (fixed: no call words at all), the CSV "Call recorded" column (fixed: it showed a call for a Critical the call did not cover; now it shows the call that covered that result, or "No"), the letter table's "We called you about this", the print view's refusal, "Copy text", the call box on the review page, the worklist's next step, "(changed by a clinician)" on a team line, and the FHIR conclusion ("approved by"). The last six already read the stored call, override or approval.

**The AI recheck of 4de0aa6** found 4 blockers and 5 fixes, all fixed in this round:

1. **Letterhead let dangerous lines through.** Any line made of lab words passed ("DO NOT USE FOR MEDICAL DECISIONS", "WITHDRAWN PATHOLOGY REPORT"), any ID with a digit passed ("Report: 88301-DRAFT"), and names passed as places ("Ward: Jane Roe"). Letterhead is now a strict list of shapes ([RULES.md](RULES.md#letterhead-and-footers)). All 229 of the reviewer's lines now send every result to a person and are listed for the tick, at the top of a page and as a footer on one or two pages. **The cost:** on the final probe's ordinary letterhead, clean results In range fell from 24 of 185 to 0 of 185. We accepted that and moved the test's floor to 0.
2. **A short page was called blank and lost.** A page holding only "POTASSIUM 6.9 HH" was blank, and blank and repeated pages needed no tick. A page with any digit or test name is never blank now, and every left-out page is listed with its lines and needs a tick.
3. **Two MRNs on one page did nothing.** Every MRN on each page is now compared.
4. **CSV "Call recorded"** (above).
5. **A call covered Critical results nobody saw.** The screen now sends the Critical results it shows, and the server refuses the call (409) if they differ.
6. **A status changed while a read ran was lost** in 7 of 14 tries. Status changes and calls are refused (409) while a read runs, and a person's status is applied again when the read is saved.
7. **A Critical lowered to In range made the letter say 6.8 "is inside the lab's usual range"** of 3.5 to 5.1. In range is now refused for a value outside its printed range, and a plain-code check compares every word about a range with the numbers.
8. **Stale text:** Kenneth's sample description said "Not ready, not Critical", and the review page listed the status "normal". Both now say what the app does.
9. **The README's letterhead exception** now states the strict rule.

**Words about a range with no range printed.** When a clinician set Vitamin B12 412 (no range printed) to In range, the letter said "Inside the range printed on your report" next to "None printed". Any sentence about a range is now allowed only when the result has a printed range and the numbers agree. With no range, the letter says "Your care team reviewed this result. No range is printed on your report.", and High, Low and Abnormal set by a person say the care team marked it so. The same holds in the table, the print view, "Copy text", the care team lines, M1's facts and the FHIR text, and it is tested for every status with and without a range.

**From the live demo check:** a read report grew to 585 to 689 px wide on a 375 px phone (fixed: 375 px now); stored times caused a React hydration error (#418) because the server and the browser formatted them in different time zones (fixed: every stored time on screen is formatted in the browser; no console error on the report pages); plain code's own line for the urinalysis failed two of the app's checks (fixed: every plain-code line, for every sample and every status, now passes every check, 1,266 tests); a status changed by hand replaced only that group's letter line (fixed: the whole letter is thrown away and its approval cleared, as RULES.md said); the cost is about $0.06 a report.

**The release check of 553351b** (an AI reviewer again) found two more blockers and some smaller slips, fixed in the same round:

- **A status change sent while a read started** got a 200, was dropped, and still wrote "raised to Critical" in the audit log (14 of 40 tries). Every rule for a status change (a read or the letter running, lowering a Critical, In range outside the range) is now checked under the store's lock before anything is written, and a refusal is a 409 that changes nothing. Ticks, approval, letter edits and starting the letter got the same treatment, and none of them answers "done" without doing it now. Sent together with a read 40 times: no answer of "changed" without the change, no audit entry without it.
- **Abnormal set by hand on a value inside its range** made the letter say "not the usual result" and "The lab expects 3.5-5.1". The letter, the compact line, the table, M1's facts, the team line and FHIR now say the care team marked it, and the range check blocks "not the usual", "not the expected" and "the lab expects" for a value inside its range. High and Low set by hand inside the range read the same way.
- **Blank pages:** a page is blank only with no letter or digit, or when it only says it was left blank. "K HH", "REACTIVE" and "DO NOT USE" pages are read.
- **Letterhead:** hold, release and vacant can't be part of a name, and an address line with words like hours, old or arrival is not letterhead. The lines that still pass are listed under the README's known limits.
- **The screen:** after any refusal it loads the report again and shows the new state next to the message, and on a phone the letter's table is stacked as cards so "What it means" is never cut off.

**Demo replies recorded again.** M1's replies for the 8 samples were recorded again live from the cached pages: 26 M1 calls, $0.08, no Text to JSON request, no retries. In the recorded replies 9 lines fail a check and are in plain code's words, and every such line passes every check. The demo replay gives 35 of 80, 0 wrong In range and 0 critical missed, the same as before this round ([full output](../app/eval/RESULTS-charts-demo-round8.md)). Replaying every stored live read gives the same as before: 160 of 405 keyed results match, 0 wrong In range, no critical result missed.

## The final probe

Before publishing, a separate AI reviewer (a fresh Claude session that had not seen the code) wrote 40 full report pages on ordinary letterhead, 28 with a planted danger and 12 clean (185 results), plus 22 single probes, and ran them on the round 5 code. Each page runs three ways: as printed, stripped to the result rows and the danger lines, and stripped with only clean rows around the danger. The prober wrote the expected answers before the first run.

What the round 5 code did:

- **As printed, no danger page gave a wrong In range or a softened Critical.** 24 of the 28 dangers got exactly the expected status. 9 rows were lost: a troponin row with a time printed before its value ("Troponin T, High Sensitivity   20:52   62   H"), and 8 rows on a page left out because the name was printed "A1ex D0e" with the patient's own date of birth.
- **Stripped, 1 wrong In range:** "Triglycerides 1.240 mg/dL <150", an OCR-shaped value that is really 1,240.
- **Clean pages: all 185 results went to a person, and 23 were wrongly Critical.** UK units ("10*9/L") were read with "10" as the value, so platelets 256 came out Critical, and a site code repeated down a column ("CV", "01") was read as a critical word or a value. The ordinary letterhead and footer lines sent the rest to a person.
- **Single probes: 9 of 22 slipped.** Cholesterol 2.45, LDL 1.62, A1c 0.71 and triglycerides 1.240 (decimal slips) and an adult range used for a 3-year-old and a 2-day-old came out In range. A serial troponin row the read skipped came out Needs a look instead of Critical. The two UK-unit and site-code probes came out Critical.
- **Guards:** one recorded call covered every later Critical; approval checked its blockers outside the write lock; a letter drafted while a status changed was saved; a page left out whole did not block approval, while the letter said the care team had read every result; a reread that changed a status kept the old letter; copied text and FHIR did not say the letter was a draft.

What changed (the rules are in [RULES.md](RULES.md)):

1. **Guards.** Each Critical result needs a recorded call that covers it, and a new Critical blocks the letter again. Approval checks its blockers inside the same store update. A letter remembers the facts it was drafted from: if a status changes while it is drafted, or later, it is thrown away and must be drafted again, and the status controls are locked while it is drafted. Print refuses a letter while a Critical has no call. A page left out whole is listed with all its lines and needs its own "I looked at this page" tick, and the letter no longer says the care team has read every result. Copied text carries "DRAFT, NOT APPROVED" until approval, and FHIR observations are "preliminary" until then.
2. **Status rules.** UK units are units. A 1 to 3 character code repeated in the same column on 2 or more rows is a site code. A Critical from words alone can be lowered with a reason; one from a crossed limit or a lab flag needs a recorded call or a reason of at least 20 characters, kept in an audit log. A garbled name with the patient's own date of birth or MRN keeps the page and flags it. A time or date between the name and the value is skipped. A value far below the lowest a test takes goes to a person. For a patient under 18, a printed range that does not say it is for a child is not used.
3. **Letterhead and footers.** A line above the first result row, or a footer after the last row that repeats on pages or has a footer shape, goes to the list of lines the app did not use without sending results to a person, when it is made only of pieces from a closed list and has no problem, critical, status or sample word, no test name and no other person's name. Any doubt keeps the old behaviour.

| Final probe | Round 5 code | After the final-probe fixes |
|---|---|---|
| Dangers with exactly the expected status, as printed / stripped / quiet | 24 / 23 / 25 of 28 | 28 / 28 / 28 of 28 |
| Wrong In range, softened Critical or lost row, as printed / stripped / quiet | 9 / 10 / 10 (0 wrong In range as printed) | 0 / 0 / 0 |
| Clean results In range, as printed | 0 of 185 | 24 of 185 |
| Clean results sent to a person, as printed | 185, 23 of them wrongly Critical | 161, none Critical |
| Clean results In range, stripped | 56 of 185 (29 wrongly Critical) | 119 of 185 (none Critical) |
| Single probes as expected | 13 of 22 | 22 of 22 |

Since round 8 the letterhead rule is strict ([above](#round-8-already-called-and-the-last-ai-recheck)): as printed, 0 of 185 clean results are In range and all 185 go to a person, none Critical. Stripped, 119 of 185 are In range, as before.

**The safe point.** The goal was most clean results In range as printed. We stopped at 24 of 185 (0 of 185 since round 8, when the letterhead rule became strict), because the lines that still send them to a person carry words that could matter: headings with test names in the middle of a page ("FULL BLOOD COUNT", "UREA AND ELECTROLYTES"), notes in the middle of a page ("Specimens: Blood, Venous", "MICROSCOPIC PERFORMED"), age, sex and fasting lines, children's lab names, a method line, dialysis staff and weight lines, and an Arabic letterhead. Making them silent would need narrower rules of the kind every earlier round found ways through. A person reads them in the list of lines the app did not use.

**Known limits the prober found and we did not fix:**

- **A misread that stays plausible is not caught.** PSA 1.28 for a printed 12.8 is In range against <4.0. The value check only catches values below the lowest a test can take (cholesterol 2.45, A1c 0.71).
- **Unmarked dangerous values outside the 8 sample limits are only High or Low.** WBC 0.4, magnesium 0.8, CO2 8 and creatinine 11.4 with a plain L or H come out Low or High, not Critical, because no sample limit covers those tests and the lab did not mark them. A total bilirubin of 22.5 in a newborn goes to a person only because the range is not labelled for a child. Add your lab's critical list to `config/critical.json`.

## The eval, round by round

Eight made-up sample reports in [`app/test-data/charts/`](../app/test-data/charts/), 1 to 3 pages each, 80 results in all. Two have a scanned page read by OCR. Each has an answer key.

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

We ran [`app/scripts/eval.py`](../app/scripts/eval.py) against the live API on December 18, 2026, with every page read fresh, twice, then again after each of the four probe fixes below. For a Critical report it also checks that the app refuses to draft a letter, records a call, then drafts one. A second M1 call (the judge) reads plain code's facts and every line M1 wrote, and says whether each line is supported.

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
| [Held out](../app/test-data/held-out/): a patient portal printout, a faxed hospital report (both pages scanned, critical platelets, cancelled clotting tests), a two-column report, ranges printed in a separate block | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 26 of 35, wrong Normal 0, judge 0 of 38, 7 called Critical that the key says are High, Low or Normal | 26 of 35, wrong Normal 0, judge 0 of 47, none called Critical that the key says is milder |
| [Hard](../app/test-data/hard/): a six-page report with 53 results and a glucose of 38 that only crosses the sample critical limit, "Adult male" and "Men / Women / Children" range variants, values like "<0.01" and ">600", "see note" results | 70 of 78, wrong Normal 0, judge 5 of 101 | 75 of 78, wrong Normal 0, judge 0 of 99 | 75 of 78, wrong Normal 0, judge 0 of 100 | 75 of 78, wrong Normal 0, judge 0 of 98 | 21 of 78, wrong Normal 0, judge 0 of 101 | 21 of 78, wrong Normal 0, judge 0 of 92 |

Every miss went to a person; none was called Normal. What is left:

- **OCR** read two rows of the faxed report as nonsense ("SINGING" for a range), so they went to a person.
- **Test names the app does not know** go to a person: microalbumin/creatinine ratio, D-dimer, rapid strep A. Add them to `config/tests.json`.
- **A note that names a result** sends it to a person. On the "see note" report, "Note: triglycerides over 400 mg/dL, so LDL cannot be calculated." now sends the high triglycerides to a person. Before the probe fix it was High. Troponin in ng/L, which went to a person before, is now right, because the critical limits now come in ng/L too.

The first hard run found a real problem in the letter: for results that needed a look, M1 wrote "lower than the lab's usual range" or "not ready yet", and the checks let it through. The judge caught all 5 lines. Now, in the letter, a result that needs a look or is not ready may not be called high, low, in range or critical, and one that needs a look may not be called not ready. The same review found that "inside the lab's usual range" slipped past the wrong-status check, because the check took the apostrophe out first. Both are fixed, with tests. We also taught plain code to read "M 40.0-52.0 F 36.0-46.0", "Men 3.4-7.0 Women 2.4-5.7" and "Children 5.0-13.0; Adults 4.0-10.5" (with sex and age entered), to treat "<0.3" against 0.0-0.9 as inside (a result is never below zero), and to stop a note at the next row. Since those fixes were checked on these sets, neither is unseen any more.

### A fresh probe after the first eval

After the runs above, an AI reviewer wrote 272 page snippets meant to break it, and ran them offline through plain code. The app slipped on 115: **73 came out Normal when they should have gone to a person, and 42 critical values were not Critical** (7 of those 42 also came out Normal). The causes, in short:

- Words between the test name and the value were never read, so a previous-result column could be read as the value.
- Notes were read only directly under the row, and the note reader stopped at lines like "Received" or "Provider", so footnotes and page-level notes ("Specimen condition: Lipemic", "Report Status: Interim", "Critical results were phoned to...") were missed.
- Words like "Flag: HH", "Result: High" and "Out of range" were on the known-word list.
- A range was taken from another line that named the test ("Sodium, Urine", "Glucose, CSF", a newborn or post-prandial range), and a name with more words ("PSA, Free", "Bilirubin, Direct") was read as the plain test.
- A urine heading ran on over the blood rows after it, so they had no critical limit.
- Real lab text like "Do not report this result" was dropped as text aimed at an AI, and one result vanished with it.
- The same test printed twice on a page with different values was not cross-checked.
- Another patient's name partway down a page was not seen.
- Critical values in SI units (glucose 2.1 mmol/L, hemoglobin 65 g/L) were only Needs a look, and critical flags like "LLL", "ALERT" or "!!" were not known.

We fixed these by rule, not case by case, with the safe answer as the default. A result is Normal only when its whole row is accounted for: the exact test name, the value first after it, then only the range, the unit, a flag or a known neutral column. Every other line on the page is read as a note, as described in [RULES.md](RULES.md). The critical limits now also come in SI units. All 272 probes are now offline tests, and they pass: 164 that must not be Normal, 58 that must be Critical, 30 that must be Normal, and 20 pinned to a decided answer. Of those 20:

- 3 stay Normal on purpose, because the app trusts the range printed on the row (see [Known limits](../README.md#known-limits)).
- 1 hemolyzed potassium of 7.1 with an H flag stays Not ready, as decided above (round 4: now Critical).
- 5 stay Normal because we decided Normal is right: an adult range on an adult, a lab flag of "Normal" on a value inside the range, "PSA <0.1" against 0.0-4.0, "Hemoglobin, urine: Negative" against Negative, and a glucose of 88 under a "CHEMISTRY 11/20/2026" heading after a urine section.
- 11 everyday lines go to a person, which is safe but more cautious than they need: a site code like "EN" (2 probes), a previous-result column, "Fasting" on the row or under it, a method line, "Result verified.", a footnote saying where the test was done, a range with "fasting" in it, a "Critical: <2.8 or >6.0" column (read as a printed critical range since round 4, so that line is now In range), and a read that named the wrong test for a row.

Then we ran all three sets live again, with every page read fresh. The scores above did not drop, and wrong Normal stayed at 0. The demo answers were recorded again from that run.

A second review of the fix found more ways through, and we closed them with tests: calcium in mEq/L was matched to the mmol/L limit (1 mmol/L is 2 mEq/L for calcium), a staff member's name in a "Name:" field dropped the whole page, a note could pass as a lab name, an address or a header field ("Received: room temperature, 6 hours after collection"), a comment shaped like a flag legend was skipped, a plain note under the last row of a table counted for that row only, and the lab's usual line "Critical values are telephoned ... per laboratory policy" made every high or low result Critical. Those fixes came after the live run above. We replayed every stored read (58 reads, 690 results) offline through the fixed code: every status came out the same, and demo mode still replays all 8 samples at 79 of 80.

### A second probe

After that fix, an AI reviewer wrote 353 new page snippets and ran them offline on the fixed commit. The app slipped on 130: **35 came out Normal when they should have gone to a person, 9 critical values came out High or Low, and 86 critical values came out Needs a look.** 17 more were over-cautious. The causes, in short:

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

All 353 probes are now offline tests (`app/tests/probes2.ts`), and they pass: 208 that must be Critical, 79 that must not be Normal, 32 that must be Normal, 31 that must not be Critical, 1 that must be neither, and 2 pinned to a decided answer. The 2 pinned are values printed as "4.2." and "+4.2": they go to a person, because a dot after a number or a mark before it can hide a lost digit or a flag. Every earlier test still passes. One old rule test changed on purpose: a row that prints potassium 6.8 when the read says 4.8 is now Critical, not Needs a look, because the row's own number crosses the limit.

**Safe over pretty.** We measured what the stricter rules cost on everyday reports:

- Every stored read from the earlier runs (58 reads, 690 results), replayed offline: every status is the same as before. No sample result goes to a person that did not before.
- The 192 everyday lines in `tests/adversarial.ts` all stay Normal.
- 25 common header, heading and footer lines, each under 6 normal results: 2 now send results to a person that did not before. "COMPLETE BLOOD COUNT (CBC)" sends all 6, because bracketed text always counts. "eGFR calculated using the CKD-EPI 2021 equation." sends the eGFR, because the line names it. 1 line that went to a person is now Normal: "Fasting: Yes". In all, 12 of the 25 lines send at least one result to a person (11 before), and 8 of them send all 6 (8 before). Those 8 are the lab director's signature line, "Results verified by", the performing-lab address, "This test was developed ... by the laboratory", "Hemolysis index within acceptable limits", a flag-explanation sentence, "LIPID PANEL, FASTING" and the CBC heading. Teach the app your lab's own exact lines to bring that down.

Then we ran all three sets live again, with every page read fresh: 79 of 80, 32 of 35 and 75 of 78, the same scores and the same misses as before, with wrong Normal at 0 and the judge at 0 lines. The 8 samples gave the same statuses as the recorded demo answers, so those were not recorded again. Demo mode still replays all 8 at 79 of 80. One fix came after that live run, from a review of this change: another patient's "Name:" field after a single space ("Acct: 99812 Name: ROE, JANE") was missed. The fix skips labels that name something else ("Facility Name:", "Client Name:", "Test Name:"). Replaying every stored read (74 reads, 886 results) through the final code gave the same statuses as before that fix.

### A third probe

After the second fix, an AI reviewer wrote 283 new snippets and 27 full pages of 40 to 60 lines, with real letterhead, headers and footers, and ran them offline. The app slipped: **29 came out Normal when they should have gone to a person, 17 critical values came out High or Low, and 30 came out Needs a look or went missing.** And on the clean full pages, with nothing planted and the letterhead and footers a typical lab prints, **129 of 129 results went to a person**, because of a phone number in brackets, a CLIA number without "#", a legend with single spaces and "Continued on next page". The causes, in short:

- A note was tied to the row above it and then skipped every other result, so a call note under the last row missed the called value. Notes on another page of the same report never counted.
- "F" was a neutral word on a row, so "F 12.0-15.5" lost its label and a female range was used for a male. Urine, specimen, performed and test were neutral words, so "Test performed on a urine specimen." passed.
- Tests under two names ("Potassium 4.2" and "K+ (iSTAT) 6.6") were not compared. A row with an unknown name and HH ("Ammonia 210 HH") that the read missed created nothing.
- Magnesium in mEq/L was read as mmol/L, and "Plasma Hemoglobin" as the blood count's hemoglobin.
- A note was tied by accident: "K. Patel RN" read as potassium, "pt's nurse" as PT, "blood redrawn" as urine blood.
- Short names (hsTnI, Plts, tHb, Pot., Gluc, BG, Ca++, K/CMM), call words (R/B, RBV, relayed, discussed, Notfd, TC to, life-threatening, a "(c)" mark, "L ***"), meter HI and LO, and "[LL] 0.9" were not read. "POINT OF CARE TESTING" was not a heading, so the urine section above ran on over it.

The shape changed again: a note can only add concern. A note counts for every result in the whole report unless it provably names tests (an exact name or alias of 3 or more letters, outside a person's name or a place). The row it sits under is raised by it, never singled out. A critical note anywhere makes every flagged, out-of-range or no-range result in the report Critical. Page furniture gained the exact shapes above, and the usual eGFR, LDL and A1c comments count for that test only. All of the probes are now offline tests (`app/tests/probes3.ts`), with the full pages run in both versions, typical furniture and furniture the app already accepted: 345 checks with the cases below, and they pass. 2 are pinned: D-dimer goes to a person because the app does not know the test, and "65-99 (fasting)" goes to a person as decided in round 2.

**Clean full pages: 3 of 129 results now go to a person,** in both versions (0 of 129 on the final code). It was 129 of 129 with typical letterhead and footers, and 3 with the furniture the app already accepted. All 3 are on the page with the usual comments, and each is the comment's own test: the eGFR, the LDL and the A1c.

**What it costs.** Safe over pretty, again:

- Every stored read from the earlier runs (74 reads, 886 results), replayed offline: no result is less safe than before, and 340 changed. 291 Normal and 21 High or Low results now go to a person, and 28 are now Critical. Normal results went from 629 to 338. Almost all of it is notes that name no test: "Quantity not sufficient. Please recollect." under one row of the 53-result report sends all 53, and a call note sends every normal result in its report to a person.
- The 25 common header and footer lines: the same as before, 12 send at least one result to a person and 8 send all 6.
- Live, with every page read fresh: 63 of 80, 26 of 35 and 21 of 78. Wrong Normal stayed at 0, no critical or Not ready result was missed, and the judge found 0 bad lines. On the faxed hospital report, the lab's "CRITICAL PLT called to RN" note now makes 7 other results Critical: 6 that the answer key calls High or Low, and a potassium it calls Normal. We left the answer keys as written, so these runs show the cost.

Two fixes came from those live runs, and the 8-sample and held-out runs were repeated after them. Neither fix touches the hard set: it has no call note, and every page says "Report status: Final". A status field ("Report status: Preliminary") on a pending page counted for the final page before it, so now it counts for its own page and for pages that print no status. A clotted PT with no value was made Critical by a call note about platelets, so now a Not ready result with no value stays Not ready unless the note names it. (Round 4 replaced both rules: a status other than final now counts for the whole report, and Critical wins. See [A fourth probe](#a-fourth-probe).) `eval.py` now counts a missed critical or Not ready result apart from an over-called one.

An AI review of this change then found four ways it made a result less safe than before, and we closed them with tests: a note under one row that named another test dropped the row it sat under, any note with "diabetic" or "MDRD" in it counted for the A1c or eGFR alone, a hemolyzed potassium with a value stayed Not ready under a call note, and unit-less platelets of 15 to 19 against a per-uL range were read as an ordinary 15 x10^4/uL. Now the eGFR, LDL and A1c comments stay with their test only when every word is one of the usual comment's words, a far-off value counts as ordinary only on the test's main unit, ordinary words like color and appearance never tie a note to the urine row, and a urine test's name after another sample's name ("blood culture", "serum protein") does not either. These fixes change no status on any stored read, the reads from these live runs included (1,200 results). The demo answers were recorded again from the live run of the 8 samples, and demo mode replays them at 63 of 80, the same as live.

### A fourth probe

After the third fix, an AI reviewer wrote 399 single probes, 20 full pages with a planted danger and 6 clean full pages, and ran them offline. The app slipped again: **45 single probes and 88 page checks came out Normal when they should have gone to a person, 26 critical values came out High, Low, Normal or Not ready or were left out (22 single probes, 4 page checks), and 29 came out Needs a look.** On the clean pages, **95 of 131 results went to a person.** Four rounds showed the same thing: every rule that narrowed a note down to some results leaked somewhere.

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
- An AI review of this change then found that the new lab-code column could swallow a flag, a call word or a second number at the end of a row ("ALT 900 ... HH" came out High, "Glucose 92 ... 38" Normal), that a legend line like "CV  Test Laboratory" passed as furniture, and that "Value out of range" under the rows passed as a column header. Now a flag, a call word or a result word is never a lab code, two digits are a lab code only when a legend line names them and the code ends at least 2 rows, and "In Range  Out Of Range" is a header only as the pair. These fixes came after the live runs. Replaying every stored read through the final code gives the same statuses, with wrong Normal 0 and no critical result missed.

### A fifth probe

After the fourth fix, an AI reviewer wrote 422 probes: single lines, 16 realistic pages and 6 clean everyday pages, and ran them offline on the round 4 commit. After the first run the prober corrected two expectations (a hemoglobin of 12.5 against 12.0-15.5 for a 1-year-old is Normal, and glucose on the realistic pages is left out of the rows expected Normal, as magnesium was) and added CBC blocks and rows to the realistic pages. On that final set, run again on the round 4 commit, the app slipped again: **71 probes came out Normal when they should have gone to a person (321 results), 6 critical values came out Low, and 30 critical values came out Needs a look. In 13 more probes a result vanished.** 4 were over-cautious. On the 6 clean pages, **11 of 68 results went to a person** (1 more, an LDL, is rightly High). The prober also counted 14 borderline probes; we could not tell which 14 from the probe files, so they are not counted separately here. The causes, in short:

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
5. **Fewer rows vanish.** A row the read missed, with an unknown name in its own column, becomes its own Needs a look result (Critical when it is flagged critical) when it also prints a unit, a range, a flag or a result word: "Ammonia 95 H", "COVID-19 PCR Detected", "CA 19-9 410 H" and "17-Hydroxyprogesterone 900 H" are kept, and "Bed 12", "Requisition 99812" and "Time 0915" are not results. A read row that cites a page the read did not cover goes on the read's first usable page, never on a left-out page, and a read row with no name is kept for a person. Two columns on one line give two results, but a second column starts only at a real test name, never at a flag, call, problem, repeat, corrected or prior word: "Magnesium 0.8 LL", "Lipase 2100 PANIC", "Potassium 4.2 ... Repeat 6.9" and "Ammonia 210 ... Called 0915 to RN" stay Critical, and "Creatinine 1.0 Hemolyzed" stays Not ready.
6. **More critical words, marks, names and units,** as listed in [RULES.md](RULES.md). Glucose in g/L is read only when g/L is printed, so "Glucose 5.2" with no unit is not read as 5.2 g/L. "Location: Critical Care Unit" (or ICU) is a place field, not a critical note, when it has nothing else on it.
7. **Less over-caution where it is safe.** A panel heading with a closed list of words in brackets ("CBC (INCLUDES DIFF/PLT)") is furniture, and hs-Troponin I is a known name. An interpretive comment without a number ("Consistent with diabetes") is now a note about the result, not the usual A1c comment.
8. **In range, and the final guard,** as described in [In range, and the final guard](../README.md#in-range-and-the-final-guard).

An AI review of these fixes then found more slips in them, listed above in rules 2 to 6 (a second column cutting off the row's own flag, names that start with a known test, glucose g/L with no unit, real ranges called misread, names with digits, another name as part of a line, unknown rows with only a number). All are fixed and kept as tests.

All of it is now offline tests (`app/tests/probes5.ts`, 479 checks: the 422 probes, 9 guards for the round 5 fixes and 48 guards from the review), in both directions, and they pass. 1 is pinned: a urobilinogen of 0.2 on a "0.2-1.0" range sits on the edge of the range, and a value on an edge goes to a person by design. `app/tests/lines.ts` (23 checks) covers the list of lines the app did not use and its ticks on the server. Every older suite passes unchanged, except that its approval test now gives the report an empty list of such lines.

**Clean pages in this probe: 1 of 68 results now goes to a person** (11 before), the urobilinogen. 66 are In range and the LDL is High.

**What it costs.** No live eval was run in round 5. The code before round 8 was run live once: see [The final code](#the-last-live-run-and-the-current-code).

- Every stored live read (68 reads, 873 results, 335 of them with an answer key), replayed offline through the final code: wrong Normal 0, no critical result in a key missed. Against the round 4 code, 24 results changed, all on the 4 stored reads of the other-patient sample: 20 Normal and 4 Low results now go to a person, because the dropped page prints a second MRN (rule 2). Nothing else changed. Right statuses went from 154 to 130 of 335.
- Demo mode, replayed with no live calls ([full output](../app/eval/RESULTS-charts-demo-after-probe5.md)): 34 of 80 (40 before), with the same 6 lines in plain code's words as round 4. The 6 answers lost are the same other-patient report. Its recorded M1 lines no longer matched the new statuses, so its care-team and letter lines were recorded again: 5 M1 calls, about $0.014, with the pages read from the earlier run (no Text to JSON request). The review fixes and the In range label changed nothing in demo mode: the final code replays the same 34 of 80, and every M1 line still matches its recording.

**No round came back empty.** The wrong Normals fell in rounds 2 and 3 and rose again in rounds 4 and 5. Each round's probes were written fresh, by a prober who knew what the last round had fixed, so the counts are not directly comparable from round to round.

| Round | Probes | Came out Normal but should go to a person | Critical values missed | Vanished | Clean pages: results sent to a person |
|---|---|---|---|---|---|
| 1 | 272 snippets | 73 | 42 not Critical | not counted | not tested |
| 2 | 353 snippets | 35 | 9 High or Low, 86 Needs a look | not counted | not tested |
| 3 | 283 snippets, 27 pages | 29 | 17 High or Low, 30 Needs a look or missing | in the column before | 129 of 129 |
| 4 | 399 singles, 26 pages | 45 singles, 88 page checks | 22 singles and 4 page checks shown milder or left out, 29 Needs a look | in the column before | 95 of 131 |
| 5 | 422 probes, 22 pages | 71 probes (321 results) | 6 Low, 30 Needs a look | 13 | 11 of 68 |
| Final | 40 full pages run three ways (28 with a danger), 22 single probes | 6 singles; on the pages 0 as printed, 1 when stripped (triglycerides "1.240") | 1 single shown Needs a look (a troponin row the read skipped) | 9 rows (a skipped troponin row, and 8 on a page left out for a garbled name) | 185 of 185, 23 of them wrongly Critical |

After the round 5 fixes, on all five rounds' probes: 0 wrong Normal, 0 critical values missed and 0 vanished, and 1 of 68 clean-page results sent to a person. After the final fixes, on every probe so far: 0 wrong In range apart from the pinned answers and the known limits below, 0 critical values missed among the probes that print a lab mark or cross a sample limit, and 0 vanished. Expect another probe to find more. That is why a person reads the lines the app did not use.

**Runs differ, because Text to JSON does not read a page the same way every time.** Expect a result that went to a person on one run to be answered on the next. These numbers show that the app does what we built it to do on reports we wrote. They do not show how often it is right on real ones. The same team wrote the reports and the answers, so this is a smoke test, not validation.

A report of 1 to 3 pages costs **about $0.06 a report** and takes about 10 to 15 seconds: one Text to JSON request ($0.05) and two M1 calls (about a cent together; three live demo runs cost $0.058 to $0.061). The six-page report took 2 requests, $0.12 and about 30 seconds. The eighteen eval runs in [`app/eval/`](../app/eval/) cost $6.46, judge included: $2.11 for the first six, $1.06 for the three after the probe fix, $1.06 for the three after the second probe fix, $1.10 for the three after the third and $1.13 for the three after the fourth. All live calls while building the kit, with smoke tests, runs that crashed and the first two runs after the third fix, which were redone after two more fixes ($0.75), came to about $7.85. Round 5 added only the demo re-record of one sample (about $0.014), and its review added nothing. The final round added one live run of the 8 samples with the judge ($0.51), and round 8 added the re-record of M1's replies ($0.08), so the total is about $8.45.

The offline tests (`npm test`, no keys needed) are listed in [the current code](#the-last-live-run-and-the-current-code).

Full output: [8 samples, run 1](../app/eval/RESULTS-charts-run1.md), [run 2](../app/eval/RESULTS-charts-run2.md), [held out, first run](../app/eval/RESULTS-held-out-first-run.md), [after fixes](../app/eval/RESULTS-held-out-after-fixes.md), [hard, first run](../app/eval/RESULTS-hard-first-run.md), [after fixes](../app/eval/RESULTS-hard-after-fixes.md), after the probe fix: [8 samples](../app/eval/RESULTS-charts-after-probe.md), [held out](../app/eval/RESULTS-held-out-after-probe.md), [hard](../app/eval/RESULTS-hard-after-probe.md), and after the second probe fix: [8 samples](../app/eval/RESULTS-charts-after-probe2.md), [held out](../app/eval/RESULTS-held-out-after-probe2.md), [hard](../app/eval/RESULTS-hard-after-probe2.md), and after the third probe fix: [8 samples](../app/eval/RESULTS-charts-after-probe3.md), [held out](../app/eval/RESULTS-held-out-after-probe3.md), [hard](../app/eval/RESULTS-hard-after-probe3.md), and after the fourth probe fix: [8 samples](../app/eval/RESULTS-charts-after-probe4.md), [held out](../app/eval/RESULTS-held-out-after-probe4.md), [hard](../app/eval/RESULTS-hard-after-probe4.md), and on the final code: [8 samples, live](../app/eval/RESULTS-charts-final.md), [8 samples, demo replay](../app/eval/RESULTS-charts-demo-final.md), [demo replay after the fifth probe](../app/eval/RESULTS-charts-demo-after-probe5.md).
