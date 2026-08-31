/**
 * Sharer adapter.
 *
 * Concrete {@link Sharer} that copies a URL to the clipboard. It does NOT use
 * the native share sheet (`navigator.share`). It is defensively coded: every
 * branch is wrapped so the promise never rejects, and it degrades to
 * "unavailable" when the clipboard is not accessible.
 */

import type { Sharer } from "./types";

/** Copies a URL to the clipboard via `navigator.clipboard.writeText`. */
export const navigatorSharer: Sharer = {
  async share(url: string): Promise<"copied" | "unavailable"> {
    if (typeof navigator === "undefined") {
      return "unavailable";
    }

    if (typeof navigator.clipboard?.writeText === "function") {
      try {
        await navigator.clipboard.writeText(url);
        return "copied";
      } catch {
        return "unavailable";
      }
    }

    return "unavailable";
  },
};
