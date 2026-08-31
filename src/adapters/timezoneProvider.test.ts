// @vitest-environment node
//
// Unit tests for the Intl-backed TimezoneProvider adapter. Runs in the node
// environment since the adapter depends only on the Intl API, not the DOM.
import { intlTimezoneProvider } from "./timezoneProvider";

describe("intlTimezoneProvider", () => {
  describe("isValid", () => {
    it("accepts known IANA timezone identifiers (Requirement 5.1)", () => {
      expect(intlTimezoneProvider.isValid("UTC")).toBe(true);
      expect(intlTimezoneProvider.isValid("America/New_York")).toBe(true);
      expect(intlTimezoneProvider.isValid("Europe/London")).toBe(true);
    });

    it("rejects strings that are not resolvable IANA zones (Requirement 5.5)", () => {
      expect(intlTimezoneProvider.isValid("Not/AZone")).toBe(false);
      expect(intlTimezoneProvider.isValid("")).toBe(false);
      expect(intlTimezoneProvider.isValid("XYZ")).toBe(false);
      expect(intlTimezoneProvider.isValid("garbage")).toBe(false);
    });
  });

  describe("supportedTimezones", () => {
    it("returns a non-empty array of string zones (Requirement 5.1)", () => {
      const zones = intlTimezoneProvider.supportedTimezones();
      expect(Array.isArray(zones)).toBe(true);
      expect(zones.length).toBeGreaterThan(0);
      expect(zones.every((zone) => typeof zone === "string")).toBe(true);
    });

    it("includes common IANA zones (Requirement 5.1)", () => {
      // Note: `Intl.supportedValuesOf("timeZone")` returns the engine's
      // canonical zone list, which on some runtimes omits the "UTC" alias in
      // favor of named zones. Assert on common named zones that are stable
      // across engines rather than the "UTC" alias specifically.
      const zones = intlTimezoneProvider.supportedTimezones();
      expect(zones).toContain("America/New_York");
      expect(zones).toContain("Europe/London");
    });

    it("returns only zones that isValid accepts (Requirement 5.1)", () => {
      const zones = intlTimezoneProvider.supportedTimezones();
      for (const zone of zones) {
        expect(intlTimezoneProvider.isValid(zone)).toBe(true);
      }
    });
  });

  describe("browserTimezone", () => {
    it("returns either null or a non-empty string (Requirement 5.5)", () => {
      const zone = intlTimezoneProvider.browserTimezone();
      if (zone !== null) {
        expect(typeof zone).toBe("string");
        expect(zone.length).toBeGreaterThan(0);
      } else {
        expect(zone).toBeNull();
      }
    });

    it("returns a zone that isValid accepts when non-null (Requirement 5.5)", () => {
      const zone = intlTimezoneProvider.browserTimezone();
      if (zone !== null) {
        expect(intlTimezoneProvider.isValid(zone)).toBe(true);
      }
    });
  });
});
