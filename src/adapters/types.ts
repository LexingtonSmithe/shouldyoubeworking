/**
 * Adapter interfaces for the impure boundary.
 *
 * Each interface abstracts a single browser capability (clock, randomness,
 * persistence, timezone discovery) so the pure core can be injected with
 * deterministic, testable implementations.
 */

import type { Preferences } from "../core/types";

/** Supplies the current instant. */
export interface Clock {
  now(): Date;
}

/** Supplies pseudo-random numbers in the range [0, 1). */
export interface RandomSource {
  next(): number;
}

/** Persists and retrieves user preferences (e.g. over localStorage). */
export interface PreferenceStore {
  /** Returns stored preferences, or null when unavailable/unreadable. */
  load(): Partial<Preferences> | null;
  /** Persists preferences; returns false on failure (Requirement 7.3). */
  save(prefs: Preferences): boolean;
}

/** Discovers and validates timezones for evaluation and the selection control. */
export interface TimezoneProvider {
  /** Intl-reported browser zone, or null when unavailable. */
  browserTimezone(): string | null;
  /** Guards Intl.DateTimeFormat construction against invalid zones. */
  isValid(tz: string): boolean;
  /** IANA list for the selection control. */
  supportedTimezones(): string[];
}

/** Provides UK (England & Wales) bank-holiday dates as local "YYYY-MM-DD" strings. */
export interface HolidayProvider {
  /** Synchronous best-effort dates available immediately (bundled fallback + any cached fetch). */
  current(): ReadonlySet<string>;
  /** Fetch fresh dates from the network; resolves to the updated set, or the existing set on failure. Never throws. */
  refresh(): Promise<ReadonlySet<string>>;
}

/** Reads the current page location for building/reading shareable URLs. */
export interface LocationProvider {
  /** The current full href, e.g. "https://site/app/?answer=yes". */
  href(): string;
  /** The current query string including leading "?" (or ""), e.g. "?answer=yes". */
  search(): string;
}

/** Copies a URL to the clipboard for sharing. */
export interface Sharer {
  /**
   * Copy the given URL to the clipboard. Resolves to a result describing what
   * happened so the controller can show appropriate feedback. Never rejects.
   * - "copied": the URL was written to the clipboard.
   * - "unavailable": the clipboard was not accessible (controller can show the
   *   URL / a manual hint).
   */
  share(url: string): Promise<"copied" | "unavailable">;
}

/** Reports the OS color-scheme preference and notifies on changes. */
export interface ThemeQuery {
  /** True when the OS prefers a dark color scheme. */
  prefersDark(): boolean;
  /**
   * Subscribe to OS color-scheme changes. Calls `listener` with the new
   * prefersDark value when it changes. Returns an unsubscribe function. When
   * matchMedia is unavailable, this is a no-op that returns a no-op unsubscribe.
   */
  onChange(listener: (prefersDark: boolean) => void): () => void;
}
