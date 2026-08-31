// @vitest-environment node
//
// Property-based tests for the Schedule_Evaluator (pure core).
//
// This file consolidates Properties 1-4 for the Schedule_Evaluator. All
// properties exercise `evaluateSchedule` against the Working_Hours contract
// using fast-check. They run in the node environment because the core relies
// only on pure logic + the `Intl` API (no DOM).

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { evaluateSchedule } from "./schedule";

/** Seconds-of-day boundaries of Working_Hours: [09:00:00, 17:00:00). */
const WORK_START_SECONDS = 9 * 60 * 60; // 09:00:00 inclusive
const WORK_END_SECONDS = 17 * 60 * 60; // 17:00:00 exclusive
/** Total seconds in a day. */
const SECONDS_PER_DAY = 24 * 60 * 60;
/** Milliseconds in a day. */
const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** The timezone the evaluator is exercised against. */
const TIMEZONE = "UTC";
// A known Saturday at UTC midnight: 2000-01-01 was a Saturday.
const KNOWN_SATURDAY_UTC = Date.UTC(2000, 0, 1);

/**
 * Construct a UTC instant that maps to the given local calendar/time in the
 * "UTC" timezone, then shift the date forward until it lands on a weekday
 * (Mon–Fri). Because we evaluate against the "UTC" timezone, the UTC calendar
 * fields are exactly the local fields the evaluator observes.
 */
function weekdayInstantUtc(
  year: number,
  monthIndex: number,
  day: number,
  secondsOfDay: number,
): Date {
  const hour = Math.floor(secondsOfDay / 3600);
  const minute = Math.floor((secondsOfDay % 3600) / 60);
  const second = secondsOfDay % 60;

  let date = new Date(Date.UTC(year, monthIndex, day, hour, minute, second));

  // getUTCDay: 0 = Sunday, 6 = Saturday. Advance whole days (preserving the
  // time-of-day) until we land on Mon–Fri.
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) {
    date = new Date(date.getTime() + 24 * 60 * 60 * 1000);
  }
  return date;
}

/** UTC weekday index: 0 = Sunday ... 6 = Saturday. */
function isWeekend(utcDay: number): boolean {
  return utcDay === 0 || utcDay === 6;
}

/**
 * Build a UTC instant for the given calendar date and seconds-of-day.
 * Because the evaluator is exercised with timezone "UTC", the instant's UTC
 * wall-clock time equals the local time in the evaluated timezone.
 */
function utcInstant(
  year: number,
  month: number,
  day: number,
  secondsOfDay: number,
): Date {
  const hour = Math.floor(secondsOfDay / 3600);
  const minute = Math.floor((secondsOfDay % 3600) / 60);
  const second = secondsOfDay % 60;
  return new Date(Date.UTC(year, month, day, hour, minute, second));
}

/**
 * True when `tz` is a genuinely unresolvable timezone: constructing an
 * Intl.DateTimeFormat with it throws a RangeError. We use this to filter out
 * any generated string that Intl actually accepts (e.g. "UTC", "GMT", or a
 * randomly-generated valid zone name), keeping only strings that truly cannot
 * be resolved.
 */
function isUnresolvableTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return false;
  } catch (err) {
    return err instanceof RangeError;
  }
}

describe("evaluateSchedule - Property 1: weekday in-hours evaluates to IN_HOURS", () => {
  // Feature: should-you-be-working, Property 1: Weekday in-hours evaluates to IN_HOURS
  // Validates: Requirements 1.1, 1.2
  it("reports IN_HOURS for any weekday local time in [09:00:00, 17:00:00)", () => {
    fc.assert(
      fc.property(
        // A plausible calendar year range.
        fc.integer({ min: 2000, max: 2100 }),
        // Month index 0-11.
        fc.integer({ min: 0, max: 11 }),
        // Day of month 1-28 (valid for every month, avoids overflow).
        fc.integer({ min: 1, max: 28 }),
        // Seconds-of-day strictly within the in-hours window:
        // [09:00:00, 17:00:00) -> [32400, 61199].
        fc.integer({ min: WORK_START_SECONDS, max: WORK_END_SECONDS - 1 }),
        (year, monthIndex, day, secondsOfDay) => {
          const now = weekdayInstantUtc(year, monthIndex, day, secondsOfDay);
          const result = evaluateSchedule(now, "UTC");

          expect(result.timezoneUnresolved).toBe(false);
          expect(result.state).toBe("IN_HOURS");
        },
      ),
      { numRuns: 100 },
    );
  });

  it("reports IN_HOURS at the inclusive lower boundary 09:00:00", () => {
    // Boundary edge case: exactly 09:00:00 is IN_HOURS (inclusive start).
    const now = weekdayInstantUtc(2024, 0, 1, WORK_START_SECONDS); // 09:00:00
    const result = evaluateSchedule(now, "UTC");

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });

  it("reports IN_HOURS at the last in-hours second 16:59:59", () => {
    // Boundary edge case: 16:59:59 is the final in-hours second (17:00:00 is
    // exclusive, so this is still IN_HOURS).
    const now = weekdayInstantUtc(2024, 0, 1, WORK_END_SECONDS - 1); // 16:59:59
    const result = evaluateSchedule(now, "UTC");

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });
});

