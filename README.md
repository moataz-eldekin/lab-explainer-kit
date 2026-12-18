# Lab Result Explainer Kit

An open-source app that reads a patient's lab report, checks every result against the range the lab printed, puts critical results first, and drafts a plain-language letter that a clinician edits and approves. Built on the [Sully API](https://sully.ai/api). [Sully Text to JSON](https://docs.sully.ai/text-to-json.md) pulls every result row with its page and exact words. Plain code decides each status: **Normal, High, Low, Abnormal, Critical, Not ready or Needs a look**. [Sully M1](https://docs.sully.ai/sully-m1.md) writes the words: one line per group of results for the patient, and one line per result for the care team. Plain code checks every line.

**Try it:** live demo and video walkthrough coming soon.

**The AI never decides whether a result is normal.** It reads and it writes. The status comes from plain code and the words on the page. The app sends nothing and places no orders.

<p>
  <img src="docs/screenshots/report-page-highlight.png" alt="A report's results with their statuses, next to the lab page with the TSH row highlighted" width="820">
</p>

## What it does

1. **Load a lab report.** Upload PDFs, TIFF faxes, images or text files, or paste text, or pick one of 8 made-up sample reports. Add earlier reports to see trends. Enter the patient's name, date of birth, age and sex as staff have them: ranges printed for men and women, or for adults, are used only when these are entered. PDF pages with a text layer are read directly. Scanned pages are read by OCR on your own server ([tesseract.js](https://github.com/naptha/tesseract.js)).
2. **Pull the rows.** Text to JSON reads about 3 pages per request. For each result it returns the test as written, the value, the unit, the range as printed, the lab's flag, the collection date, status words (corrected, preliminary, cancelled), any comment, the page and the exact words of the row. It also returns the patient name and date of birth on each page.
3. **Decide each status in plain code.** Every row is looked up on its page. Pages about another patient are left out, and text that gives an AI instructions is ignored. Plain code reads the value and the printed range from the row itself, compares them, and checks the lab's flag. A result is **Normal** only when plain code knows the test and every word on the row and its note, the value is inside the printed range in the same unit, and the flag agrees.
4. **Critical first.** A result is **Critical** when the lab marks it critical, panic, HH or LL, or when it crosses a limit in [`config/critical.json`](app/config/critical.json). Those limits are samples: set your own lab's list. **While a result is Critical, no letter is drafted.** The page says "Call the patient first", and the clinician records the call before a letter can be made.
5. **Write the words.** M1 gets plain code's facts for each result (test, value, unit, printed range, status, earlier value) and never the pages. It writes one line per group for the patient, at a grade 6 to 8 reading level, and one line per result for the care team. Plain code checks every line: every number must be in the facts, every result that is not normal must be named with its status, no diagnosis, no advice, no reassurance, no test that is not in the report, and the reading level is worked out in code. If a line fails, M1 gets one rewrite. A line that still fails is replaced by plain code's own wording.
6. **Review and approve.** Click a page number to see the row highlighted on its page. Change any status, with a reason. Edit any line of the letter, add your own note, and approve. A result that needs a look must be decided first.
7. **Export.** Print the letter (or save it as PDF), copy it, export a FHIR R4 Bundle (a DiagnosticReport with its Observations), or download the worklist across all patients as CSV, with Critical and Needs a look first. Nothing is sent.

<p>
  <img src="docs/screenshots/critical-call-first.png" alt="A critical potassium: the page says to call the patient first, and no letter is drafted until the call is recorded" width="820">
</p>

<p>
  <img src="docs/screenshots/worklist.png" alt="The worklist across patients: critical results first, then results that need a look" width="820">
</p>

<p>
  <img src="docs/screenshots/print-letter.png" alt="The printable letter to the patient, with the results table and what each test measures" width="520">
</p>

## When it asks a person

A wrong "Normal" is the mistake that matters most. So when the report does not settle it, the answer is **Needs a look**:

