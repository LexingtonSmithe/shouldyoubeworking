// @vitest-environment node
//
// Tests for display-mode resolution (pure core). Runs in the node environment
// because the logic is pure. Covers the full resolveDisplayMode truth table
// and a fast-check property over poolForDisplayMode.

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { poolForDisplayMode, resolveDisplayMode } from "./displayMode";
import type { ForcedAnswer, WorkingHoursState } from "./types";
import { MESSAGE_POOLS } from "../data/pools";

describe("resolveDisplayMode - truth table", () => {
  it("IN_HOURS + null -> AFFIRMATIVE", () => {
    expect(resolveDisplayMode("IN_HOURS", null)).toBe("AFFIRMATIVE");
  });

  it("OUT_OF_HOURS + null -> DISMISSIVE", () => {
    expect(resolveDisplayMode("OUT_OF_HOURS", null)).toBe("DISMISSIVE");
  });

  it('IN_HOURS + "yes" -> AFFIRMATIVE (agree)', () => {
    expect(resolveDisplayMode("IN_HOURS", "yes")).toBe("AFFIRMATIVE");
  });

  it('OUT_OF_HOURS + "no" -> DISMISSIVE (agree)', () => {
    expect(resolveDisplayMode("OUT_OF_HOURS", "no")).toBe("DISMISSIVE");
  });

  it('IN_HOURS + "no" -> CONFLICT_SHOULD_BUT_NO', () => {
    expect(resolveDisplayMode("IN_HOURS", "no")).toBe("CONFLICT_SHOULD_BUT_NO");
  });

  it('OUT_OF_HOURS + "yes" -> CONFLICT_NO_BUT_YES', () => {
    expect(resolveDisplayMode("OUT_OF_HOURS", "yes")).toBe(
      "CONFLICT_NO_BUT_YES"
    );
  });
});

describe("poolForDisplayMode", () => {
  it("AFFIRMATIVE -> affirmative pool", () => {
    expect(poolForDisplayMode("AFFIRMATIVE", MESSAGE_POOLS)).toBe(
      MESSAGE_POOLS.affirmative
    );
  });

  it("DISMISSIVE -> dismissive pool", () => {
    expect(poolForDisplayMode("DISMISSIVE", MESSAGE_POOLS)).toBe(
      MESSAGE_POOLS.dismissive
    );
  });

  it("CONFLICT_SHOULD_BUT_NO -> conflictShouldButNo pool", () => {
    expect(poolForDisplayMode("CONFLICT_SHOULD_BUT_NO", MESSAGE_POOLS)).toBe(
      MESSAGE_POOLS.conflictShouldButNo
    );
  });

  it("CONFLICT_NO_BUT_YES -> conflictNoButYes pool", () => {
    expect(poolForDisplayMode("CONFLICT_NO_BUT_YES", MESSAGE_POOLS)).toBe(
      MESSAGE_POOLS.conflictNoButYes
    );
  });

  it("resolves a non-empty pool for every state/forced combination", () => {
    const states: WorkingHoursState[] = ["IN_HOURS", "OUT_OF_HOURS"];
    const forced: ForcedAnswer[] = [null, "yes", "no"];
    fc.assert(
      fc.property(
        fc.constantFrom(...states),
        fc.constantFrom(...forced),
        (state, f) => {
          const pool = poolForDisplayMode(
            resolveDisplayMode(state, f),
            MESSAGE_POOLS
          );
          expect(Array.isArray(pool)).toBe(true);
          expect(pool.length).toBeGreaterThan(0);
        }
      ),
      { numRuns: 100 }
    );
  });
});
