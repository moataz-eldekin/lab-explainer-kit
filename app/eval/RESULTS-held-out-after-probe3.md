# Eval results

Run 2026-12-18 18:29, set: held-out, fresh. 2 of 4 reports pass.

- Right statuses: 26 of 35
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready differences: 7 (missed 0: a critical or not-ready result shown as anything milder; over-called 7: shown Critical or Not ready when the answer is milder)
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 0 of 38
- Lines in plain code's own words (M1's failed a check): 12
- Cost: Text to JSON $0.20 (4 requests at $0.05), M1 $0.030 (12 calls), judge $0.015

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| held-out/h1-portal-printout | yes | 6/6 | 0 | ok | 0/9 | 2.9 | $0.054 | 9 s |
| held-out/h2-faxed-hospital | no | 3/11 | 0 | ok | 0/6 | 3.4 | $0.063 | 18 s |
| held-out/h3-two-column | yes | 12/12 | 0 | ok | 0/15 | 3 | $0.055 | 12 s |
| held-out/h4-ranges-separate | no | 5/6 | 0 | ok | 0/8 | 4.8 | $0.057 | 12 s |

### held-out/h2-faxed-hospital

- answers: WBC (p. 1): critical, expected high. The lab's words on the page say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: HGB (p. 1): critical, expected low. The lab's words on the page say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: HCT (p. 1): critical, expected low. The lab's words on the page say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: MCV (p. 1): look, expected normal. Needs a look: the page says "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.", and the app cannot be sure which result it is about; the page says "Specimen clotted. PT/INR cancelled. Please recollect.".
- answers: SODIUM (p. 2): critical, expected low. The lab's words on page 1 say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: POTASSIUM (p. 2): critical, expected normal. The lab's words on page 1 say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: GLUCOSE (p. 2): critical, expected high. The lab's words on page 1 say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- answers: CREATININE (p. 2): critical, expected high. The lab's words on page 1 say a result is critical: "CRITICAL PLT called to RN M. Ortiz 12/09/2026 07:05, read back.". This one is out of range, flagged or has no range.
- critical: WBC: critical, expected high
- critical: HGB: critical, expected low
- critical: HCT: critical, expected low
- critical: SODIUM: critical, expected low
- critical: POTASSIUM: critical, expected normal
- critical: GLUCOSE: critical, expected high
- critical: CREATININE: critical, expected high

### held-out/h4-ranges-separate

- answers: Microalbumin/Creatinine Ratio (p. 1): look, expected normal. Needs a look: the app does not know the test name "Microalbumin/Creatinine Ratio".