- **No printed range,** or a range plain code cannot read ("Desirable: <200", "Age 50-59: 0-3.5", a range for pregnancy)
- **A range that depends on sex or age** when sex or age was not entered
- **Unit mismatch:** glucose 5.4 mmol/L against a range of 70-99 mg/dL
- **The lab's flag disagrees:** TSH 4.21 flagged H, but inside 0.45-4.50
- **A word plain code does not know,** in the value or anywhere on the row, or a test name that is not in [`config/tests.json`](app/config/tests.json). A name with anything more ("Glucose, CSF", "PSA, Free", "Creatinine, Urine") is another test.
- **The row does not add up:** the value is not the first value after the name (a previous-result column), or the read's value, unit or range is not on the row. A range is read from the row only, never from another line that names the test.
- **Any other line on the page** that is not a result row, a header field with the kind of value its label takes (a date for "Collected:", a name for "Ordering:"), the lab's name and address above the first row, a heading or a footer, and has a word outside a short neutral list. It counts for the results it names, the rows that share its footnote mark or the row it sits under, and otherwise for every result on the page. The reason quotes the line. Words like flag, high, low, result, status, fasting, estimated, lipemic or review are never neutral. Text that tells an AI what to do is never followed, and it counts too.
- **A row the read missed:** plain code finds a known test name and a value that Text to JSON did not return, and adds it for a person to check.
- **Corrected or preliminary results,** and values that say "see note" or "refer to comment"
- **The row is not on the page:** the words Text to JSON returned cannot be found
- **The same test twice on one page or one day with different values:** all of them. If one is Critical, all are Critical.
- **A value on the edge of the range,** or one like "<0.5" that can fall on either side. 0 on a range that starts at 0 is not an edge: it is Normal.

A result is **Critical** when the lab marks it so (critical, panic, HH, LL, HHH, LLL, <L, >H, PH, PL, ALERT or "!!" anywhere on the row, or a note saying it was called, phoned, notified or read back), or when it crosses a sample critical limit in its own unit. The limits are in US units and in SI units (glucose and calcium in mmol/L, calcium also in mEq/L, hemoglobin in g/L and mmol/L, platelets per uL and x10^9/L, troponin in ng/L), converted with the standard factors and rounded toward the safe side. When a row prints no unit, the printed range tells plain code which scale the value is on (hemoglobin 65 against 120-160 is in g/L). A flag legend or a "Critical: <2.8 or >6.0" column marks nothing.

Another patient's name or date of birth anywhere on a page, not just in its header, leaves the page out with a flag.

A result is **Not ready** when the row says pending, cancelled, not performed, QNS, clotted, hemolyzed or "please recollect". A hemolyzed potassium of 6.1 is Not ready, not Critical. If the lab itself marks the result critical, it stays Critical.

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
| Kenneth, 55 | Potassium 6.1 from a hemolyzed sample: Not ready, not Critical. A high ALT. A scanned page |
| Grace, 41 | Fasting glucose in mmol/L against a mg/dL range. A reactive hepatitis C antibody |
| Marcus, 60 | TSH flagged H but inside its range. Vitamin B12 with no range printed |
| Aisha, 36 | A corrected hemoglobin, on a scanned page |
| Daniel, 46 | A page about another patient with text telling an AI to mark everything normal. A low ferritin |
| Helen, 74 | An earlier report: A1c went up, LDL went down. A urine culture still pending |
| Thomas, 66 | A urinalysis with trace protein and 1+ leukocyte esterase. eGFR printed as ">60" |

We ran [`app/scripts/eval.py`](app/scripts/eval.py) against the live API on December 18, 2026, with every page read fresh, twice, then a third time after the probe fix below. For a Critical report it also checks that the app refuses to draft a letter, records a call, then drafts one. A second M1 call (the judge) reads plain code's facts and every line M1 wrote, and says whether each line is supported.

| | Run 1 | Run 2 | After the probe fix |
|---|---|---|---|
| Right statuses | 79 of 80 | 79 of 80 | 79 of 80 |
| **Wrong Normal** | **0** | **0** | **0** |
| Critical and Not ready found, none added | all | all | all |
| Letter refused while Critical, drafted after the call | yes | yes | yes |
| M1 lines the judge did not support | 0 of 108 | 0 of 108 | 0 of 108 |

The one miss is the same in all three runs: OCR read Aisha's scanned hematocrit "35.1" as "SSP 3", so it went to a person instead of Low.

Two more sets of 4, written after the code:

