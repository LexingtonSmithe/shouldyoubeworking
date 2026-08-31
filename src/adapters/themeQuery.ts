/**
 * Concrete ThemeQuery adapter backed by the CSS media query
 * `(prefers-color-scheme: dark)`.
 *
 * Reports the OS-level color-scheme preference and notifies subscribers when it
 * changes. Guards against environments where `window`/`matchMedia` are absent
 * (e.g. jsdom, SSR) so the pure core can rely on a stable, non-throwing shape.
 */

import type { ThemeQuery } from "./types";

/** The media query string used to detect a dark OS color-scheme preference. */
const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Narrows the older Safari `MediaQueryList` API (`addListener`/`removeListener`)
 * which predates the standard `addEventListener("change", ...)`.
 */
type LegacyMediaQueryList = MediaQueryList & {
  addListener?: (listener: (e: MediaQueryListEvent) => void) => void;
  removeListener?: (listener: (e: MediaQueryListEvent) => void) => void;
};

/** True when `window.matchMedia` is usable in the current environment. */
function matchMediaAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function";
}

/** A ThemeQuery backed by the browser's `prefers-color-scheme` media query. */
export const mediaThemeQuery: ThemeQuery = {
  prefersDark(): boolean {
    if (!matchMediaAvailable()) {
      return false;
    }
    try {
      return window.matchMedia(DARK_QUERY).matches;
    } catch {
      return false;
    }
  },

  onChange(listener: (prefersDark: boolean) => void): () => void {
    if (!matchMediaAvailable()) {
      return () => {};
    }
    try {
      const mql = window.matchMedia(DARK_QUERY) as LegacyMediaQueryList;
      const handler = (e: MediaQueryListEvent): void => {
        listener(e.matches);
      };

      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", handler);
        return () => {
          try {
            mql.removeEventListener("change", handler);
          } catch {
            // Ignore: unsubscribe is best-effort.
          }
        };
      }

      if (typeof mql.addListener === "function") {
        mql.addListener(handler);
        return () => {
          try {
            mql.removeListener?.(handler);
          } catch {
            // Ignore: unsubscribe is best-effort.
          }
        };
      }

      return () => {};
    } catch {
      return () => {};
    }
  },
};
