// @vitest-environment node
//
// Unit tests for the GOV.UK-backed HolidayProvider adapter. Runs in the node
// environment since the adapter depends only on global fetch, not the DOM.
//
// NOTE: govUkHolidayProvider holds module-level mutable state (a successful
// refresh unions dates into a shared Set). Tests therefore assert supersets
// (contains / .has) rather than exact set equality so accumulated dates from a
// prior successful refresh never break a later test.
import { afterEach, describe, expect, it, vi } from "vitest";
import { govUkHolidayProvider } from "./holidayProvider";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("govUkHolidayProvider", () => {
  describe("current", () => {
    it("returns a non-empty set containing known static dates", () => {
      const set = govUkHolidayProvider.current();
      expect(set.size).toBeGreaterThan(0);
      expect(set.has("2025-12-25")).toBe(true);
      expect(set.has("2024-12-26")).toBe(true);
    });
  });

  describe("refresh", () => {
    it("unions fresh network dates over the static fallback on success", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          json: async () => ({
            "england-and-wales": {
              events: [{ date: "2027-01-01" }, { date: "2027-12-27" }],
            },
          }),
        })),
      );

      const set = await govUkHolidayProvider.refresh();
      // New network dates present.
      expect(set.has("2027-01-01")).toBe(true);
      expect(set.has("2027-12-27")).toBe(true);
      // Static fallback still present (union, not replace).
      expect(set.has("2025-12-25")).toBe(true);
    });

    it("resolves to the current set when fetch rejects, without throwing", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          throw new Error("network down");
        }),
      );

      const set = await govUkHolidayProvider.refresh();
      expect(set.has("2025-12-25")).toBe(true);
    });

    it("resolves unchanged when the payload lacks england-and-wales", async () => {
      const before = new Set(govUkHolidayProvider.current());
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          json: async () => ({ scotland: { events: [{ date: "2027-11-30" }] } }),
        })),
      );

      const set = await govUkHolidayProvider.refresh();
      expect(set.has("2027-11-30")).toBe(false);
      // Existing static dates untouched.
      expect(set.has("2025-12-25")).toBe(true);
      expect(set.size).toBe(before.size);
    });

    it("resolves unchanged on a non-ok response", async () => {
      const before = new Set(govUkHolidayProvider.current());
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: false,
          json: async () => ({
            "england-and-wales": { events: [{ date: "2099-01-01" }] },
          }),
        })),
      );

      const set = await govUkHolidayProvider.refresh();
      expect(set.has("2099-01-01")).toBe(false);
      expect(set.has("2025-12-25")).toBe(true);
      expect(set.size).toBe(before.size);
    });
  });
});
