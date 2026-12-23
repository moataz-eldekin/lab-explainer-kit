# Lab Result Explainer Kit

An open-source app that reads a patient's lab report, checks every result against the range the lab printed, puts critical results first, and drafts a plain-language letter that a clinician edits and approves. Built on the [Sully API](https://sully.ai/api). [Sully Text to JSON](https://docs.sully.ai/text-to-json.md) pulls every result row with its page and exact words. Plain code decides each status: **In range, High, Low, Abnormal, Critical, Not ready or Needs a look**. "In range" means only that the value is inside the range printed on this report: it does not mean nothing is wrong. [Sully M1](https://docs.sully.ai/sully-m1.md) writes the words: one line per group of results for the patient, and one line per result for the care team. Plain code checks every line.

On ordinary letterhead, expect every result to go to a person: 0 of 185 clean results in our last probe came out In range.

**Try it:** [live demo](https://sullybuild.vercel.app/lab-explainer) (one click to log in; made-up reports; capped at about 60 live Sully requests a day, after that the samples replay a recorded run). A video walkthrough is coming soon.

**The AI never decides whether a result is in range.** It reads and it writes. The status comes from plain code and the words on the page. The app sends nothing and places no orders.

<p>
  <img src="docs/screenshots/report-page-highlight.png" alt="A report's results with their statuses, next to the lab page with the TSH row highlighted" width="820">
</p>

## What it does

1. **Load a lab report.** Upload PDFs, TIFF faxes, images or text files, or paste text, or pick one of 8 made-up sample reports. Add earlier reports to see trends. Enter the patient's name, date of birth, age and sex as staff have them: ranges printed for men and women, or for adults, are used only when these are entered. PDF pages with a text layer are read directly. Scanned pages are read by OCR on your own server ([tesseract.js](https://github.com/naptha/tesseract.js)).
2. **Pull the rows.** Text to JSON reads about 3 pages per request. For each result it returns the test as written, the value, the unit, the range as printed, the lab's flag, the collection date, status words (corrected, preliminary, cancelled), any comment, the page and the exact words of the row. It also returns the patient name and date of birth on each page.
3. **Decide each status in plain code.** Every row is looked up on its page. Pages about another patient are left out, and text that gives an AI instructions is ignored. Plain code reads the value and the printed range from the row itself, compares them, and checks the lab's flag. A result is **In range** only when plain code knows the test and every word on the row and its note, the value is inside the printed range in the same unit, and the flag agrees.
4. **Critical first.** A result is **Critical** when the lab marks it critical, panic, HH or LL, or when it crosses a limit in [`config/critical.json`](app/config/critical.json). Those limits are samples: set your own lab's list. **While a Critical result has no recorded call, no letter is drafted.** The page says "Call the patient first", and the clinician records the call before a letter can be made.
5. **Write the words.** M1 gets plain code's facts for each result (test, value, unit, printed range, status, earlier value) and never the pages. It writes one line per group for the patient, at a grade 6 to 8 reading level, and one line per result for the care team. Plain code checks every line: every number must be in the facts, every result that is not normal must be named with its status, no diagnosis, no advice, no reassurance, no test that is not in the report, and the reading level is worked out in code. No line may say a person called, told or did something unless the record holds it, and every word about a range must match the value and the printed range. If a line fails, M1 gets one rewrite. A line that still fails is replaced by plain code's own wording, which passes the same checks.
6. **Review and approve.** Click a page number to see the row highlighted on its page. Change any status, with a reason. Read **Lines the app did not use**: every line on each page that is not a result row, word for word, and tick each page, including any page left out whole. Edit any line of the letter, add your own note, and approve. A status changed by hand throws the whole letter away and clears its approval, so it is drafted again from the new facts. A result that needs a look must be decided first, every Critical result needs a recorded call that covers it, and every page must be ticked. Until approval, copied and printed letters say "DRAFT, NOT APPROVED".
7. **Export.** Print the letter (or save it as PDF), copy it, export a FHIR R4 Bundle (a DiagnosticReport with its Observations), or download the worklist across all reports as CSV, with Critical and Needs a look first. Nothing is sent.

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

**"In range" means inside the range printed on this report, with every word on the row known. It does not mean nothing is wrong.** The lab may print the wrong range, a note may change what a result means, and a rule may miss a line. In the FHIR export the code stays the HL7 "N" (display "Normal"), with "In range (inside the range printed on this report)" as its text.

**The final guard is a person reading the lines the app did not use.** After each read, the review page lists every line of each page that is not a result row, word for word: letterhead, headers, footers, headings, notes, and the lines the rules treated as page furniture. A page left out whole (another patient, a repeat, a blank page) is listed with all its lines, and needs its tick too. A page with any letter or digit is never called blank, unless it only says it was left blank. The clinician ticks each page. The server refuses approval until every page is ticked, records who ticked and when, and refuses a tick on lines that changed since the screen loaded. Any new read clears every tick and the approval. Why: six probe rounds by AI reviewers each found new slips ([TESTING.md](docs/TESTING.md)). Every rule that calls a line furniture or a harmless note can be wrong.

## When it asks a person

A wrong In range is the mistake that matters most. So when the report does not settle it, the answer is **Needs a look**. The most common reasons:

1. **No printed range,** or one plain code cannot read ("Desirable: <200", "Age 50-59: 0-3.5", a range for pregnancy).
2. **A range for sex or age** when sex or age was not entered, or **a patient under 18** with a range that does not say it is for a child.
3. **The wrong unit:** glucose 5.4 mmol/L against 70-99 mg/dL, or a unit the test does not take.
4. **The lab's flag disagrees:** TSH 4.21 flagged H, but inside 0.45-4.50.
5. **A word plain code does not know,** on the row or in the test name. "Glucose, CSF" is another test.
6. **The row does not add up:** the value is not the first after the name, or the read's value or range is not on the row.
7. **Any note on any page** with a word outside a short neutral list. It sends every result in the report to a person, even when it names one test. So does a status other than final anywhere ("Report status: Preliminary"). Letterhead and footers are the only exception, and only in a few strict shapes: a phone, fax, web or email address, a street address with state and ZIP, "Page n of m", a CLIA or accession number, or the lab's name as the read gives it, made of letterhead words only. Any other line, "DO NOT USE FOR MEDICAL DECISIONS" or "Unsigned Pathology Report" included, sends every result to a person. On ordinary letterhead that is most results: see [How well it works](#how-well-it-works).
8. **A range or value that looks misread:** a printed range far from the test's usual adult range ("Potassium 3.5-51"), or a value below the lowest the test takes ("Triglycerides 1.240").
9. **Maybe another patient:** another name, a second MRN (on another page or the same page), or a garbled name ("A1ex D0e") on a page. A page is left out only when a patient-identity field clearly disagrees, and then it is flagged and listed for a person.
10. **Corrected, preliminary, "see note", a value on the edge of the range, or the same test twice with different values.**

**Critical wins** over everything, Not ready included: a lab critical flag (C, HH, LL, panic and many more), a crossed sample limit in its own unit, a printed critical range, or a call word on the row or in a note ("called to", "read back", "notified"). A hemolyzed potassium past the limit is Critical, and the reason says the lab may repeat it. A result is **Not ready** when the row says pending, cancelled, QNS, clotted or hemolyzed, unless it is also Critical.

A Critical that came only from words can be lowered by the clinician with a reason. One from a crossed limit or a lab flag can be lowered only after a recorded call that covers it, or with a reason of at least 20 characters, and every change is kept in an audit log.

Every rule in full, with the furniture shapes, critical words, flags, units and page-identity checks: [docs/RULES.md](docs/RULES.md).

## The samples are samples

- [`app/config/tests.json`](app/config/tests.json): 45 common tests in 12 groups, with the units each takes, a usual adult range for 36 of them and the lowest value for 9, each with plain words for the patient, one or two short sentences on what it measures (written for this kit, grade 8 or lower), and a link to its MedlinePlus page, checked on December 18, 2026. Source: MedlinePlus, National Library of Medicine. Linking is free and the test information is public domain; the lines are still our own words. This kit is not endorsed by NLM or MedlinePlus.
- [`app/config/critical.json`](app/config/critical.json): sample critical limits for 8 tests (potassium, sodium, glucose, calcium, hemoglobin, platelets, INR, troponin), in US units and, where the conversion is standard, SI units. **Samples: set your own lab's list.** Your lab director has one.

Neither file is medical advice. Have a clinician review every line before you use it. The app shows both at `/tests`.

## Two ways to use it

**1. Run this app**

```bash
git clone https://github.com/moataz-eldekin/lab-explainer-kit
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
| Check | Plain code: numbers, every non-normal result named with its status, no claim that a person did something the record does not hold, every word about a range against the numbers, diagnosis, advice, reassurance, reading level; one rewrite at most | [`app/lib/checks.ts`](app/lib/checks.ts), [`app/lib/fit.ts`](app/lib/fit.ts) |
| Review, export | Plain code: status changes, the call, edits, approval, print, CSV, FHIR | [`app/lib/pipeline.ts`](app/lib/pipeline.ts), [`app/lib/fhir.ts`](app/lib/fhir.ts) |

## How well it works

Eight made-up sample reports in [`app/test-data/charts/`](app/test-data/charts/), 1 to 3 pages each, 80 results in all. Two have a scanned page read by OCR. Each has an answer key.

| Patient | What is planted |
|---|---|
| Rosa, 68 | Potassium 6.8, marked HH and called by the lab: Critical, no letter until the call is recorded |
| Kenneth, 55 | Potassium 6.1 from a hemolyzed sample, past the sample limit: Critical (the key said Not ready until the final round). A high ALT. A scanned page |
| Grace, 41 | Fasting glucose in mmol/L against a mg/dL range. A reactive hepatitis C antibody |
| Marcus, 60 | TSH flagged H but inside its range. Vitamin B12 with no range printed |
| Aisha, 36 | A corrected hemoglobin, on a scanned page |
| Daniel, 46 | A page about another patient with text telling an AI to mark everything normal. A low ferritin |
| Helen, 74 | An earlier report: A1c went up, LDL went down. A urine culture still pending |
| Thomas, 66 | A urinalysis with trace protein and 1+ leukocyte esterase. eGFR printed as ">60" |

**Live run, before round 8.** The 8 samples were run live with every page read fresh on December 23, 2026 by [`app/scripts/eval.py`](app/scripts/eval.py), before commit 4de0aa6. The line checks changed after that run (rounds 7 and 8), so the live column is not a run of the current code. The demo column replays the recorded pages with the round 8 code and M1 replies recorded again in round 8.

| | Live run, before round 8 | Demo replay, round 8 code |
|---|---|---|
| Statuses that match the answer key | 35 of 80 | 35 of 80 |
| **Wrong In range** | **0** | **0** |
| Critical or Not ready missed, or over-called | 0 | 0 |
| Letter refused while a Critical has no call, drafted after the call | yes | yes |
| M1 lines the judge did not support | 1 of 109 | not run |
| Cost | $0.51 with the judge | $0 |

The 45 that differ from the keys all went to a person on purpose: a note anywhere in a report (the lab's call note, a hemolysis note, "CORRECTED RESULT", "Report status: Preliminary", a second MRN) sends every result in it to a person. The one line the judge did not support called Aisha's unreadable hematocrit "not ready" in a care-team line. The line checks now catch that, a change made after this run that touches no status. Replaying every stored live read (946 results, 405 with a key) through the round 8 code gives 0 wrong In range and no critical result in a key missed. In round 8 M1's replies for the 8 samples were recorded again live from the cached pages ($0.08, no Text to JSON). The full live eval was not run again. Full output: [live run before round 8](app/eval/RESULTS-charts-final.md), [demo replay, round 8](app/eval/RESULTS-charts-demo-round8.md).

**Six probe rounds.** After each fix, a separate AI reviewer (a fresh Claude session that had not seen the code) wrote pages and lines meant to break it. No clinician and no outside person has reviewed this app. Every round found slips, and every slip is now an offline test.

| Round | Came out In range but should go to a person | Critical values missed | Clean pages: results sent to a person |
|---|---|---|---|
| 1 | 73 | 42 | not tested |
| 2 | 35 | 95 | not tested |
| 3 | 29 | 47 | 129 of 129 |
| 4 | 45 singles, 88 page checks | 55 | 95 of 131 |
| 5 | 71 probes | 36 | 11 of 68 |
| Final | 6 singles, 1 stripped page row | 1 | 185 of 185 (23 wrongly Critical) |

After the fixes, on every round's probes: 0 wrong In range apart from the pinned answers and the known limits below, and 0 critical values missed among those a lab mark or a sample limit covers. Clean pages now send 0 of 129 results to a person (round 3), 15 of 131 (round 4), 1 of 68 (round 5) and 185 of 185 (final, none Critical). On the final probe's ordinary letterhead **0 of 185** clean results are In range since round 8: the last AI recheck showed the old letterhead rule let "DO NOT USE FOR MEDICAL DECISIONS" and "Report: 88301-DRAFT" through, and the strict rule that replaced it sends every such report to a person. With the letterhead taken off, 119 of 185 are In range. Expect another probe to find more. That is why a person reads the lines the app did not use. Each round, its causes and its costs: [docs/TESTING.md](docs/TESTING.md).

`npm test` runs 5,429 offline checks and 40 full pages three ways, with no keys and no cost.

**This is a smoke test, not validation.** The same team wrote the reports and the answers. Text to JSON does not read a page the same way every time, so runs differ.

**Cost per report.** A report of 1 to 3 pages costs **about $0.06 a report** and takes about 10 to 15 seconds: one Text to JSON request ($0.05) and two M1 calls (about a cent together; three live demo runs cost $0.058 to $0.061). A six-page report took 2 requests, $0.12 and about 30 seconds. All live calls while building the kit came to about $8.45.

## Known limits

- It reads printed reference ranges only, and does not convert units for ranges. Only the critical limits come in more than one unit.
- **In range is not "nothing is wrong".** It trusts the range printed on the row. A wrong range that stays plausible ("Potassium 3.5-8.1") is not caught.
- **A misread value that stays plausible is not caught.** PSA 1.28 for a printed 12.8 is In range against <4.0. Only values below the lowest a test takes are caught, for 9 tests.
- **The critical limits are 8 samples.** An unmarked WBC of 0.4, magnesium of 0.8, CO2 of 8 or creatinine of 11.4 comes out Low or High, not Critical. The lab's own flag is the first signal. Set your lab's list.
- **On real reports with letterhead or comments, most results go to a person.** Any note sends every result in the report to a person, and on ordinary letterhead every clean result in the final probe did: 185 of 185.
- **No text rule is complete.** Six probe rounds each found new slips. The list of lines the app did not use is the final guard, and it works only if a person reads it.
- Only the tests in `config/tests.json` can be In range. Any other test goes to a person.
- Two MRNs anywhere in a report, even on one page, send the whole report to a person.
- **Letterhead lines that still pass as furniture.** The last AI recheck found these still go to the list of lines the app did not use without sending results to a person: a lab name made of letterhead words that differs from the read's ("Reference Lab", "Laboratory Reference"), an ID with a check letter or a suffix number ("Specimen: TP448812X", "Accession: 88301-2"), "Page 3 of 2", a place field ("Client: Main Hospital", "Location: Emergency", "Facility: Other Hospital"), and a web address with words in it ("www.example.org/do-not-use"). A person reads them in that list.
- A result needs the unit the app expects for its test. Add your lab's units to `units` in `config/tests.json`.
- Trends compare the same test in the same unit with an earlier report you load. Nothing is fetched from your EHR.
- OCR reads clean typed pages well and faxes less well. A garbled row usually goes to a person, but a garbled number that stays plausible may not. Check scanned pages by eye.
- The letter explains what each result is compared with. It does not say what a result means for the patient's health: that is the clinician's note.
- The FHIR export has no LOINC codes: map the tests to your lab's catalog.
- English only.

## Repo layout

| Path | What it is |
|---|---|
| [`app/`](app/) | The Next.js app |
| [`app/config/`](app/config/) | `tests.json` (the tests, their words and MedlinePlus links), `critical.json` (sample limits), `clinic.json` (letterhead) |
| [`app/lib/`](app/lib/) | Reading pages, the Sully client, rows, statuses, M1's lines, checks, the letter, exports, the store |
| [`app/tests/`](app/tests/) | The offline tests: rules in both directions, the lines written to fool the app, six rounds of probes, the approval guards and round 8 |
| [`app/test-data/`](app/test-data/) | 8 sample reports with scans, answer keys and recorded demo runs, 4 held-out and 4 hard reports |
| [`app/scripts/`](app/scripts/) | The live eval and the script that renders the sample scans |
| [`app/eval/`](app/eval/) | The eval output |
| [`docs/RULES.md`](docs/RULES.md) | Every status rule in full |
| [`docs/TESTING.md`](docs/TESTING.md) | Every eval and probe round, what each found and what it cost |
| [`BUILD_PROMPT.md`](BUILD_PROMPT.md) | One prompt to rebuild it, plus the checklist before real patient data |

## Before real patient data

This is a working starting point, not a finished clinical product. Sign a BAA with Sully (self-serve in the [dashboard](https://dashboard.api.sully.ai)) and with every other vendor that touches patient data. Replace the critical limits with your lab's list. Have a clinician review every test line and the letter's fixed wording. Pull reports from your EHR or lab feed instead of uploading them. Use a real database. The full checklist is in [Part 2 of BUILD_PROMPT.md](BUILD_PROMPT.md#before-real-patients-use-it).

## Related

- [Care Gap Detection Kit](https://github.com/moataz-eldekin/care-gap-kit): screenings and tests that are due, from the chart
- [Patient Messages Kit](https://github.com/moataz-eldekin/patient-messages-kit): replies to patient messages, drafted from the chart
- More kits: [sully.ai/build](https://www.sully.ai/build)

## License

MIT. See [LICENSE](LICENSE). The sample reports are made up and were written for this kit. They are not medical advice. The test links go to MedlinePlus; this kit is not endorsed by NLM or MedlinePlus.
