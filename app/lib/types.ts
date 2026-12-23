// Shared types used by the server and the browser.

export type Credential = "MD" | "DO" | "NP" | "PA" | "RN" | "Other";

/** admin manages accounts; provider adds lab reports and reviews them. */
export type Role = "admin" | "provider";

export type ProviderProfile = {
  credentials: Credential;
  specialty: string;
  npi?: string;
};

/** A logged-in account as the app sees it (never includes the password hash). */
export type User = {
  id: string;
  role: Role;
  email: string;
  name: string;
  createdAt: string;
} & Partial<ProviderProfile>;

/** A provider account: a user with a profile. */
export type Provider = User & ProviderProfile & { role: "provider" };

/** What is saved in data/accounts.json. */
export type StoredAccount = User & { passwordHash: string };

/** A friendly error that is safe to show in the UI. */
export type AppError = {
  title: string;
  message: string;
  status?: number | null;
  code?: string;
  requestId?: string;
};

/** One request made to Sully, recorded for the developer panel. */
export type ApiCall = {
  id: string;
  label: string;
  method: string;
  path: string;
  requestHeaders: Record<string, string>;
  requestBody?: string; // truncated for display
  status: number | null;
  ok: boolean;
  latencyMs: number;
  requestId?: string;
  responsePreview?: string;
  error?: string;
  curl: string;
  demo: boolean;
  note?: string;
  usage?: { promptTokens: number; completionTokens: number };
  at: string;
};

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

// ---------- Pages ----------

/** What the page header says (read by Text to JSON, compared with the patient in plain code). */
export type PageHeader = {
  patientName: string | null;
  dob: string | null; // YYYY-MM-DD
  reportType: string | null; // "Comprehensive Metabolic Panel"
  collected: string | null; // YYYY-MM-DD, only when written on the page
  lab: string | null;
};

/**
 * ok             read and used
 * other_patient  the header names another patient: excluded, nothing on it is used
 * duplicate      word for word the same as an earlier page: not read again
 * blank          no text worth reading
 */
export type PageStatus = "ok" | "other_patient" | "duplicate" | "blank";

export type Page = {
  n: number;
  text: string;
  /** current = the report being explained; earlier = an older report, used only for trends. */
  role: "current" | "earlier";
  /** text = the PDF's own text layer or pasted text; ocr = read from the page image on this server. */
  source: "text" | "ocr";
  /** OCR mean confidence, 0-100. */
  confidence?: number;
  /** True when a page image is stored (data/reports/<id>/page-<n>.png). */
  image?: boolean;
  status: PageStatus;
  duplicateOf?: number;
  header?: PageHeader;
  /** Why the page was excluded, in plain words. */
  note?: string;
};

/** The lines of one usable page that are not a result row. `n` is the line number on the page, from 1. */
export type CallRecord = { by: string; at: string; note: string; covers?: string[] };

/**
 * Lines of one page that the app did not use. "leftOut" is set for a page the app left out whole (another patient's, by
 * its name or date of birth): every line is listed, and a person ticks that they looked at the page.
 */
export type UnusedPage = { page: number; lines: Array<{ n: number; text: string }>; leftOut?: string };

// ---------- Results ----------

/**
 * normal     every word known and the value sits inside the printed range
 * high, low  a number outside the printed range
 * abnormal   a word result that is not the one the lab prints as expected ("Reactive", "Trace")
 * critical   the lab marks it critical, or it crosses a limit in config/critical.json
 * not_ready  pending, cancelled, or the sample had a problem (hemolyzed, clotted, too little)
 * look       plain code cannot settle it: a person must
 */
export type ResultStatus = "normal" | "high" | "low" | "abnormal" | "critical" | "not_ready" | "look";

/** The value as plain code reads it. */
export type Parsed = { kind: "number"; value: number; op: "=" | "<" | "<=" | ">" | ">="; decimals: number } | { kind: "word"; word: string; family: string } | { kind: "none" };

export type Trend = { direction: "up" | "down" | "same"; earlier: string; earlierUnit: string | null; earlierDate: string | null; earlierPage: number; date: string | null };

/** One result row on one page. `R3` = the 3rd one, in page order. */
export type LabResult = {
  id: string;
  page: number;
  role: "current" | "earlier";
  /** The test name as written, and the key in config/tests.json if plain code knows it. */
  test: string;
  key: string | null;
  group: string;
  value: string | null;
  unit: string | null;
  range: string | null;
  rangeUnit: string | null;
  /** The lab's flag as printed ("H", "LL", "Critical"), from the read or found on the row. */
  flag: string | null;
  collected: string | null;
  statusWords: string | null;
  comment: string | null;
  quote: string | null;
  /** The quote was found on its page. */
  found: boolean;
  /** The row as it stands on the page (the line the quote sits on). */
  row: string | null;
  parsed: Parsed;
  status: ResultStatus;
  /** Why, in plain words. Written by plain code. */
  why: string;
  /** Everything a person should check, in plain words. */
  reasons: string[];
  /** How the value compares with the range when plain code could tell, even if the status is "look". */
  compared?: "inside" | "above" | "below" | "edge" | "unclear";
  /**
   * Critical: why. "lab" = the lab's critical flag, "limit" = past a limit in config/critical.json or the lab's printed
   * critical range, "words" = only words or a code on the page. A "words" Critical may be lowered with a reason; a "lab" or
   * "limit" one only after a recorded call that covers it, or with a reason of 20 characters or more, kept in the audit log.
   */
  criticalBy?: "lab" | "limit" | "words";
  trend?: Trend;
  /** A person changed the status. */
  override?: { status: ResultStatus; reason: string; by: string; at: string };
};

