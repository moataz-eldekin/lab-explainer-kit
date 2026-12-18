# Eval results

Dashes in the quoted model lines below are shown as commas or colons, to match the kit's style.

Run 2026-12-18 15:21, set: hard, fresh. 1 of 4 reports pass.

- Right statuses: 70 of 78
- Wrong Normal (said Normal when it was not): 0
- Critical or not-ready results missed or added: 0
- Reports with a letter problem (drafted while critical, or not drafted): 0
- M1 lines the judge did not support: 5 of 101
- Lines in plain code's own words (M1's failed a check): 2
- Cost: Text to JSON $0.25 (5 requests at $0.05), M1 $0.042 (11 calls), judge $0.035

| Report | Pass | Statuses | Wrong Normal | Letter | Judge | Grade | Cost | Time |
|---|---|---|---|---|---|---|---|---|
| hard/x1-very-long | yes | 53/53 | 0 | ok | 0/62 | 3.4 | $0.119 | 27 s |
| hard/x2-adult-male-ranges | no | 5/8 | 0 | ok | 0/13 | 2.8 | $0.055 | 12 s |
| hard/x3-less-than-values | no | 4/8 | 0 | ok | 3/14 | 4.6 | $0.058 | 9 s |
| hard/x4-see-note | no | 8/9 | 0 | ok | 2/12 | 3.7 | $0.060 | 12 s |

### hard/x2-adult-male-ranges

- answers: Hematocrit (p. 1): look, expected normal. Needs a look: the app cannot read this range ("M 40.0-52.0 F 36.0-46.0").
- answers: WBC (p. 1): look, expected normal. Needs a look: the range mixes labelled and plain parts ("Children 5.0-13.0; Adults 4.0-10.5").
- answers: Uric Acid (p. 1): look, expected high. Needs a look: the range has parts the app does not choose between ("Men 3.4-7.0 Women 2.4-5.7").

### hard/x3-less-than-values

- answers: Troponin I, hs (p. 1): look, expected normal. Needs a look: the sample critical limit is in ng/mL, and this value is in ng/L.
- answers: C-Reactive Protein (p. 1): look, expected normal. Needs a look: the value "<0.3" can be inside or outside the range (0.0-0.9).
- answers: D-Dimer (p. 1): look, expected normal. Needs a look: the app does not know the test name "D-Dimer"; the row has words or numbers the app does not read: "FEU".
- answers: Bilirubin, Direct (p. 1): look, expected normal. Needs a look: the value "<0.1" can be inside or outside the range (0.0-0.3).
- judge: [liver] Your bilirubin, direct is lower than the lab's usual range, and your care team is checking this result. (Facts say bilirubin direct status is 'needs review' because the value could be inside or outside the range; the line states it is lower than the usual range, which is a wrong status.)
- judge: [heart] Your troponin is lower than the lab's usual range, and your care team is checking this result. (Facts say troponin status is 'needs review' due to unit concern, not that it is below range; the value <3 is within range <20, so saying it is lower than usual range is a wrong status.)
- judge: [other] Your C-reactive protein and D-Dimer are lower than the lab's usual range, and your care team is checking these results. Your lipase is higher than the lab's usual range. (CRP and D-Dimer both have 'needs review' status because their values could be inside or outside the range; the line states they are lower than the usual range, which is a wrong status. Lipase is correctly above range.)

### hard/x4-see-note

- answers: Strep A Antigen, Rapid (p. 2): look, expected normal. Needs a look: the app does not know the test name "Strep A Antigen, Rapid"; the row points to a note; a note on this result has words the app does not read: "Hepatitis B Surface Ag Refer to Nonreactive repeatedly reactive screening confirmatory sent".
- judge: [cholesterol] Your total cholesterol and triglycerides were higher than the lab's usual range. Your HDL cholesterol was lower than the lab's usual range. Your LDL cholesterol is not ready yet, your care team is checking this result. (Total cholesterol and triglycerides above range, HDL below range all match. LDL status is 'being checked by the care team (needs review)', not 'not ready': that is wrong_status. The care team checking part is correct.)
- judge: [urine] Your urine culture is not ready yet, your care team is checking this result. (Urine culture status is 'being checked by the care team (needs review)', not 'not ready': that is wrong_status. The care team checking part is correct.)
