/**
 * UK timezone predicate (pure core).
 *
 * Recognizes the IANA timezone names (and legacy aliases) that correspond to
 * the United Kingdom. Used by the Schedule_Evaluator to decide whether UK
 * bank-holiday awareness applies. This is pure string logic with no
 * environmental dependencies; holiday data is passed in elsewhere.
 */

/** Canonical set of UK zone identifiers, compared case-insensitively. */
const UK_TIMEZONES = new Set([
  "europe/london",
  "europe/belfast",
  "europe/guernsey",
  "europe/jersey",
  "europe/isle_of_man",
  // Legacy aliases still accepted by many engines.
  "gb",
  "gb-eire",
]);

/**
 * Return true when `timezone` names a United Kingdom IANA zone (or legacy
 * alias). Matching is case-insensitive and ignores surrounding whitespace.
 * Returns false for any other value, including the empty string.
 */
export function isUkTimezone(timezone: string): boolean {
  return UK_TIMEZONES.has(timezone.trim().toLowerCase());
}
