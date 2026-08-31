// @vitest-environment node
//
// Unit tests for the static message pool invariants (Task 1.4).
// Pure-data tests, so they opt into the node environment.
//
// Validates: Requirements 3.1, 3.2, 3.6
import { AFFIRMATIVE_POOL, DISMISSIVE_POOL } from "./pools";

describe("message pool invariants", () => {
  it("Affirmative_Pool has at least three distinct phrases (Requirement 3.1)", () => {
    expect(AFFIRMATIVE_POOL.length).toBeGreaterThanOrEqual(3);

    const distinct = new Set(AFFIRMATIVE_POOL);
    expect(distinct.size).toBe(AFFIRMATIVE_POOL.length);
    expect(distinct.size).toBeGreaterThanOrEqual(3);
  });

  it("Dismissive_Pool has at least three distinct phrases (Requirement 3.2)", () => {
    expect(DISMISSIVE_POOL.length).toBeGreaterThanOrEqual(3);

    const distinct = new Set(DISMISSIVE_POOL);
    expect(distinct.size).toBe(DISMISSIVE_POOL.length);
    expect(distinct.size).toBeGreaterThanOrEqual(3);
  });

  it("Affirmative_Pool and Dismissive_Pool share no common phrase (Requirement 3.6)", () => {
    const affirmative = new Set<string>(AFFIRMATIVE_POOL);
    const overlap = DISMISSIVE_POOL.filter((phrase) => affirmative.has(phrase));
    expect(overlap).toEqual([]);
  });
});
