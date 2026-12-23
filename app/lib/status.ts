/** Where a report stands after a person's decisions. No Node imports, so the browser can use it. */
import type { LabResult, Report, ResultStatus, UnusedPage } from "./types";

/** The status that counts: a person's change if there is one, else plain code's. */
export const effective = (r: LabResult): ResultStatus => r.override?.status ?? r.status;

/** Results from the current report (not from an earlier one). */
export const current = (rep: Pick<Report, "analysis">): LabResult[] => (rep.analysis?.results ?? []).filter((r) => r.role === "current");

export const criticals = (rep: Pick<Report, "analysis">): LabResult[] => current(rep).filter((r) => effective(r) === "critical");

/** Results plain code could not settle and no person has decided yet. */
export const undecided = (rep: Pick<Report, "analysis">): LabResult[] => current(rep).filter((r) => r.status === "look" && !r.override);

/** A letter may not be drafted while a result is Critical and nobody has recorded the call to the patient. */
export const letterBlocked = (rep: Pick<Report, "analysis" | "call">): boolean => criticals(rep).length > 0 && !rep.call;

/** A short key for the lines of one page, so a tick only counts for the lines the person saw. FNV-1a, no Node imports. */
export function linesKey(p: UnusedPage): string {
  let h = 0x811c9dc5;
  const s = `${p.page}\n${p.lines.map((l) => `${l.n}\t${l.text}`).join("\n")}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Pages with lines the app did not use that nobody has ticked as read (or whose lines changed since the tick). */
export function linesToRead(rep: Pick<Report, "analysis" | "linesRead">): number[] {
  return (rep.analysis?.unused ?? []).filter((p) => p.lines.length && rep.linesRead?.[String(p.page)]?.key !== linesKey(p)).map((p) => p.page);
}

/** What still stands between this report and approval, in plain words. Empty when it can be approved. */
export function approvalBlockers(rep: Pick<Report, "analysis" | "call" | "letter" | "read" | "linesRead">): string[] {
  const out: string[] = [];
  if (rep.read.status !== "done" || !rep.analysis) return ["The report has not been read yet."];
  if (!rep.analysis.unused) return ["Read the report again: this read is older than the list of lines the app did not use."];
  if (letterBlocked(rep)) out.push("Call the patient about the critical result first, and record the call.");
  const pages = linesToRead(rep);
  if (pages.length) out.push(`Read the lines the app did not use on page${pages.length === 1 ? "" : "s"} ${pages.join(", ")}, and tick each page.`);
  const open = undecided(rep);
  if (open.length) out.push(`Decide ${open.length} result${open.length === 1 ? "" : "s"} that need${open.length === 1 ? "s" : ""} a look (${open.map((r) => r.id).join(", ")}).`);
  if (!rep.letter && !letterBlocked(rep)) out.push("Draft the letter.");
  return out;
}

/** Worklist order: Critical first, then Needs a look, then the rest. */
export const STATUS_ORDER: ResultStatus[] = ["critical", "look", "not_ready", "high", "low", "abnormal", "normal"];
