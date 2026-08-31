/**
 * Location adapter.
 *
 * Concrete {@link LocationProvider} reading from the real `window.location`.
 * Guards against non-DOM environments (e.g. node-only tests) by returning
 * empty strings so the pure core can parse them harmlessly.
 */

import type { LocationProvider } from "./types";

/** Reads the current page location from `window.location`. */
export const windowLocationProvider: LocationProvider = {
  href(): string {
    if (typeof window === "undefined") {
      return "";
    }
    return window.location.href;
  },
  search(): string {
    if (typeof window === "undefined") {
      return "";
    }
    return window.location.search;
  },
};
