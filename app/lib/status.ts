/** Where a report stands after a person's decisions. No Node imports, so the browser can use it. */
import { rangeFit } from "./fit";
import type { CallRecord, LabResult, Report, ResultStatus, UnusedPage } from "./types";

/** The status that counts: a person's change if there is one, else plain code's. */
export const effective = (r: LabResult): ResultStatus => r.override?.status ?? r.status;

/** Results from the current report (not from an earlier one). */
export const current = (rep: Pick<Report, "analysis">): LabResult[] => (rep.analysis?.results ?? []).filter((r) => r.role === "current");

export const criticals = (rep: Pick<Report, "analysis">): LabResult[] => current(rep).filter((r) => effective(r) === "critical");

/** Results plain code could not settle and no person has decided yet. */
export const undecided = (rep: Pick<Report, "analysis">): LabResult[] => current(rep).filter((r) => r.status === "look" && !r.override);

/** One result across reads: its page, test and value. A call covers results by this key. */
export const resultKey = (r: Pick<LabResult, "page" | "test" | "value">): string => `${r.page}|${r.test}|${r.value ?? ""}`;

/** Was the patient called about this result? Only when a recorded call lists it. */
export const called = (rep: Pick<Report, "call">, r: LabResult): boolean => Boolean(rep.call?.covers?.includes(resultKey(r)));

/** Critical results that no recorded call covers. */
export const uncalled = (rep: Pick<Report, "analysis" | "call">): LabResult[] => criticals(rep).filter((r) => !called(rep, r));

/** A letter may not be drafted, printed or approved while a Critical result has no recorded call that covers it. */
export const letterBlocked = (rep: Pick<Report, "analysis" | "call">): boolean => uncalled(rep).length > 0;

/**
 * The facts a letter is written from: every current result's status (with a person's change) and value, and which results
 * a call covers. A letter drafted from other facts is thrown away.
 */
export function factsKey(rep: Pick<Report, "analysis" | "call">): string {
  const s = current(rep)
    .map((r) => `${r.id}\t${resultKey(r)}\t${effective(r)}\t${called(rep, r) ? 1 : 0}`)
    .join("\n");
  return fnv(s);
}

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** A short key for the lines of one page, so a tick only counts for the lines the person saw. FNV-1a, no Node imports. */
export function linesKey(p: UnusedPage): string {
  return fnv(`${p.page}\n${p.leftOut ? `left out: ${p.leftOut}\n` : ""}${p.lines.map((l) => `${l.n}\t${l.text}`).join("\n")}`);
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
  const notCalled = uncalled(rep);
  if (notCalled.length)
    out.push(
      `${notCalled.map((r) => r.id).join(", ")} ${notCalled.length === 1 ? "is" : "are"} critical and need${notCalled.length === 1 ? "s" : ""} a recorded call that covers ${notCalled.length === 1 ? "it" : "them"}. Call the patient, then record the call.`,
    );
  const unread = linesToRead(rep);
  const left = new Set((rep.analysis.unused ?? []).filter((p) => p.leftOut).map((p) => p.page));
  const pages = unread.filter((n) => !left.has(n));
  const leftPages = unread.filter((n) => left.has(n));
  if (leftPages.length) out.push(`Look at the page${leftPages.length === 1 ? "" : "s"} the app left out (${leftPages.join(", ")}), and tick each one.`);
  if (pages.length) out.push(`Read the lines the app did not use on page${pages.length === 1 ? "" : "s"} ${pages.join(", ")}, and tick each page.`);
  const open = undecided(rep);
  if (open.length) out.push(`Decide ${open.length} result${open.length === 1 ? "" : "s"} that need${open.length === 1 ? "s" : ""} a look (${open.map((r) => r.id).join(", ")}).`);
  if (!rep.letter && !letterBlocked(rep)) out.push("Draft the letter.");
  if (rep.letter && rep.letter.facts && rep.letter.facts !== factsKey(rep)) out.push("Draft the letter again: a status changed since it was drafted.");
  return out;
}

/** The letter is being drafted now (started less than 10 minutes ago). Statuses stay as they are meanwhile. */
export const letterRunning = (rep: Pick<Report, "letterStep">): boolean =>
  rep.letterStep.status === "running" && Boolean(rep.letterStep.startedAt) && Date.now() - new Date(rep.letterStep.startedAt!).getTime() < 10 * 60 * 1000;

/** A read is running: statuses and calls wait until it is saved, so nothing a person does meanwhile is lost. */
export const readRunning = (rep: Pick<Report, "read">): boolean =>
  rep.read.status === "running" && Boolean(rep.read.startedAt) && Date.now() - new Date(rep.read.startedAt!).getTime() < 10 * 60 * 1000;

/** The first recorded call that covered this result, if any: the current call or an earlier one. */
export const callFor = (rep: Pick<Report, "call" | "earlierCalls">, r: LabResult): CallRecord | undefined =>
  [...(rep.earlierCalls ?? []), ...(rep.call ? [rep.call] : [])].find((k) => k.covers?.includes(resultKey(r)));

/** The Critical results' keys, sorted: what a person saw on the screen when they recorded a call. */
export const criticalKeys = (rep: Pick<Report, "analysis">): string[] => criticals(rep).map(resultKey).sort();

/** In range is never offered for a value outside the printed range: the letter would say something the numbers do not. */
export function inRangeRefusal(r: LabResult, to: ResultStatus): string | null {
  const f = rangeFit(r);
  if (to !== "normal" || (f !== "above" && f !== "below")) return null;
  return `${r.test} ${r.value ?? ""} is ${f} the printed range (${r.range}), so it cannot be In range. Choose High, Low or Abnormal.`;
}

/** The shortest reason that lowers a Critical past a limit or a lab flag without a recorded call. */
export const STRONG_REASON = 20;

/**
 * May a person change this Critical result to another status? A Critical from words or a code only ("CRITICAL" in a
 * comment, a trailing "C") may be lowered with any reason. One from a lab flag or a crossed limit may be lowered only once
 * a recorded call covers it, or with a typed reason of 20 characters or more. Every such change goes in the audit log.
 * Returns the refusal in plain words, or null.
 */
export function lowerCriticalRefusal(rep: Pick<Report, "call">, r: LabResult, to: ResultStatus, reason: string): string | null {
  if (r.status !== "critical" || to === "critical") return null;
  if (r.criticalBy === "words") return null;
  if (called(rep, r)) return null;
  if (reason.trim().length >= STRONG_REASON) return null;
  return `This result is critical by ${r.criticalBy === "limit" ? "a limit" : "the lab's flag"}. It needs a recorded call that covers it, or give a full reason (at least ${STRONG_REASON} characters). The reason is kept in the audit log.`;
}

/** Worklist order: Critical first, then Needs a look, then the rest. */
export const STATUS_ORDER: ResultStatus[] = ["critical", "look", "not_ready", "high", "low", "abnormal", "normal"];
