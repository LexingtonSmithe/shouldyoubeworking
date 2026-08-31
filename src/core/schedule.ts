/**
 * Schedule_Evaluator (pure core).
 *
 * Maps an instant + timezone to a working-hours state. Working_Hours is the
 * interval [09:00:00, 17:00:00) on Monday–Friday, evaluated in the given
 * timezone. The only environmental dependency is the `Intl` API; the current
 * instant is injected as `now`, keeping the function pure and testable.
 */

import type { EvaluationResult } from "./types";
import { isUkTimezone } from "./ukTimezone";

/** Start of Working_Hours in seconds-of-day (09:00:00 inclusive). */
const WORK_START_SECONDS = 9 * 60 * 60;
/** End of Working_Hours in seconds-of-day (17:00:00 exclusive). */
const WORK_END_SECONDS = 17 * 60 * 60;

/** Weekday abbreviations that fall on the weekend. */
const WEEKEND_DAYS = new Set(["Sat", "Sun"]);

/**
 * Evaluate whether `now`, interpreted in `timezone`, falls within Working_Hours.
 *
 * Working_Hours = [09:00:00, 17:00:00) on Mon–Fri, in the given timezone
 * (Requirements 1.1, 1.2, 1.3). Weekends always report OUT_OF_HOURS
 * (Requirement 1.4). If `timezone` cannot be resolved, returns OUT_OF_HOURS
 * with `timezoneUnresolved = true` (Requirement 1.5).
 *
 * UK bank-holiday awareness: when `holidays` is supplied and non-empty, the
 * `timezone` is a UK zone (see {@link isUkTimezone}), and the local calendar
 * date (in `timezone`, "YYYY-MM-DD") is present in the set, the day is treated
 * exactly like a weekend and reports OUT_OF_HOURS regardless of the time of
 * day. Holidays are ignored for non-UK zones. The holiday dates are passed in
 * so the core stays pure — it never fetches or derives them itself. Omitting
 * `holidays` preserves the original two-argument behavior exactly.
 */
export function evaluateSchedule(
  now: Date,
  timezone: string,
  holidays?: ReadonlySet<string>,
): EvaluationResult {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);
  } catch (err) {
    // Browsers throw RangeError for an unknown/invalid timeZone.
    if (err instanceof RangeError) {
      return { state: "OUT_OF_HOURS", timezoneUnresolved: true };
    }
    throw err;
  }

  // Holiday check (UK zones only): a bank holiday is a full day off, so it
  // short-circuits regardless of time-of-day, just like a weekend. Only
  // considered when a non-empty holiday set is supplied.
  if (holidays && holidays.size > 0 && isUkTimezone(timezone)) {
    const year = getPart(parts, "year");
    const month = getPart(parts, "month");
    const day = getPart(parts, "day");
    const localDate = `${year}-${month}-${day}`;
    if (holidays.has(localDate)) {
      return { state: "OUT_OF_HOURS", timezoneUnresolved: false };
    }
  }

  const weekday = getPart(parts, "weekday");
  // Weekends are always OUT_OF_HOURS regardless of time (Requirement 1.4).
  if (WEEKEND_DAYS.has(weekday)) {
    return { state: "OUT_OF_HOURS", timezoneUnresolved: false };
  }

  // `hour: "2-digit"` with hour12:false can yield "24" at midnight in some
  // engines; normalize it to 0.
  const hour = normalizeHour(getPart(parts, "hour"));
  const minute = Number(getPart(parts, "minute"));
  const second = Number(getPart(parts, "second"));

  const secondsOfDay = hour * 60 * 60 + minute * 60 + second;

  const inHours =
    secondsOfDay >= WORK_START_SECONDS && secondsOfDay < WORK_END_SECONDS;

  return {
    state: inHours ? "IN_HOURS" : "OUT_OF_HOURS",
    timezoneUnresolved: false,
  };
}

/** Extract the string value of a named formatToParts part. */
function getPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  const part = parts.find((p) => p.type === type);
  return part ? part.value : "";
}

/** Parse an hour part, normalizing the midnight "24" edge case to 0. */
function normalizeHour(value: string): number {
  const hour = Number(value);
  return hour === 24 ? 0 : hour;
}
