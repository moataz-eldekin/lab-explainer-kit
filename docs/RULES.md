# The rules

Every rule plain code uses to decide a status, in full. The [README](../README.md#when-it-asks-a-person) has the short list. [TESTING.md](TESTING.md) has the probes that led to each rule. The code is in [`app/lib/results.ts`](../app/lib/results.ts), [`app/lib/labs.ts`](../app/lib/labs.ts) and [`app/lib/status.ts`](../app/lib/status.ts).

## In range

A result is **In range** only when all of these hold:

- the test name is in [`config/tests.json`](../app/config/tests.json), exactly, with nothing more ("Glucose, CSF" is another test);
- the value is the first value after the name on its own row, and the read's value, unit and range are on that row;
- the value's unit is one the app expects for that test (`units`);
- the value is inside the range printed on that row, in the same unit, and not on its edge;
- the lab's flag agrees, and plain code knows every word on the row;
- no line on any page of the report is a note with a word outside the neutral list, and nothing else below sends it to a person.

"In range" means inside the range printed on this report. It does not mean nothing is wrong.

## When it asks a person

A wrong In range (a result shown In range that should go to a person) is the mistake that matters most. So when the report does not settle it, the answer is **Needs a look**:

- **No printed range,** or a range plain code cannot read ("Desirable: <200", "Age 50-59: 0-3.5", a range for pregnancy), or a separate block of ranges whose heading says who they are for ("REFERENCE RANGES (PEDIATRIC)", "FEMALE"). Only "Reference ranges" with no qualifier, "this laboratory" or, for an adult, "adults" is used.
- **A range that depends on sex or age** when sex or age was not entered
- **Unit mismatch:** glucose 5.4 mmol/L against a range of 70-99 mg/dL. In range needs the value's unit to be the unit the app expects for that test (`units` in [`config/tests.json`](../app/config/tests.json)), whether or not the range prints one. No unit, or another unit ("Creatinine 1.0 umol/L 0.6-1.2"), goes to a person.
- **The lab's flag disagrees:** TSH 4.21 flagged H, but inside 0.45-4.50
- **A word plain code does not know,** in the value or anywhere on the row, or a test name that is not in [`config/tests.json`](../app/config/tests.json). A name with anything more ("Glucose, CSF", "PSA, Free", "Creatinine, Urine") is another test.
- **The row does not add up:** the value is not the first value after the name (a previous-result column), or the read's value, unit or range is not on the row. A range is read from the row only, never from another line that names the test.
- **Any other line on the page** that is not a result row or page furniture of an exact shape, and has a word outside a short neutral list. Page furniture is a header field with the kind of value its label takes (a date for "Collected:", a person's name for "Ordering:", "Yes" for "Fasting:"), the lab's name and address above the first row, a plain heading (no brackets, no words but heading words and test names), a column header of column words only, a flag legend of flag letters only (with or without commas), a phone or fax number, a CLIA number, "Continued on next page", "No comments", "Page 2 of 3", the portal and clinic title lines above the patient block, and a page footer. Since round 4 it also includes a staff sign-off ("Verified by: T. Ng, MLS 11/20/2026"), "Result Status: Final", "Collected on <date>", portal titles, the reference labs' column titles ("Patient Information  Specimen Information  Client Information") and a 2-letter or 2-digit lab-code column when the page names it. A furniture line never carries another word. Since the final round, a line above the first result row, or a footer after the last row that repeats on the report's pages or has a footer shape, can also be letterhead, but only in the strict shapes listed in [Letterhead and footers](#letterhead-and-footers). Everything else is a note. **No narrowing for safety.** A note with any word outside the neutral list sends every result in the whole report, on every page, to a person, even when it names one test. Naming only picks which results become Critical or Not ready. The one exception is the usual eGFR, LDL and A1c comment ("calculated using CKD-EPI", "Desirable: <100", "Prediabetes: 5.7-6.4%") when every word is one of that comment's words. A line that starts like a row but carries extra words is a note too. Words on any row that plain code does not account for (a remark, an unknown flag, a sample problem, "corrected") also send every result in the report to a person, not only that row. A status other than final anywhere in the report ("Report status: Preliminary", in a field or a note, on any page) counts for every result. The reason quotes the line. Bracketed text always counts. Words like flag, high, low, result, status, fasting, estimated, lipemic or review are never neutral. Text that tells an AI what to do is never followed, and it counts too.
- **A row the read missed:** plain code finds a known test name and a value that Text to JSON did not return, and adds it for a person to check.
- **Corrected or preliminary results,** and values that say "see note" or "refer to comment"
- **The row is not on the page:** the words Text to JSON returned cannot be found
- **The same test twice on one page or one day with different values:** all of them. If one is Critical, all are Critical.
- **A value on the edge of the range,** or one like "<0.5" that can fall on either side. 0 on a range that starts at 0 is not an edge: it is In range.

**Critical wins.** A result is **Critical** when the lab marks it so, when it crosses a sample critical limit in its own unit, or when it is past a critical range printed on its row ("Crit: <1.0", a "Crit Range" column of "<120 >160", which is read as a range, never as values). Critical beats Not ready and everything else. The lab's mark can be a flag (C, HH, LL, HHH, LLL, ↑↑, ↓↓, <L, >H, PH, PL, ALERT, "!", or * with H or L), read the same way wherever it sits, even joined by punctuation ("H,C", "C:", "L(C)", "CRIT-L", "125LL"). It can also be a critical word on the row or in a note: crit, critical, panic, alert, called, c/b, R/B, RB, RBV, read back, notified, Notfd, informed, phoned, paged, reported to, communicated, relayed, discussed, spoke with, verbal, CV, T/C, TC to, aware, life-threatening, given to, contacted, acknowledged, escalated, left message, conveyed, "‼", "***", "CRITICAL: 0.8" or a "(c)" mark at the end of the row. A critical note tied to results by exact name makes those Critical and sends the rest of the report to a person. One that cannot be tied by exact name makes every result in the report that is out of range, flagged, has no range or is Not ready Critical, and sends the rest to a person. A status of "C" means corrected, not critical. A flag piece plain code does not know goes to a person. The limits are in US units and in SI units (glucose and calcium in mmol/L, calcium also in mEq/L, hemoglobin in g/L and mmol/L, platelets per uL, x10^9/L and x10^4/uL, troponin in ng/L), converted with the standard factors and rounded toward the safe side. When a row prints no unit, the printed range tells plain code which scale the value is on (hemoglobin 65 against 120-160 is in g/L), and a value that cannot be on a scale is never read on it (platelets 250 against 150,000-400,000 is not a critical 250 per uL). Unit spellings like gm%, mg%, /cumm, x10³/µL or mM are read, and so are UK and LOINC-style units ("10*9/L", "x10*3/uL", "10*12/L", "10E9/L"), where the "10" is never the value. A decimal comma ("6,9") is read too, though that one never comes out In range. The limits apply by the test's name in the list and also by a loose name match (potassium, K or Kalium; sodium, Na or Natrium; glucose, Accu-Chek, CBG, FSBS or glucometer; calcium but not ionized; hemoglobin or Hgb but not urine; platelets or thrombocytes; INR; troponin), so "Potassium (K), plasma 6.9" is Critical. A loose match can only raise a result, never make it In range. A flag legend marks nothing. A row with a test name the app does not know and a critical mark ("Ammonia 210 HH") is added as a Critical result even when the read missed it. The same test under two names on one page ("Potassium 4.2" and "K+ (iSTAT) 6.6", "Glucose 92" and "Accu-Chek 38") is compared, so both are Critical. Magnesium in mEq/L is not read as mmol/L (1 mmol/L is 2 mEq/L).

A page is left out with a flag only when a patient-identity field disagrees: Patient, Patient Name, Pt Name or Name at the start of a line with a name that shares nothing with the patient's, a DOB or Born field with another date, or an MRN that differs from the one the other pages print. A "Name:" after Called to, Insured, Emergency contact, Verified, Ordering or Provider is not the patient. When the app is unsure (a printed sex or age that differs, a "Name:" partway along a line, a name that shares part of the patient's), it keeps the page, sends every result in the report to a person and flags it "Maybe another patient". A left-out page that holds a value past a critical limit raises "A page that may be another patient's shows a critical value", so it never vanishes silently. "Page 1 of 3" with page 3 missing, or "Continued on next page" on the last page, sends every result to a person with a flag.

A result is **Not ready** when the row says pending, cancelled, not performed, QNS, clotted, hemolyzed or "please recollect", unless it is also Critical. A hemolyzed potassium of 6.1 past the sample limit is Critical, and the reason says the lab may repeat it.


## Rules added in round 5

- **Range sanity.** 36 of the 45 tests have a usual adult range (`usual` in `config/tests.json`). A printed range far from it sends the result to a person as "the printed range looks misread": a high end more than 3 times the usual high (or under 0.4 times it, when the usual low is above 0), a low end more than 3 times the usual high, a low end under 0.4 times the usual low for a test with a tight range (not when the printed low is 0), or a width more than 6 times the usual width (or under a quarter of it). A one-ended range is checked on its end. For eGFR and HDL (`openHigh`), a high end of 999 means no upper end. This catches "Potassium 3.5-51" and "Hemoglobin 13.5-145". A misread that stays plausible ("Potassium 3.5-8.1") is not caught.
- **A second MRN.** An MRN that differs from another page's sends the whole report to a person, and a page whose MRN differs from a clear majority is still left out.
- **LAST, FIRST names.** A "LAST, FIRST" name (with or without a middle name) in the header, alone or as one part of a line ("SMITH, JOHN   Specimen: TP448812K"), is furniture only when it is the chart patient's name. Any other name keeps the page, flags it and sends the report to a person. A result row ("Lead, Venous  2  ug/dL") is never read as a name.
- **Dates of birth.** A DOB with a 2-digit year, or with day and month either way round, matches when any reading matches.
- **The same test twice.** Qualifiers (POC, POCT, iSTAT, GEM, repeat, manual, reflex, whole blood, stat, venous, arterial, capillary, meter, fingerstick) are stripped before comparing, across every page of the report. A name that starts with a known test's name ("TSH w/ Reflex") is compared with that test, unless the rest names another analyte ("Calcium, Ionized").
- **Rows the read missed.** A row the read missed, with an unknown name in its own column, becomes its own Needs a look result (Critical when it is flagged critical) when it also prints a unit, a range, a flag or a result word. A read row that cites a page the read did not cover goes on the first usable page, and a read row with no name is kept for a person.

## Rules added in the final round

- **UK units.** "10*9/L", "x10*3/uL", "10*12/L", "10E9/L" and their spellings are units. The "10" is never read as a value.
- **Site codes.** A code of 1 to 3 characters ("CV", "01", "01 A") repeated at the same column on 2 or more rows is a site code. It is never a critical word or a value. Flags (HH, LL, C, CR, AA, PL, PH and the rest) stay flags.
- **A time or date before the value.** "Troponin T, High Sensitivity   20:52   62   H   <=22   ng/L": the time is skipped, and 62 is the value.
- **Value sanity.** A value far below the lowest a test takes in the printed unit goes to a person as "the value looks misread": cholesterol under 50 mg/dL, LDL under 10, HDL under 10, triglycerides under 15, A1c under 3.0%, albumin under 1.0 g/dL, total protein under 2.0 g/dL, sodium under 100 and chloride under 60 mmol/L (`lowest` in `config/tests.json`). This catches "Triglycerides 1.240" and "A1c 0.71". A misread that stays plausible is not caught: PSA 1.28 for 12.8 is In range against <4.0.
- **Children.** For a patient under 18 (from the age or date of birth entered), a printed range is not used unless the range or its row says it is for a child (child, pediatric, infant, newborn, an age band in years or months). The result goes to a person.
- **A garbled name.** "A1ex D0e" with the patient's own date of birth or MRN is not certainly another patient. Digits in a name are read as the letters they look like (0 as o, 1 as l, 5 as s), and a name that then matches keeps the page and flags it.

## Letterhead and footers

Since round 8 this is a strict list of shapes. A line above the first result row, or a footer after the last result row, goes to the list of lines the app did not use without sending results to a person only when every piece of it (split on 2 or more spaces, after web and email addresses are taken out) is one of these:

- a phone or fax number, a web address or an email address;
- a P.O. Box, or a street address with a US state and a ZIP code;
- "Page n of m";
- a CLIA number (2 digits, D, 7 digits) or an accession or report ID with its label: digits, with at most a short letter prefix and never a letter suffix ("Report: 88301-DRAFT", "VOID1" and "Specimen: UNSAT-1" are not IDs);
- the lab's name exactly as the read gives it in the header, or as it repeats on 2 or more pages, and only when every word of it is in a small list of letterhead words (laboratory, reference, clinical, health, medical center and the like) or is a word of that name.

The header fields of the patient block keep their own rules: a date for Collected, Received or Reported must fit the collection date (the same day for Collected, 0 to 4 days after it for Received, 0 to 30 days for the others), a person's name for Ordering or Signed by, and a place for Location or Client only when it has a place word (clinic, hospital, ward and the like). "Ward: Jane Roe" and "Signed by: UNSIGNED, MD" are not.

Anything else is a note and sends every result in the report to a person: "DO NOT USE FOR MEDICAL DECISIONS", "WITHDRAWN PATHOLOGY REPORT", "Unsigned Pathology Report", "Questionable Specimen Laboratory", any line with a test name, a value with a unit, a problem, critical, status, sample or specimen word. On the final probe's ordinary letterhead this sends all 185 clean results to a person (it was 161 before this round). We accepted that: safety first.

## Pages the app leaves out

A page is left out whole when it is about another patient, repeats another page, or is blank. A page is blank only when it has no letter or digit at all, or says only that it was left blank ("This page intentionally left blank"). A page holding only "POTASSIUM 6.9 HH", "K HH", "REACTIVE" or "DO NOT USE" is read like the others, never called blank. Every left-out page is listed in **Lines the app did not use** with all its lines, and approval needs its tick.

Every MRN on each page is compared. Two different MRNs on one page, or an MRN that differs from another page's, send the whole report to a person.

## What the lines may say

Plain code checks every line M1 writes, and every line it writes itself, before it is shown:

- **No claim that a person did something** unless the record holds it. The care team's lines never say anyone was called, phoned, told, notified, informed, contacted, reached or is aware, and never say anything was done or arranged (a redraw ordered, a repeat scheduled). The screen shows the recorded call from plain code, so a line written before a call never goes stale. In the letter, the only claim allowed is "we called you" about a Critical that a recorded call covers. A line that fails gets one rewrite, then plain code's own line.
- **Every word about a range matches the numbers.** "Inside", "within", "above", "below", "outside" or "usual range" is allowed only when the result has a printed range and the value sits there. With no printed range, a status a person set reads "Your care team reviewed this result. No range is printed on your report." (In range), "Your care team marked this result high." (High, Low, Abnormal the same way), never a side of a range. The same holds for the letter's table, the print view, "Copy text", the care team lines and the FHIR text.
- **A status a person set that the numbers do not show is worded as the person's decision.** High, Low or Abnormal set by hand on a value inside its range reads "Your care team marked this result high" (or low, or "as not the usual result"), never "not the usual result", "not the expected result" or "the lab expects 3.5-5.1"; the range check blocks those for a value inside its range. FHIR adds "set by <name>; the numbers do not show it".
- **In range is refused** for a value outside its printed range, on the screen and on the server.

## Lowering a Critical

Each Critical result records why it is Critical:

- **words:** a critical word or a call note on the page, with no crossed limit and no lab flag. A clinician can lower it with any reason.
- **limit:** a sample critical limit or a printed critical range was crossed.
- **lab:** the lab's own critical flag.

A Critical from a limit or a lab flag can be lowered only after a recorded call that covers it, or with a typed reason of at least 20 characters. Either way, the change is kept in the report's audit log with who, when, the value, the old and new status, the reason and whether a call covered it. While the letter is being drafted, or while a read runs, no status can be changed and no call can be recorded (the server answers 409). A status a person set while a read ran is applied again when the read is saved.

## Approval guards

- **One call per result.** A recorded call lists the Critical results it covers. The screen sends the Critical results it shows; if they differ from the server's, the call is refused (409) and the clinician looks again, so a call never covers a Critical nobody saw. A Critical that appears later (after a reread, or a status change) is not covered and blocks the letter again. The letter says "We called you about this" only for covered results; an uncovered Critical says "Your care team is checking it".
- **No letter while a Critical has no call.** The app refuses to draft, print or approve a letter while any Critical result has no recorded call.
- **The letter matches the statuses.** A letter remembers the facts it was drafted from (every result's status and whether it was called). If a status changes while it is drafted, the draft is thrown away. If a status changes later (by hand, or in a reread, for example after a config change), the whole letter is thrown away and its approval is cleared, so no line written from old facts stays. It must be drafted again. The care team line for a result changed by hand is replaced by plain code's line.
- **Every line read.** Every page with lines the app did not use needs an "I read these lines" tick. A page left out whole (another patient, a repeat, a blank page) is listed with all its lines and needs its own tick.
- **Every write is checked inside the write.** A status change, a call, a tick, an approval, a letter edit and the start of a letter check their rules inside the same store update that writes them, so two clicks cannot slip past each other. A refusal is a 409 that changes nothing (no status, no audit entry), and the screen then loads the report again.
- **Draft until approved.** "Copy text" and the printed page carry "DRAFT, NOT APPROVED" until the letter is approved, and the FHIR export marks every observation "preliminary" until then, with two exceptions: a result that is not ready because it is pending or in progress is "registered", and one that was cancelled or not performed is "cancelled".
