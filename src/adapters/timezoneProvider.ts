/**
 * Concrete TimezoneProvider adapter backed by the Intl API.
 *
 * Discovers the browser's reported zone, validates IANA zone identifiers, and
 * enumerates the supported zones for the selection control. Older engines that
 * lack `Intl.supportedValuesOf` fall back to a curated IANA list.
 */

import type { TimezoneProvider } from "./types";

/**
 * Curated fallback list of IANA timezone identifiers for engines that do not
 * implement `Intl.supportedValuesOf("timeZone")`. Covers the common zones so
 * the selection control remains usable (Requirement 5.1).
 */
const FALLBACK_TIMEZONES: readonly string[] = [
  "UTC",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Lagos",
  "Africa/Nairobi",
  "America/Anchorage",
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Chicago",
  "America/Denver",
  "America/Halifax",
  "America/Los_Angeles",
  "America/Mexico_City",
  "America/New_York",
  "America/Sao_Paulo",
  "America/Toronto",
  "Asia/Bangkok",
  "Asia/Dubai",
  "Asia/Hong_Kong",
  "Asia/Jakarta",
  "Asia/Jerusalem",
  "Asia/Kolkata",
  "Asia/Karachi",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Melbourne",
  "Australia/Perth",
  "Australia/Sydney",
  "Europe/Amsterdam",
  "Europe/Athens",
  "Europe/Berlin",
  "Europe/Dublin",
  "Europe/Istanbul",
  "Europe/Lisbon",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Moscow",
  "Europe/Paris",
  "Europe/Rome",
  "Europe/Warsaw",
  "Europe/Zurich",
  "Pacific/Auckland",
  "Pacific/Honolulu",
];

/**
 * Narrows access to `Intl.supportedValuesOf`, which is not present in the
 * ES2020 lib typings and may be absent on older engines at runtime.
 */
type IntlWithSupportedValues = typeof Intl & {
  supportedValuesOf?: (key: "timeZone") => string[];
};

/** A TimezoneProvider backed by the browser's Intl implementation. */
export const intlTimezoneProvider: TimezoneProvider = {
  browserTimezone(): string | null {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return zone ? zone : null;
    } catch {
      return null;
    }
  },

  isValid(tz: string): boolean {
    try {
      // Constructing with an unknown zone throws RangeError.
      new Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch (error) {
      if (error instanceof RangeError) {
        return false;
      }
      // Non-RangeError failures (e.g. non-string input) also indicate an
      // unusable zone for our purposes.
      return false;
    }
  },

  supportedTimezones(): string[] {
    const intl = Intl as IntlWithSupportedValues;
    if (typeof intl.supportedValuesOf === "function") {
      try {
        const zones = intl.supportedValuesOf("timeZone");
        if (Array.isArray(zones) && zones.length > 0) {
          return zones;
        }
      } catch {
        // Fall through to the curated list.
      }
    }
    return [...FALLBACK_TIMEZONES];
  },
};
