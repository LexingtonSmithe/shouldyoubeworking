/**
 * Concrete HolidayProvider adapter backed by the GOV.UK bank-holidays API.
 *
 * Scope is England & Wales only: the "england-and-wales" division of
 * https://www.gov.uk/bank-holidays.json. The provider is seeded synchronously
 * from a bundled static fallback (see ../data/ukHolidays) so dates are always
 * available immediately, and can be refreshed from the network to pick up newly
 * announced years or shifted substitute days.
 *
 * Graceful degradation: `refresh()` NEVER throws. Any network, parsing, or
 * shape problem leaves the current set intact and resolves to it unchanged.
 * Fresh dates are UNIONED over the static fallback so coverage is never lost.
 */

import type { HolidayProvider } from "./types";
import { UK_ENGLAND_WALES_HOLIDAYS } from "../data/ukHolidays";

/** GOV.UK bank holidays endpoint (all divisions; we use England & Wales). */
const GOV_UK_URL = "https://www.gov.uk/bank-holidays.json";

/** Matches a strict local "YYYY-MM-DD" date string. */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Defensively extracts valid England & Wales "YYYY-MM-DD" dates from a parsed
 * GOV.UK payload. Returns an empty array for any unexpected shape so callers
 * can safely union the result without risking a throw.
 */
export function extractEnglandWalesDates(json: unknown): string[] {
  if (typeof json !== "object" || json === null) {
    return [];
  }
  const division = (json as Record<string, unknown>)["england-and-wales"];
  if (typeof division !== "object" || division === null) {
    return [];
  }
  const events = (division as Record<string, unknown>)["events"];
  if (!Array.isArray(events)) {
    return [];
  }
  const dates: string[] = [];
  for (const event of events) {
    if (typeof event !== "object" || event === null) {
      continue;
    }
    const date = (event as Record<string, unknown>)["date"];
    if (typeof date === "string" && DATE_RE.test(date)) {
      dates.push(date);
    }
  }
  return dates;
}

/** Internal mutable set seeded from the bundled static fallback. */
const holidays = new Set<string>(UK_ENGLAND_WALES_HOLIDAYS);

/**
 * A HolidayProvider that serves the bundled England & Wales dates immediately
 * and unions fresh dates from GOV.UK on demand, degrading gracefully offline.
 */
export const govUkHolidayProvider: HolidayProvider = {
  current(): ReadonlySet<string> {
    return holidays;
  },

  async refresh(): Promise<ReadonlySet<string>> {
    if (typeof fetch !== "function") {
      return holidays;
    }
    try {
      const response = await fetch(GOV_UK_URL);
      if (!response || !response.ok) {
        return holidays;
      }
      const json: unknown = await response.json();
      const fresh = extractEnglandWalesDates(json);
      // Union fresh dates over the existing set so static coverage is retained.
      for (const date of fresh) {
        holidays.add(date);
      }
      return holidays;
    } catch {
      // Network error, non-JSON body, or unexpected shape: keep current set.
      return holidays;
    }
  },
};
