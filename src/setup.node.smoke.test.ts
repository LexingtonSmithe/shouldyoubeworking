// @vitest-environment node
//
// Smoke test verifying pure-core tests can opt into the node environment.
// Confirms the node environment does NOT expose a DOM (so pure-core tests run
// against a realistic node runtime) while Vitest globals and fast-check still
// work.
import fc from "fast-check";

describe("test tooling smoke test (node environment)", () => {
  it("does not expose a DOM document", () => {
    expect(typeof document).toBe("undefined");
  });

  it("runs fast-check property checks", () => {
    fc.assert(
      fc.property(fc.string(), (s) => s.length >= 0),
      { numRuns: 100 },
    );
  });
});
