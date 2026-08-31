// @vitest-environment node
//
// Tests for display-mode -> yes/no answer mapping (pure core). Runs in the node
// environment because the logic is pure.

import { describe, it, expect } from "vitest";

import { answerForDisplayMode } from "./answer";

describe("answerForDisplayMode", () => {
  it("AFFIRMATIVE -> yes", () => {
    expect(answerForDisplayMode("AFFIRMATIVE")).toBe("yes");
  });

  it("CONFLICT_NO_BUT_YES -> yes", () => {
    expect(answerForDisplayMode("CONFLICT_NO_BUT_YES")).toBe("yes");
  });

  it("DISMISSIVE -> no", () => {
    expect(answerForDisplayMode("DISMISSIVE")).toBe("no");
  });

  it("CONFLICT_SHOULD_BUT_NO -> no", () => {
    expect(answerForDisplayMode("CONFLICT_SHOULD_BUT_NO")).toBe("no");
  });
});
