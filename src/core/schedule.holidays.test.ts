// @vitest-environment node
//
// Unit tests for UK bank-holiday awareness in the Schedule_Evaluator (pure
// core) and the isUkTimezone predicate.
//
// These run in the node environment because the core relies only on pure
// logic + the `Intl` API (no DOM). Holiday dates are passed IN as a set of
// local "YYYY-MM-DD" calendar dates; the core never fetches or derives them.

import { describe, it, expect } from "vitest";

import { evaluateSchedule } from "./schedule";
import { isUkTimezone } from "./ukTimezone";

describe("evaluateSchedule - UK bank-holiday awareness", () => {
  it("treats a UK bank holiday as OUT_OF_HOURS even during weekday work hours", () => {
    // 2024-12-25 (Christmas Day) is a Wednesday. 12:00 UTC == 12:00 London in
    // winter, squarely inside [09:00:00, 17:00:00) on a weekday. With the date
    // in the holiday set and a UK zone, it must report OUT_OF_HOURS.
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));
    const holidays = new Set(["2024-12-25"]);

    const result = evaluateSchedule(now, "Europe/London", holidays);

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("OUT_OF_HOURS");
  });

  it("ignores the holiday set for non-UK timezones", () => {
    // Paris is UTC+1 in winter, so 10:00 UTC == 11:00 Paris on Wed 25 Dec —
    // inside work hours. Since Europe/Paris is not a UK zone, the holiday set
    // is ignored and normal rules apply -> IN_HOURS.
    const now = new Date(Date.UTC(2024, 11, 25, 10, 0, 0));
    const holidays = new Set(["2024-12-25"]);

    const result = evaluateSchedule(now, "Europe/Paris", holidays);

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });

  it("reports IN_HOURS for a UK weekday that is not in the holiday set", () => {
    // Tue 24 Dec 2024 is not a bank holiday. 12:00 UTC == 12:00 London.
    const now = new Date(Date.UTC(2024, 11, 24, 12, 0, 0));
    const holidays = new Set(["2024-12-25"]);

    const result = evaluateSchedule(now, "Europe/London", holidays);

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });

  it("preserves original behavior when the holidays argument is omitted", () => {
    // Same Christmas instant, but with no holiday set supplied. The evaluator
    // must fall back to the plain weekday/time rules -> IN_HOURS (Wednesday,
    // 12:00 London).
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));

    const result = evaluateSchedule(now, "Europe/London");

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });

  it("ignores an empty holiday set", () => {
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));

    const result = evaluateSchedule(now, "Europe/London", new Set());

    expect(result.timezoneUnresolved).toBe(false);
    expect(result.state).toBe("IN_HOURS");
  });
});

describe("isUkTimezone", () => {
  it("returns true for UK zones and legacy aliases", () => {
    expect(isUkTimezone("Europe/London")).toBe(true);
    expect(isUkTimezone("europe/london")).toBe(true);
    expect(isUkTimezone("  Europe/London  ")).toBe(true);
    expect(isUkTimezone("GB")).toBe(true);
    expect(isUkTimezone("GB-Eire")).toBe(true);
    expect(isUkTimezone("Europe/Jersey")).toBe(true);
  });

  it("returns false for non-UK zones and empty input", () => {
    expect(isUkTimezone("America/New_York")).toBe(false);
    expect(isUkTimezone("")).toBe(false);
    expect(isUkTimezone("Europe/Paris")).toBe(false);
  });
});
