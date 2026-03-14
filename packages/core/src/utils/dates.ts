/**
 * Date parsing helpers: convert natural-language and varied date formats
 * into the YYYY-MM-DD strings that beancount expects.
 */

import {
  format,
  parse,
  isValid,
  addDays,
  subDays,
  nextDay,
  previousDay,
} from "date-fns";

// ── Helpers ──────────────────────────────────────────────────────────────────

const DAY_NAMES: Record<string, Day> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ── Public API ───────────────────────────────────────────────────────────────

/** Return today's date as YYYY-MM-DD. */
export function today(): string {
  return formatDate(new Date());
}

/** Format a Date object as YYYY-MM-DD. */
export function formatDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Check whether `dateStr` is a valid YYYY-MM-DD date. */
export function isValidDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const parsed = parse(dateStr, "yyyy-MM-dd", new Date());
  return isValid(parsed) && formatDate(parsed) === dateStr;
}

/**
 * Parse a variety of date representations into YYYY-MM-DD.
 *
 * Supported inputs:
 *  - "today", "yesterday", "tomorrow"
 *  - "last monday", "next friday"  (basic relative day names)
 *  - "Jan 15", "January 15", "Jan 15 2025"
 *  - "1/15/2025", "01/15/2025"     (MM/DD/YYYY)
 *  - "2025-01-15"                  (pass-through)
 *
 * If nothing matches the input is returned trimmed (fail gracefully).
 */
export function parseDate(input: string): string {
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  const now = new Date();

  // ── Relative keywords ──────────────────────────────────────────────────
  if (lower === "today") return formatDate(now);
  if (lower === "yesterday") return formatDate(subDays(now, 1));
  if (lower === "tomorrow") return formatDate(addDays(now, 1));

  // ── "last <day>" / "next <day>" ────────────────────────────────────────
  const relMatch = lower.match(/^(last|next)\s+(\w+)$/);
  if (relMatch) {
    const [, direction, dayName] = relMatch;
    const dayIndex = DAY_NAMES[dayName!];
    if (dayIndex !== undefined) {
      const resolved =
        direction === "next"
          ? nextDay(now, dayIndex)
          : previousDay(now, dayIndex);
      return formatDate(resolved);
    }
  }

  // ── ISO pass-through ───────────────────────────────────────────────────
  if (ISO_DATE_RE.test(trimmed)) {
    const p = parse(trimmed, "yyyy-MM-dd", new Date());
    if (isValid(p)) return trimmed;
  }

  // ── MM/DD/YYYY ─────────────────────────────────────────────────────────
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const p = parse(trimmed, "M/d/yyyy", new Date());
    if (isValid(p)) return formatDate(p);
  }

  // ── Month name variants: "Jan 15", "January 15 2025" ──────────────────
  const monthDayYear = tryParseMonthFormats(trimmed, now);
  if (monthDayYear) return monthDayYear;

  // ── Fallback: return trimmed input ─────────────────────────────────────
  return trimmed;
}

// ── Internal ─────────────────────────────────────────────────────────────────

const MONTH_FORMATS_WITH_YEAR = [
  "MMM d yyyy",
  "MMMM d yyyy",
  "MMM d, yyyy",
  "MMMM d, yyyy",
];

const MONTH_FORMATS_NO_YEAR = ["MMM d", "MMMM d", "MMM d,", "MMMM d,"];

function tryParseMonthFormats(input: string, ref: Date): string | null {
  for (const fmt of MONTH_FORMATS_WITH_YEAR) {
    const p = parse(input, fmt, ref);
    if (isValid(p)) return formatDate(p);
  }
  for (const fmt of MONTH_FORMATS_NO_YEAR) {
    const p = parse(input, fmt, ref);
    if (isValid(p)) return formatDate(p);
  }
  return null;
}
