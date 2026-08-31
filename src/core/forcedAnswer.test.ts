// @vitest-environment node
//
// Tests for forced-answer parsing (pure core). Runs in the node environment
// because the helpers depend on no DOM. Includes a fast-check totality
// property.

import fc from "fast-check";
import { describe, it, expect } from "vitest";

import { answerParamValue, parseAnswerParam } from "./forcedAnswer";

describe("parseAnswerParam", () => {
  it('returns "yes" for answer=yes with a leading "?"', () => {
    expect(parseAnswerParam("?answer=yes")).toBe("yes");
  });

  it('returns "no" for answer=no without a leading "?"', () => {
    expect(parseAnswerParam("answer=no")).toBe("no");
  });

  it("is case-insensitive (YES -> yes)", () => {
    expect(parseAnswerParam("?answer=YES")).toBe("yes");
  });

  it("is case-insensitive (No -> no)", () => {
    expect(parseAnswerParam("?answer=No")).toBe("no");
  });

  it("reads the answer key among other params", () => {
    expect(parseAnswerParam("?foo=bar&answer=yes&x=1")).toBe("yes");
  });

  it("handles surrounding whitespace in the value", () => {
    expect(parseAnswerParam("answer=%20yes%20")).toBe("yes");
  });

  it("returns null for an empty string", () => {
    expect(parseAnswerParam("")).toBeNull();
  });

  it('returns null for just "?"', () => {
    expect(parseAnswerParam("?")).toBeNull();
  });

  it("returns null for an empty answer value", () => {
    expect(parseAnswerParam("answer=")).toBeNull();
  });

  it('returns null for "maybe"', () => {
    expect(parseAnswerParam("answer=maybe")).toBeNull();
  });

  it('returns null for "1"', () => {
    expect(parseAnswerParam("answer=1")).toBeNull();
  });

  it("returns null when the answer key is absent", () => {
    expect(parseAnswerParam("?foo=bar&x=1")).toBeNull();
  });

  it("is total: returns yes/no/null and never throws for any string", () => {
    fc.assert(
      fc.property(fc.string(), (search) => {
        const result = parseAnswerParam(search);
        expect(result === "yes" || result === "no" || result === null).toBe(
          true
        );
      }),
      { numRuns: 100 }
    );
  });
});

describe("answerParamValue", () => {
  it('serializes "yes"', () => {
    expect(answerParamValue("yes")).toBe("yes");
  });

  it('serializes "no"', () => {
    expect(answerParamValue("no")).toBe("no");
  });

  it("serializes null", () => {
    expect(answerParamValue(null)).toBeNull();
  });
});