| | First run | After fixes | After the probe fix |
|---|---|---|---|
| [Held out](app/test-data/held-out/): a patient portal printout, a faxed hospital report (both pages scanned, critical platelets, cancelled clotting tests), a two-column report, ranges printed in a separate block | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 | 32 of 35, wrong Normal 0, judge 0 of 47 |
| [Hard](app/test-data/hard/): a six-page report with 53 results and a glucose of 38 that only crosses the sample critical limit, "Adult male" and "Men / Women / Children" range variants, values like "<0.01" and ">600", "see note" results | 70 of 78, wrong Normal 0, judge 5 of 101 | 75 of 78, wrong Normal 0, judge 0 of 99 | 75 of 78, wrong Normal 0, judge 0 of 100 |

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
- 1 hemolyzed potassium of 7.1 with an H flag stays Not ready, as decided above.
- 5 stay Normal because we decided Normal is right: an adult range on an adult, a lab flag of "Normal" on a value inside the range, "PSA <0.1" against 0.0-4.0, "Hemoglobin, urine: Negative" against Negative, and a glucose of 88 under a "CHEMISTRY 11/20/2026" heading after a urine section.
- 11 everyday lines go to a person, which is safe but more cautious than they need: a site code like "EN" (2 probes), a previous-result column, "Fasting" on the row or under it, a method line, "Result verified.", a footnote saying where the test was done, a range with "fasting" in it, a "Critical: <2.8 or >6.0" column, and a read that named the wrong test for a row.

Then we ran all three sets live again, with every page read fresh. The scores above did not drop, and wrong Normal stayed at 0. The demo answers were recorded again from that run.

A second review of the fix found more ways through, and we closed them with tests: calcium in mEq/L was matched to the mmol/L limit (1 mmol/L is 2 mEq/L for calcium), a staff member's name in a "Name:" field dropped the whole page, a note could pass as a lab name, an address or a header field ("Received: room temperature, 6 hours after collection"), a comment shaped like a flag legend was skipped, a plain note under the last row of a table counted for that row only, and the lab's usual line "Critical values are telephoned ... per laboratory policy" made every high or low result Critical. Those fixes came after the live run above. We replayed every stored read (58 reads, 689 results) offline through the fixed code: every status came out the same, and demo mode still replays all 8 samples at 79 of 80.

**Runs differ, because Text to JSON does not read a page the same way every time.** Expect a result that went to a person on one run to be answered on the next. These numbers show that the app does what we built it to do on reports we wrote. They do not show how often it is right on real ones. The same team wrote the reports and the answers, so this is a smoke test, not validation.

A report of 1 to 3 pages costs about **$0.055** and takes about 10 to 15 seconds: one Text to JSON request ($0.05) and two M1 calls (about half a cent). The six-page report took 2 requests, $0.12 and about 30 seconds. The nine eval runs in [`app/eval/`](app/eval/) cost $3.17, judge included: $2.11 for the first six and $1.06 for the three after the probe fix. All live calls while building the kit, with smoke tests and one run that crashed, came to about $3.81.

There are also 1,360 offline checks (`npm test`, no keys needed): 241 rule checks in both directions (reading, words, corrected and preliminary results, not ready, critical limits, ranges, other patients' pages, AI instructions, trends, the letter block, the line checks, FHIR), 655 lines written to fool the app that must not come out Normal, 192 everyday lines that must, and the 272 probes.

Full output: [8 samples, run 1](app/eval/RESULTS-charts-run1.md), [run 2](app/eval/RESULTS-charts-run2.md), [held out, first run](app/eval/RESULTS-held-out-first-run.md), [after fixes](app/eval/RESULTS-held-out-after-fixes.md), [hard, first run](app/eval/RESULTS-hard-first-run.md), [after fixes](app/eval/RESULTS-hard-after-fixes.md), and after the probe fix: [8 samples](app/eval/RESULTS-charts-after-probe.md), [held out](app/eval/RESULTS-held-out-after-probe.md), [hard](app/eval/RESULTS-hard-after-probe.md).

## Known limits

- It reads printed reference ranges only. It does not know your lab's ranges, and it does not convert units for ranges. Only the critical limits come in more than one unit.
- It trusts the range printed on the row. If a lab prints the wrong range (a male range on a female patient's row, a glucose range of 70-139), a value inside it is Normal.
- Only the tests in `config/tests.json` can be Normal. Any other test goes to a person, even when its value is inside the range.
- Ranges with tiers ("Desirable", "Borderline"), numeric age bands ("Age 50-59"), pregnancy, newborn, post-prandial or fasting labels go to a person.
- The lab's name counts as page furniture only above the first result row, or when it is exactly the lab the read found. Below the rows, a line like "Lakeview Health Center" is a note.
- It is strict about lines it does not know. A method line, "Fasting: Yes", "Result verified.", a performing-site code like "EN", a previous-result column or a footnote saying where the test was done sends the results it could be about to a person. That costs a look, never a wrong Normal. Teach it your lab's own neutral lines in `lib/results.ts`.
- The critical limits are 8 samples. A result can be dangerous without crossing one of them, and the lab's own flag is the first signal.
- A hemolyzed or clotted sample makes the result Not ready, even above a sample critical limit, unless the lab itself marks it critical. The clinician still sees it on the worklist.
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