describe("Feature: should-you-be-working, Property 2: Weekday outside the window evaluates to OUT_OF_HOURS", () => {
  it("reports OUT_OF_HOURS for any weekday time before 09:00:00 or at/after 17:00:00", () => {
    fc.assert(
      fc.property(
        // A calendar date spanning several years so all weekdays are covered.
        fc.integer({ min: 2000, max: 2035 }), // year
        fc.integer({ min: 0, max: 11 }), // month (0-based)
        fc.integer({ min: 1, max: 28 }), // day (safe for every month)
        // A time-of-day outside the window: either [0, 09:00:00) or
        // [17:00:00, 24:00:00).
        fc.oneof(
          fc.integer({ min: 0, max: WORK_START_SECONDS - 1 }),
          fc.integer({ min: WORK_END_SECONDS, max: SECONDS_PER_DAY - 1 }),
        ),
        (year, month, day, secondsOfDay) => {
          // Only exercise weekdays; weekends are covered by Property 3.
          const utcDay = new Date(Date.UTC(year, month, day)).getUTCDay();
          fc.pre(!isWeekend(utcDay));

          const now = utcInstant(year, month, day, secondsOfDay);
          const result = evaluateSchedule(now, TIMEZONE);

          expect(result.state).toBe("OUT_OF_HOURS");
          expect(result.timezoneUnresolved).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("treats the 08:59:59 lower boundary as OUT_OF_HOURS on a weekday", () => {
    // 2024-01-01 is a Monday (weekday) in UTC.
    const eightFiftyNine = 8 * 3600 + 59 * 60 + 59; // 08:59:59
    const now = utcInstant(2024, 0, 1, eightFiftyNine);
    expect(new Date(Date.UTC(2024, 0, 1)).getUTCDay()).toBe(1); // Monday

    const result = evaluateSchedule(now, TIMEZONE);
    expect(result.state).toBe("OUT_OF_HOURS");
    expect(result.timezoneUnresolved).toBe(false);
  });

  it("treats the 17:00:00 upper boundary (exclusive) as OUT_OF_HOURS on a weekday", () => {
    // 2024-01-01 is a Monday (weekday) in UTC.
    const now = utcInstant(2024, 0, 1, WORK_END_SECONDS); // 17:00:00
    expect(new Date(Date.UTC(2024, 0, 1)).getUTCDay()).toBe(1); // Monday

    const result = evaluateSchedule(now, TIMEZONE);
    expect(result.state).toBe("OUT_OF_HOURS");
    expect(result.timezoneUnresolved).toBe(false);
  });
});

describe("Schedule_Evaluator - Property 3: Weekends always evaluate to OUT_OF_HOURS", () => {
  it("reports OUT_OF_HOURS for any Saturday/Sunday and any local time-of-day (UTC)", () => {
    // Construct a guaranteed-weekend instant without filtering: start from a
    // known Saturday (UTC midnight), advance a random whole number of weeks,
    // add 0 or 1 days to land on Saturday or Sunday, then add any time-of-day
    // in [00:00:00, 24:00:00). Evaluating in "UTC" means the local
    // weekday/time equals the UTC weekday/time, so every such instant must
    // report OUT_OF_HOURS regardless of the time-of-day.
    fc.assert(
      fc.property(
        fc.integer({ min: -1500, max: 5000 }), // whole-week offset from the anchor
        fc.integer({ min: 0, max: 1 }), // 0 -> Saturday, 1 -> Sunday
        fc.integer({ min: 0, max: 24 * 60 * 60 - 1 }), // seconds-of-day
        (weekOffset, weekendDay, secondsOfDay) => {
          const ms =
            KNOWN_SATURDAY_UTC +
            weekOffset * 7 * MS_PER_DAY +
            weekendDay * MS_PER_DAY +
            secondsOfDay * 1000;
          const instant = new Date(ms);

          // Sanity: the constructed instant is genuinely a weekend in UTC.
          const utcWeekday = instant.getUTCDay(); // 0 = Sun, 6 = Sat
          expect(utcWeekday === 0 || utcWeekday === 6).toBe(true);

          const result = evaluateSchedule(instant, "UTC");
          expect(result.state).toBe("OUT_OF_HOURS");
          expect(result.timezoneUnresolved).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("Feature: should-you-be-working, Property 4: Unresolvable timezone yields OUT_OF_HOURS with indication", () => {
  it("returns OUT_OF_HOURS with timezoneUnresolved=true for any non-resolvable timezone and any instant", () => {
    // Explicit near-miss / garbage examples that must be exercised.
    const explicitBadZones = [
      "",
      "Not/AZone",
      "America/Nowhere",
      "XYZ",
      "12345",
      "Europe/Atlantis",
      "Mars/Olympus_Mons",
      "   ",
      "america/new_york", // wrong casing is not accepted by Intl
    ];

    const timezoneArb = fc
      .oneof(
        // Arbitrary garbage strings.
        fc.string(),
        // "Region/City"-shaped near-misses built from arbitrary segments.
        fc
          .tuple(fc.string(), fc.string())
          .map(([a, b]) => `${a}/${b}`),
        // Explicit known-bad examples.
        fc.constantFrom(...explicitBadZones),
      )
      // Keep only strings Intl genuinely cannot resolve; discard any the
      // engine happens to accept so the property targets the failure path.
      .filter(isUnresolvableTimezone);

    // Arbitrary instants across a wide range of epoch milliseconds.
    const instantArb = fc
      .integer({ min: -8_640_000_000_000, max: 8_640_000_000_000 })
      .map((ms) => new Date(ms));

    fc.assert(
      fc.property(timezoneArb, instantArb, (timezone, now) => {
        const result = evaluateSchedule(now, timezone);
        expect(result.state).toBe("OUT_OF_HOURS");
        expect(result.timezoneUnresolved).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
