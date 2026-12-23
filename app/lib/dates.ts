/** Date helpers shared by the server and the browser. All dates are YYYY-MM-DD, in UTC. */

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const valid = (y: number, m: number, d: number) => {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  return new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso ? iso : null;
};

/** A date as printed ("03/02/2026", "3/2/26", "2026-03-02", "Mar 2, 2026", "2 March 2026") to YYYY-MM-DD, or null. US order for slashes. */
export function parseDate(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/);
  // A two-digit year is this century unless that is more than a year ahead: "05/04/70" is 1970.
  if (m) return valid(m[3].length === 2 ? (2000 + +m[3] > new Date().getFullYear() + 1 ? 1900 : 2000) + +m[3] : +m[3], +m[1], +m[2]);
  m = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (m && MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) >= 0) return valid(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = t.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);
  if (m && MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) >= 0) return valid(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  return null;
}

/** Every date a printed date can be: month first and, when it can be, day first ("04/05/1970" is 5 April or 4 May). */
export function dateReadings(raw: string): string[] {
  const out = new Set<string>();
  const first = parseDate(raw);
  if (first) out.add(first);
  const m = raw.trim().match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/);
  if (m) {
    const swapped = parseDate(`${m[2]}/${m[1]}/${m[3]}`);
    if (swapped) out.add(swapped);
  }
  return [...out];
}

/** The ways a page can print a YYYY-MM-DD date. */
export function dateForms(iso: string): string[] {
  const [y, m, d] = iso.split("-");
  const mm = String(+m);
  const dd = String(+d);
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const name = names[+m - 1];
  return [
    iso,
    `${m}/${d}/${y}`,
    `${mm}/${dd}/${y}`,
    `${m}/${d}/${y.slice(2)}`,
    `${mm}/${dd}/${y.slice(2)}`,
    `${m}-${d}-${y}`,
    `${name} ${dd}, ${y}`,
    `${name.slice(0, 3)} ${dd}, ${y}`,
    `${dd} ${name} ${y}`,
    `${dd} ${name.slice(0, 3)} ${y}`,
    `${m}.${d}.${y}`,
  ];
}

/** The date is printed on the page in some form. */
export function dateOnPage(iso: string, text: string): boolean {
  const t = text.toLowerCase().replace(/\s+/g, " ");
  return dateForms(iso).some((f) => t.includes(f.toLowerCase()));
}

/** Whole years from a date of birth to a day. */
export function ageOn(dob: string, day: string): number {
  const [y1, m1, d1] = dob.split("-").map(Number);
  const [y2, m2, d2] = day.split("-").map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}
