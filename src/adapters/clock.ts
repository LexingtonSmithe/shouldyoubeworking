/**
 * Concrete Clock adapter backed by the system clock.
 */

import type { Clock } from "./types";

/** A Clock that returns the current system instant. */
export const systemClock: Clock = {
  now(): Date {
    return new Date();
  },
};