/** Problems with the pages themselves. */
export type PageFlagKind = "other_patient" | "maybe_other_patient" | "other_patient_critical" | "duplicate_page" | "injection" | "low_ocr" | "no_results" | "unread_row" | "missing_page";
export type PageFlag = { id: string; kind: PageFlagKind; text: string; pages: number[] };

// ---------- What M1 writes ----------

/** A line for the patient about one group of results, or for the care team about one result. */
export type Line = {
  /** A group key (patient letter) or a result id (care team). */
  about: string;
  text: string;
  /** True when M1's line failed a check (or a status changed) and plain code's line is shown instead. */
  fallback: boolean;
  /** A person rewrote the line. */
  edited?: { by: string; at: string };
};

export type CheckId = "numbers" | "named" | "invented" | "status" | "range" | "action" | "trend" | "diagnosis" | "advice" | "reassurance" | "reading" | "length";
export type Issue = { check: CheckId; text: string; about?: string; part?: "letter" | "team" };
export type CheckResult = { id: CheckId; label: string; pass: boolean; detail: string };

export type Letter = {
  lines: Line[];
  checks: CheckResult[];
  issues: Issue[];
  dropped: Array<{ text: string; why: string }>;
  attempts: number;
  /** Flesch-Kincaid grade of the lines, worked out in plain code. */
  grade: number;
  source?: unknown;
  key?: string;
  /** factsKey of the report when the letter was drafted. A letter whose facts changed is not approved. */
  facts?: string;
  at: string;
};

export type ReadInfo = { results: number; counts: Record<ResultStatus, number>; usable: number; excluded: number };

export type Step<T> = {
  status: "idle" | "running" | "done" | "error";
  startedAt?: string;
  finishedAt?: string;
  progress?: string;
  result?: T;
  error?: AppError;
};

export type Analysis = {
  results: LabResult[];
  flags: PageFlag[];
  /** The day the current report was collected (the most common date on its results). */
  collected: string | null;
  /** M1's line per result for the care team. */
  team: Line[];
  teamChecks: CheckResult[];
  teamIssues: Issue[];
  teamSource?: unknown;
  teamKey?: string;
  /** Every line of each usable page that is not a result row. A person ticks each page as read before approving. */
  unused?: UnusedPage[];
  /** Raw Text to JSON output per chunk, cached by chunk hash. */
  chunks: Record<string, unknown>;
  key: string;
  at: string;
};

// ---------- Reports ----------

/** One patient's lab report, with any earlier reports. Stored in data/reports/<id>.json. */
export type Report = {
  id: string;
  createdAt: string;
  updatedAt: string;
  demo: boolean;
  provider: Pick<Provider, "id" | "name" | "credentials" | "specialty">;
  /** The patient, as staff entered them. Pages naming anyone else are excluded. */
  patient: { name: string; dob?: string; age?: number; sex?: "female" | "male" };
  title: string;
  pages: Page[];
  sample?: string;
  sourceName: string;
  analysis?: Analysis;
  /** Reading: Text to JSON, plain code, then M1's lines for the care team. */
  read: Step<ReadInfo>;
  /** The letter to the patient. Never drafted while a result is Critical and no call is recorded. */
  letter?: Letter;
  letterStep: Step<{ lines: number }>;
  /**
   * A person called the patient about the Critical results. "covers" lists the results (by resultKey) that were Critical
   * when the call was recorded: a result that turns Critical later needs a call of its own. Older calls are kept in
   * earlierCalls.
   */
  call?: CallRecord;
  earlierCalls?: CallRecord[];
  /** Every change a person made to a Critical result's status. Kept across reads; never cleared. */
  audit?: Array<{ at: string; by: string; result: string; test: string; value: string | null; from: ResultStatus; to: ResultStatus | "cleared"; reason: string; criticalBy?: string; called: boolean }>;
  /** The clinician's own words, added to the letter. */
  personalNote?: string;
  approved?: { by: string; at: string };
  /**
   * Per page: who ticked "I read these lines" for the lines the app did not use, when, and the key of the lines they read.
   * Any new read clears it.
   */
  linesRead?: Record<string, { by: string; at: string; key: string }>;
  calls: ApiCall[];
};
