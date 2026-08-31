/**
 * Timestamp formatting (pure core).
 *
 * Renders the human-readable timestamp line shown above the question as an
 * ordered list of styled segments (bold time/day, underlined bank-holiday
 * clause) so the render layer can turn them into DOM. Depends only on the
 * `Intl` API (no DOM/window) and is total: it never throws.
 *
 * Also exposes {@link isBankHolidayOn}, a pure helper that decides whether the
 * local calendar day is a UK bank holiday, mirroring how the Schedule_Evaluator
 * derives the local date so the holiday clause stays consistent with the
 * OUT_OF_HOURS decision.
 */

import { isUkTimezone } from "./ukTimezone";

/** A styled run of text in the timestamp line. */
export interface TimestampSegment {
  text: string;
  /** Optional emphasis the renderer applies (bold time/day, underlined holiday). */
  style?: "bold" | "underline";
}

/**
 * Build the timestamp line as an ordered list of styled segments, evaluated in
 * `timezone`. Example (not a holiday):
 *   "The time is " | 14:30 (bold) | " on a " | Monday (bold) | ". So."
 * Example (bank holiday):
 *   "The time is " | 20:06 (bold) | " on a " | Monday (bold) | ", which is a "
 *   | "BANK HOLIDAY" (underline) | ". So."
 * If the timezone cannot be resolved, returns a single fallback segment:
 *   [{ text: "The time is unknown. So." }]
 * Pure; never throws.
 *
 * @param now The instant to render.
 * @param timezone The IANA timezone to evaluate in.
 * @param isBankHoliday Whether the current local day is a UK bank holiday
 *   (the controller computes this via isBankHolidayOn); defaults to false.
 */
export function formatTimestamp(
  now: Date,
  timezone: string,
  isBankHoliday = false,
): TimestampSegment[] {
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
    let hour = parts.find((p) => p.type === "hour")?.value ?? "";
    const minute = parts.find((p) => p.type === "minute")?.value ?? "";

    // Some engines render midnight as "24"; normalize to "00".
    if (hour === "24") {
      hour = "00";
    }

    const segments: TimestampSegment[] = [
      { text: "The time is " },
      { text: `${hour}:${minute}`, style: "bold" },
      { text: " on a " },
      { text: weekday, style: "bold" },
    ];

    if (isBankHoliday) {
      segments.push(
        { text: ", which is a " },
        { text: "bank holiday", style: "underline" },
        { text: ". So." },
      );
    } else {
      segments.push({ text: ". So." });
    }

    return segments;
  } catch {
    return [{ text: "The time is unknown. So." }];
  }
}

/**
 * True when the local calendar date of `now` in `timezone` is a UK bank
 * holiday: `timezone` is a UK zone (isUkTimezone) AND the local "YYYY-MM-DD"
 * date is a member of `holidays`. Pure; never throws; returns false on an
 * unresolvable timezone or when holidays is empty/undefined.
 *
 * Mirrors {@link evaluateSchedule}'s date derivation (en-US, 2-digit
 * month/day, 4-digit year) so the holiday clause is consistent with the
 * OUT_OF_HOURS decision.
 */
export function isBankHolidayOn(
  now: Date,
  timezone: string,
  holidays: ReadonlySet<string> | undefined,
): boolean {
  if (!holidays || holidays.size === 0) {
    return false;
  }
  if (!isUkTimezone(timezone)) {
    return false;
  }
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const year = parts.find((p) => p.type === "year")?.value ?? "";
    const month = parts.find((p) => p.type === "month")?.value ?? "";
    const day = parts.find((p) => p.type === "day")?.value ?? "";
    const localDate = `${year}-${month}-${day}`;
    return holidays.has(localDate);
  } catch {
    return false;
  }
}
