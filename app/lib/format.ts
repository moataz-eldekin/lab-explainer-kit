import { letterBlocked } from "./status";
import type { Report } from "./types";

// Stored times (calls, ticks, approvals) are shown with <LocalTime> in components/LocalDay.tsx, never formatted here: the
// server's time zone and the browser's differ, and React would report a hydration error.

/** "2026-08-14" -> "Aug 14, 2026" (no time zone shift). */
export function formatDay(day: string): string {
  const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return day;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** "2026-08-14" -> "August 14, 2026". */
export function longDay(day: string): string {
  const m = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return day;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export type ReportStatus = "new" | "working" | "call" | "review" | "approved" | "error";

export function reportStatus(c: Pick<Report, "read" | "approved" | "analysis" | "call">): ReportStatus {
  if (c.read.status === "running") return "working";
  if (c.read.status === "error") return "error";
  if (c.read.status !== "done") return "new";
  if (c.approved) return "approved";
  return letterBlocked(c) ? "call" : "review";
}

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  new: "Not read yet",
  working: "Reading",
  call: "Call the patient first",
  review: "Ready to review",
  approved: "Approved",
  error: "Needs attention",
};
