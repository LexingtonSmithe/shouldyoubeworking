// @vitest-environment node
//
// Property-based tests for preference resolution (pure core).
//
// These tests exercise `resolvePreferences` against the totality and
// precedence contract from the design using fast-check. They run in the node
// environment because the core relies only on pure logic + the `Intl` API
// (no DOM).

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { resolvePreferences } from "./preferences";

/**
 * Realistic IANA timezone validator matching the TimezoneProvider contract in
 * the design: attempt to construct an `Intl.DateTimeFormat` with the zone and
 * treat a throw (e.g. RangeError) as invalid.
 */
function isValidTimezone(tz: string): boolean {
  try {
    // eslint-disable-next-line no-new
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const VALID_ZONES = ["America/New_York", "Europe/London", "UTC", "Asia/Tokyo", "Australia/Sydney"];

/** Arbitrary raw stored value: null, or a record with optional/arbitrary fields. */
const rawArbitrary = fc.oneof(
  fc.constant(null),
  fc.record(
    {
      timezone: fc.oneof(
        fc.constantFrom(...VALID_ZONES), // valid stored timezone
        fc.string(), // arbitrary / garbage / empty string
        fc.constantFrom("Not/AZone", "", "utc", "America/Nowhere"), // near-miss / invalid
        fc.anything(), // wrong types (numbers, objects, booleans, ...)
      ),
      theme: fc.oneof(
        fc.constantFrom("light", "dark"), // valid stored theme
        fc.string(), // arbitrary / garbage
        fc.constantFrom("LIGHT", "Dark", "blue", ""), // near-miss / invalid
        fc.anything(), // wrong types
      ),
    },
    { requiredKeys: [] }, // fields may be missing entirely
  ),
) as fc.Arbitrary<Record<string, unknown> | null>;

/** Arbitrary browser timezone: absent (null), valid zone, or garbage string. */
const browserTimezoneArbitrary = fc.oneof(
  fc.constant(null),
  fc.constantFrom(...VALID_ZONES),
  fc.string(),
  fc.constantFrom("Not/AZone", "", "garbage"),
) as fc.Arbitrary<string | null>;

describe("resolvePreferences (Property 9)", () => {
  // Feature: should-you-be-working, Property 9: Preference resolution is total and respects precedence
  // Validates: Requirements 5.5, 5.6, 6.4, 7.4, 7.5, 7.6, 7.7
  it("is total and respects precedence for any raw/browser input", () => {
    fc.assert(
      fc.property(rawArbitrary, browserTimezoneArbitrary, (raw, browserTimezone) => {
        // Never throws.
        const result = resolvePreferences(raw, browserTimezone, isValidTimezone);

        // Output shape: theme is a supported theme; timezone is a valid IANA name.
        expect(result.theme === "light" || result.theme === "dark").toBe(true);
        expect(typeof result.timezone).toBe("string");
        expect(isValidTimezone(result.timezone)).toBe(true);

        // Timezone precedence: valid stored -> valid browser -> "UTC".
        const storedTz = raw?.timezone;
        const storedTzValid = typeof storedTz === "string" && isValidTimezone(storedTz);
        const browserTzValid =
          typeof browserTimezone === "string" &&
          browserTimezone.length > 0 &&
          isValidTimezone(browserTimezone);

        if (storedTzValid) {
          expect(result.timezone).toBe(storedTz);
        } else if (browserTzValid) {
          expect(result.timezone).toBe(browserTimezone);
        } else {
          expect(result.timezone).toBe("UTC");
        }

        // Theme precedence: valid stored ("light"/"dark") -> "light".
        const storedTheme = raw?.theme;
        if (storedTheme === "light" || storedTheme === "dark") {
          expect(result.theme).toBe(storedTheme);
        } else {
          expect(result.theme).toBe("light");
        }
      }),
      { numRuns: 100 },
    );
  });
});

describe("resolvePreferences - OS prefers-dark fallback", () => {
  const noValidTheme = { theme: "not-a-theme" } as Record<string, unknown>;

  it("defaults to dark when there is no valid stored theme and prefersDark=true", () => {
    const result = resolvePreferences(noValidTheme, null, isValidTimezone, true);
    expect(result.theme).toBe("dark");
  });

  it("defaults to light when there is no valid stored theme and prefersDark=false", () => {
    const result = resolvePreferences(noValidTheme, null, isValidTimezone, false);
    expect(result.theme).toBe("light");
  });

  it("prefers a valid stored theme over prefersDark", () => {
    const result = resolvePreferences({ theme: "light" }, null, isValidTimezone, true);
    expect(result.theme).toBe("light");
  });
});
