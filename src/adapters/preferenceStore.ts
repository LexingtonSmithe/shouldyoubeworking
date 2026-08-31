/**
 * Concrete PreferenceStore adapter backed by localStorage.
 *
 * The adapter is the impure boundary for persistence: it converts
 * environmental exceptions (disabled storage, quota exceeded, malformed
 * payloads) into typed results (`null` / `false`) so the pure core never
 * has to handle exceptions.
 */

import type { PreferenceStore } from "./types";
import type { Preferences } from "../core/types";

/** Storage key under which preferences are persisted as JSON. */
export const PREFERENCES_KEY = "sybw:preferences";

/**
 * A PreferenceStore that reads/writes a single JSON payload in localStorage.
 *
 * - `load()` returns the parsed payload, or `null` when localStorage access
 *   throws (e.g. disabled storage) or the stored payload is unparseable
 *   (Requirements 7.6, 7.7).
 * - `save(prefs)` writes JSON and returns `false` when the write throws
 *   (e.g. quota exceeded, disabled storage) so the controller can surface a
 *   save-failure indication while keeping the in-session selection
 *   (Requirement 7.3).
 */
export const localStoragePreferenceStore: PreferenceStore = {
  load(): Partial<Preferences> | null {
    try {
      const raw = localStorage.getItem(PREFERENCES_KEY);
      if (raw === null) {
        return null;
      }
      return JSON.parse(raw) as Partial<Preferences>;
    } catch {
      // Access threw (disabled storage) or the payload was unparseable.
      return null;
    }
  },

  save(prefs: Preferences): boolean {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
      return true;
    } catch {
      // Write threw (e.g. quota exceeded, disabled storage).
      return false;
    }
  },
};
