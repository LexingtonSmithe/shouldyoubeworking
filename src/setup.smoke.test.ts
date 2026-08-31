// Smoke test verifying the test tooling is correctly configured.
//
// Confirms:
//  - Vitest globals (`describe`/`it`/`expect`) are available.
//  - fast-check is installed and runs property checks.
//  - The default jsdom environment exposes DOM globals.
//
// This file exercises the default (jsdom) environment. See
// `src/setup.node.smoke.test.ts` for the node-environment counterpart.
import fc from "fast-check";

describe("test tooling smoke test (jsdom environment)", () => {
  it("exposes Vitest globals", () => {
    expect(typeof describe).toBe("function");
    expect(typeof it).toBe("function");
    expect(typeof expect).toBe("function");
  });

  it("runs fast-check property checks", () => {
    fc.assert(
      fc.property(fc.integer(), fc.integer(), (a, b) => {
        return a + b === b + a;
      }),
      { numRuns: 100 },
    );
  });

  it("provides DOM globals under jsdom", () => {
    expect(typeof document).toBe("object");
    const el = document.createElement("div");
    el.textContent = "hello";
    document.body.appendChild(el);
    expect(document.body.querySelector("div")?.textContent).toBe("hello");
  });
});
