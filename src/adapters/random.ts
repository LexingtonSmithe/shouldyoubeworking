/**
 * Concrete RandomSource adapter backed by Math.random.
 */

import type { RandomSource } from "./types";

/** A RandomSource that yields values in [0, 1) via Math.random. */
export const mathRandomSource: RandomSource = {
  next(): number {
    return Math.random();
  },
};
