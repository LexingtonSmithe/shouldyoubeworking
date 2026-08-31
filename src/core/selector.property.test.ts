// @vitest-environment node
//
// Property-based tests for the Message_Selector (pure core).
//
// This file consolidates Properties 5-8 for the Message_Selector. All
// properties exercise `selectMessage` (+ `poolForState`) against the
// message-selection contract using fast-check. They run in the node
// environment because the core is pure logic (no DOM).

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { poolForState, selectMessage } from "./selector";
import type { MessagePools, WorkingHoursState } from "./types";
import { MESSAGE_POOLS } from "../data/pools";

describe("selectMessage - Property 5: selected message matches the working-hours state", () => {
  // Feature: should-you-be-working, Property 5: Selected message matches the working-hours state
  // Validates: Requirements 2.2, 2.3, 3.3, 3.4, 5.4
  it("produces a phrase that is a member of the pool corresponding to the state", () => {
    fc.assert(
      fc.property(
        // Any working-hours state.
        fc.constantFrom<WorkingHoursState>("IN_HOURS", "OUT_OF_HOURS"),
        // An arbitrary random source value in [0, 1).
        fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
        // A current phrase: null, a real member of either pool, or an
        // arbitrary string not in any pool.
        fc.option(
          fc.oneof(
            fc.constantFrom(...MESSAGE_POOLS.affirmative, ...MESSAGE_POOLS.dismissive),
            fc.string(),
          ),
          { nil: null },
        ),
        (state, randomValue, current) => {
          const pool = poolForState(state, MESSAGE_POOLS);
          const result = selectMessage(pool, current, () => randomValue);

          // The real pools are non-empty, so a phrase must always be produced,
          // and it must be a member of the pool for that state.
          expect(result).not.toBeNull();
          expect(pool).toContain(result as string);
        },
      ),
      { numRuns: 100 },
    );
  });

  // Feature: should-you-be-working, Property 5: Selected message matches the working-hours state
  // Validates: Requirements 2.2, 2.3, 3.3, 3.4, 5.4
  it("holds for arbitrary non-trivial custom pools", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<WorkingHoursState>("IN_HOURS", "OUT_OF_HOURS"),
        fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
        // Two disjoint, non-empty custom pools so membership uniquely
        // reflects the state.
        fc
          .uniqueArray(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 8 })
          .chain((affirmative) =>
            fc
              .uniqueArray(
                fc.string({ minLength: 1 }).filter((s) => !affirmative.includes(s)),
                { minLength: 1, maxLength: 8 },
              )
              .map(
                (dismissive) =>
                  ({
                    affirmative,
                    dismissive,
                    conflictShouldButNo: [],
                    conflictNoButYes: [],
                  }) as MessagePools,
              ),
          ),
        fc.option(fc.string(), { nil: null }),
        (state, randomValue, pools, current) => {
          const pool = poolForState(state, pools);
          const result = selectMessage(pool, current, () => randomValue);

          expect(result).not.toBeNull();
          expect(pool).toContain(result as string);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("Message_Selector property 6", () => {
  // Feature: should-you-be-working, Property 6: An empty pool produces no phrase (fallback trigger)
  //
  // For any currently displayed phrase (including null) and any random source,
  // selecting from an empty pool returns null, so the caller can present the
  // fallback message and never leave the Display_Area empty.
  //
  // **Validates: Requirements 2.5**
  it("returns null for any current phrase when the pool is empty", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constant(null), fc.string()),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (current, r) => {
          const result = selectMessage([], current, () => r);
          expect(result).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("selectMessage - Property 7: multi-phrase pools never immediately repeat", () => {
  // Feature: should-you-be-working, Property 7: Multi-phrase pools never immediately repeat
  // Validates: Requirements 4.4
  it("returns a pool member that differs from the current phrase, for any pool of >= 2 distinct phrases, any member current, and any random source", () => {
    fc.assert(
      fc.property(
        // A pool of at least two DISTINCT phrases.
        fc.uniqueArray(fc.string(), { minLength: 2 }),
        // An index selecting which pool member is the currently displayed phrase.
        fc.nat(),
        // An arbitrary random value in [0, 1) driving the selection.
        fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }),
        (pool, currentIdx, r) => {
          const current = pool[currentIdx % pool.length];

          const result = selectMessage(pool, current, () => r);

          // The selection must be a member of the pool...
          expect(pool).toContain(result);
          // ...and must differ from the currently displayed phrase.
          expect(result).not.toBe(current);
        }
      ),
      { numRuns: 100 }
    );
  });
});

describe("Message_Selector - Property 8: Single-phrase pools retain the phrase", () => {
  // Feature: should-you-be-working, Property 8: Single-phrase pools retain the phrase
  // Validates: Requirements 4.5
  it("returns the single phrase for any current phrase and any random source", () => {
    // For any single-phrase pool [phrase], any currently displayed phrase
    // (null, an arbitrary string, or the phrase itself), and any random value
    // in [0, 1), a fresh selection must return that single phrase.
    fc.assert(
      fc.property(
        fc.string(), // the single phrase in the pool
        fc.string(), // an arbitrary "other" current phrase
        fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), // random value in [0, 1)
        (phrase, otherCurrent, r) => {
          const currents: Array<string | null> = [null, otherCurrent, phrase];
          for (const current of currents) {
            const result = selectMessage([phrase], current, () => r);
            expect(result).toBe(phrase);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
