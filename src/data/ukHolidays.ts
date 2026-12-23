/**
 * Static fallback list of England & Wales bank-holiday dates.
 *
 * Each entry is a local "YYYY-MM-DD" date on which England & Wales observes a
 * bank holiday. The pure core treats these as days off when the active zone is
 * UK (Europe/London) and the resolved local date is in the set.
 *
 * NOTE: This bundled list is a best-effort fallback that CAN GO STALE as new
 * years are announced or substitute days shift. It is refreshed at runtime from
 * the GOV.UK API by the HolidayProvider (see ../adapters/holidayProvider),
 * which unions fresh network data over this list so coverage is never lost.
 *
 * Source of truth: https://www.gov.uk/bank-holidays.json ("england-and-wales").
 * Kept sorted ascending.
 */
export const UK_ENGLAND_WALES_HOLIDAYS: readonly string[] = [
  // 2024
  "2024-01-01", // New Year's Day
  "2024-03-29", // Good Friday
  "2024-04-01", // Easter Monday
  "2024-05-06", // Early May bank holiday
  "2024-05-27", // Spring bank holiday
  "2024-08-26", // Summer bank holiday
  "2024-12-25", // Christmas Day
  "2024-12-26", // Boxing Day

  // 2025
  "2025-01-01", // New Year's Day
  "2025-04-18", // Good Friday
  "2025-04-21", // Easter Monday
  "2025-05-05", // Early May bank holiday
  "2025-05-26", // Spring bank holiday
  "2025-08-25", // Summer bank holiday
  "2025-12-25", // Christmas Day
  "2025-12-26", // Boxing Day

  // 2026
  "2026-01-01", // New Year's Day
  "2026-04-03", // Good Friday
  "2026-04-06", // Easter Monday
  "2026-05-04", // Early May bank holiday
  "2026-05-25", // Spring bank holiday
  "2026-08-31", // Summer bank holiday
  "2026-12-25", // Christmas Day
  "2026-12-28", // Boxing Day (substitute; 26 Dec 2026 is a Saturday)

  // 2027
  "2027-01-01", // New Year's Day
  "2027-03-26", // Good Friday
  "2027-03-29", // Easter Monday
  "2027-05-03", // Early May bank holiday
  "2027-05-31", // Spring bank holiday
  "2027-08-30", // Summer bank holiday
  "2027-12-27", // Christmas Day (substitute; 25 Dec 2027 is a Saturday)
  "2027-12-28", // Boxing Day (substitute; 26 Dec 2027 is a Sunday)
];
