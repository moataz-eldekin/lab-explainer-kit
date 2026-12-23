/** Words the screens use. No Node imports, so the browser can use them. */
import type { PageFlagKind, ResultStatus } from "./types";

export const STATUS_WORDS: Record<ResultStatus, string> = {
  critical: "Critical",
  look: "Needs a look",
  not_ready: "Not ready",
  high: "High",
  low: "Low",
  abnormal: "Abnormal",
  normal: "In range",
};

/** One line on what each status means, for the screen. */
export const STATUS_HELP: Record<ResultStatus, string> = {
  critical: "The lab marked it critical, or it crossed a sample limit in config/critical.json. Call the patient first.",
  look: "Plain code could not settle it. A person decides.",
  not_ready: "Pending, cancelled, or the sample had a problem. No usable result yet.",
  high: "A number above the printed range.",
  low: "A number below the printed range.",
  abnormal: "A word result that is not the one the lab expects.",
  normal: "Inside the range printed on this report, with every word known. It does not mean nothing is wrong: read the lines the app did not use.",
};

export const FLAG_LABELS: Record<PageFlagKind, string> = {
  other_patient: "Another patient",
  maybe_other_patient: "Maybe another patient",
  other_patient_critical: "Critical value on a left-out page",
  missing_page: "Page may be missing",
  duplicate_page: "Repeated page",
  injection: "Text aimed at an AI",
  low_ocr: "Hard to read",
  no_results: "No results",
  unread_row: "Row the read missed",
};

export const TREND_WORDS = { up: "Up", down: "Down", same: "Same" } as const;
