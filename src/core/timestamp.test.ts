// @vitest-environment node
//
// Tests for timestamp formatting (pure core). Runs in the node environment
// because the logic relies only on the `Intl` API (no DOM). Covers known
// instants across timezones, the midnight edge, the bank-holiday clause, the
// unresolvable-timezone fallback, the isBankHolidayOn helper, and a fast-check
// totality property. Assertions use the structured segment model.

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { formatTimestamp, isBankHolidayOn, type TimestampSegment } from "./timestamp";

/** Flatten segments to their concatenated plain text. */
const plain = (segs: TimestampSegment[]): string => segs.map((s) => s.text).join("");

describe("formatTimestamp - known instants", () => {
  it("formats a known instant in UTC with bold time and day", () => {
    // 2024-01-03 14:30 UTC is a Wednesday.
    const now = new Date(Date.UTC(2024, 0, 3, 14, 30, 0));
    const segs = formatTimestamp(now, "UTC");
    expect(plain(segs)).toBe("The time is 14:30 on a Wednesday. So.");
    expect(segs).toContainEqual({ text: "14:30", style: "bold" });
    expect(segs).toContainEqual({ text: "Wednesday", style: "bold" });
  });

  it("applies the timezone offset to time and weekday", () => {
    // 2024-01-03 23:30 UTC -> Asia/Tokyo (UTC+9) is 08:30 on Thursday.
    const now = new Date(Date.UTC(2024, 0, 3, 23, 30, 0));
    const segs = formatTimestamp(now, "Asia/Tokyo");
    expect(plain(segs)).toBe("The time is 08:30 on a Thursday. So.");
    expect(segs).toContainEqual({ text: "08:30", style: "bold" });
    expect(segs).toContainEqual({ text: "Thursday", style: "bold" });
  });

  it("renders midnight as 00:00", () => {
    // 2024-01-01 00:00 UTC is a Monday.
    const now = new Date(Date.UTC(2024, 0, 1, 0, 0, 0));
    const segs = formatTimestamp(now, "UTC");
    expect(plain(segs)).toBe("The time is 00:00 on a Monday. So.");
  });

  it("adds an underlined BANK HOLIDAY clause when the day is a bank holiday", () => {
    // 2024-12-25 is a Wednesday; 20:06 UTC == 20:06 London in winter.
    const now = new Date(Date.UTC(2024, 11, 25, 20, 6, 0));
    const segs = formatTimestamp(now, "Europe/London", true);
    expect(plain(segs)).toBe(
      "The time is 20:06 on a Wednesday, which is a bank holiday. So.",
    );
    expect(segs).toContainEqual({ text: "bank holiday", style: "underline" });
    expect(segs).toContainEqual({ text: "20:06", style: "bold" });
    expect(segs).toContainEqual({ text: "Wednesday", style: "bold" });
  });

  it("returns the fallback for an unresolvable timezone", () => {
    const segs = formatTimestamp(new Date(), "Not/AZone");
    expect(segs).toHaveLength(1);
    expect(segs[0].style).toBeUndefined();
    expect(plain(segs)).toBe("The time is unknown. So.");
  });

  it("returns only the fallback even when isBankHoliday is true", () => {
    const segs = formatTimestamp(new Date(), "Not/AZone", true);
    expect(segs).toHaveLength(1);
    expect(segs[0].style).toBeUndefined();
    expect(plain(segs)).toBe("The time is unknown. So.");
  });
});

describe("isBankHolidayOn", () => {
  it("returns true for a UK zone whose local date is in the set", () => {
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));
    expect(isBankHolidayOn(now, "Europe/London", new Set(["2024-12-25"]))).toBe(true);
  });

  it("returns false for a non-UK zone even if the date is in the set", () => {
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));
    expect(isBankHolidayOn(now, "Europe/Paris", new Set(["2024-12-25"]))).toBe(false);
  });

  it("returns false for empty or undefined holidays", () => {
    const now = new Date(Date.UTC(2024, 11, 25, 12, 0, 0));
    expect(isBankHolidayOn(now, "Europe/London", new Set())).toBe(false);
    expect(isBankHolidayOn(now, "Europe/London", undefined)).toBe(false);
  });

  it("returns false for a UK zone whose local date is not in the set", () => {
    const now = new Date(Date.UTC(2024, 11, 24, 12, 0, 0));
    expect(isBankHolidayOn(now, "Europe/London", new Set(["2024-12-25"]))).toBe(false);
  });
});

describe("formatTimestamp - totality (property)", () => {
  it("always returns a bounded segment list and never throws for any timezone/date", () => {
    fc.assert(
      fc.property(fc.string(), fc.date(), fc.boolean(), (timezone, now, isBankHoliday) => {
        const segs = formatTimestamp(now, timezone, isBankHoliday);
        expect(Array.isArray(segs)).toBe(true);
        expect(segs.length).toBeGreaterThan(0);
        const text = plain(segs);
        expect(text.startsWith("The time is ")).toBe(true);
        expect(text.endsWith(". So.")).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
