# Lab result explainer app

The Next.js app for the [Lab Result Explainer Kit](../README.md).

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Without a Sully key the app runs in **demo mode**: the 8 sample reports replay a recorded live run, and no Sully request is sent. OCR still runs, locally. Your own reports need keys.

| Variable | What it does |
|---|---|
| `SULLY_ACCOUNT_ID`, `SULLY_API_KEY` | Your Sully API credentials from [dashboard.api.sully.ai](https://dashboard.api.sully.ai). Leave the key empty for demo mode. |
| `SULLY_API_BASE_URL` | `https://api.sully.ai` |
| `SESSION_SECRET` | Signs the session cookie. Use `openssl rand -hex 32`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created on first run. |

The tests the letter explains are in [`config/tests.json`](config/tests.json), the sample critical limits in [`config/critical.json`](config/critical.json), and the app shows both at `/tests`. The clinic name and phone on the letter are in [`config/clinic.json`](config/clinic.json).

## Logins

| Role | Default login | Can do |
|---|---|---|
| Admin | `admin@example.com` / `change-me` | Manage provider accounts, view every report (read only) |
| Provider | `dr.rivera@example.com` / `change-me` | Add reports, read them, change statuses, record calls, edit and approve letters, print, export |

Change both passwords before anyone else can reach the app.

## Test it

```bash
npm test
```

1,360 offline checks: 241 rule checks in both directions (`tests/rules.ts`), 655 lines written to fool the app that must not come out Normal and 192 everyday lines that must (`tests/adversarial.ts`), and 272 whole-page probes (`tests/probes.ts`): 164 that must not be Normal, 58 that must be Critical, 30 that must be Normal and 20 pinned to a decided answer. No keys, no cost.

```bash
python3 scripts/eval.py --fresh --base http://localhost:3000
```

The live eval on the 8 sample reports. It needs the app running with keys and costs about $0.50 with the judge. `--set held-out`, `--set hard` or `--set all` runs the other sets; `--record-demo` saves the run for demo mode.

## Change a test or a limit

Each test in `config/tests.json` has:

| Field | What it means |
|---|---|
| `name` | The name shown in the letter's test notes |
| `plain` | The plain words for the patient ("blood sugar (glucose)") |
| `group` | Which group of the letter it goes in |
| `names`, `urineNames` | Every way a lab writes it. A test whose name is not here always goes to a person. |
| `measures` | One or two sentences on what it measures, in your own words, grade 8 or lower |
| `link` | Its medlineplus.gov page |

Each limit in `config/critical.json` has the test, `below` and/or `above`, and the unit. A test can have one limit per unit. When a row prints no unit, the limit on the scale of the printed range is used, or the first one if there is no range. `notSame` lists units that are the same for most tests but not for one (for calcium, 1 mmol/L is 2 mEq/L). A result in a unit with no limit goes to a person.

Restart the dev server after a change, and add tests in both directions: a row that must keep its status (`tests/rules.ts`), lines that must not come out Normal (`tests/adversarial.ts`), and whole pages for the lines around a row (`tests/probes.ts`).

## Where things are

| Path | What it is |
|---|---|
| `lib/pages.ts` | PDF text layer, OCR for scans, TIFF and image pages, pasted text, blank and repeated pages |
| `lib/extract.ts` | The Text to JSON schema and the chunks of pages |
| `lib/results.ts` | Rows found on their page, other patients' pages, notes, the status of each result, trends |
| `lib/labs.ts` | Values, ranges, units, known words, flags, comparing a value with a range |
| `lib/catalog.ts` | The tests file and the names a lab uses |
| `lib/letter.ts`, `lib/checks.ts` | M1's lines and the plain-code checks on them |
| `lib/letterdoc.ts` | The letter: M1's lines plus the fixed table, test notes and closing |
| `lib/pipeline.ts` | The run, status changes, the call, edits and approval |
| `lib/status.ts` | What blocks the letter and what blocks approval |
| `lib/fhir.ts`, `lib/csv.ts` | The exports |
| `scripts/eval.py` | The live eval against `test-data/<set>/*/expected.json` |
| `scripts/make-scans.mjs` | Renders each sample's scanned pages as images |

Records are stored as JSON under `data/` (gitignored). Use a real database before real patient data.
