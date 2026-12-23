/**
 * Where a value sits against the range printed on the report, from the numbers alone. Plain code. Every sentence in the
 * letter, the print view, the copy text and the care team's lines that mentions a range is checked against this.
 */
import { compareWord, parseRange, type Who } from "./labs";
import type { LabResult } from "./types";

export type Fit = "inside" | "above" | "below" | "none" | "unknown";

/** "none": no range is printed. "unknown": a range is printed, but the numbers alone cannot place the value against it. */
export function rangeFit(r: Pick<LabResult, "range" | "parsed" | "unit" | "rangeUnit">, who: Who = {}): Fit {
  const raw = (r.range ?? "").trim();
  if (!raw || /^(?:n\/?a|none|none printed|-+|not established)$/i.test(raw)) return "none";
  if (r.rangeUnit && r.unit && r.rangeUnit.toLowerCase() !== r.unit.toLowerCase()) return "unknown";
  const rg = parseRange(raw, who);
  // A word range ("Negative"): a word plain code reads as the same is inside it. Any other word is not placed by plain code.
  if (rg.kind === "words") return r.parsed.kind === "word" && compareWord(r.parsed, rg) === "inside" ? "inside" : "unknown";
  if (rg.kind !== "interval" || r.parsed.kind !== "number") return "unknown";
  const v = r.parsed.value;
  const belowLow = (x: number) => rg.low !== null && (x < rg.low || (x === rg.low && !rg.lowIncl));
  const aboveHigh = (x: number) => rg.high !== null && (x > rg.high || (x === rg.high && !rg.highIncl));
  if (r.parsed.op === "=") return belowLow(v) ? "below" : aboveHigh(v) ? "above" : "inside";
  // "<0.5" or ">90": only a side the comparator settles.
  if (r.parsed.op === "<" || r.parsed.op === "<=") {
    if (rg.low !== null && v <= rg.low) return "below";
    return rg.low === null && rg.high !== null && v <= rg.high ? "inside" : "unknown";
  }
  if (rg.high !== null && v >= rg.high) return "above";
  return rg.high === null && rg.low !== null && v >= rg.low ? "inside" : "unknown";
}

/**
 * The side a sentence may claim. A status plain code set from the numbers (no person's change) stands for the side when
 * the numbers alone are unclear: plain code read the range with the patient's sex and age. A person's change never does.
 */
export function claimFit(r: LabResult): Fit {
  const f = rangeFit(r);
  if (f !== "unknown" || r.override) return f;
  return r.status === "normal" ? "inside" : r.status === "high" ? "above" : r.status === "low" ? "below" : "unknown";
}

/**
 * The numbers show the side this status claims: High above the range, Low below it, Abnormal outside it (or, with no
 * person's change, a word result plain code judged). A status a person set that the numbers do not show is worded as the
 * person's decision ("Your care team marked this result ..."), never as a claim about the range.
 */
export function sideShown(r: LabResult, st: string): boolean {
  const f = claimFit(r);
  if (st === "high") return f === "above";
  if (st === "low") return f === "below";
  if (st === "abnormal") return f === "above" || f === "below" || (!r.override && f !== "inside");
  if (st === "normal") return f === "inside";
  return true;
}

/** Words for a status set by a person when no range is printed: no sentence about a range, only the stored decision. */
export const NO_RANGE = "No range is printed on your report.";
