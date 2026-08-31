/**
 * Preference resolution (pure core).
 *
 * Validates a raw stored value into safe {@link Preferences}, applying defaults
 * per the precedence rules in the design. Each field is validated independently
 * so an invalid field never discards a valid one, and the function is total: it
 * never throws for any input.
 */

import type { Preferences, ThemeId } from "./types";

const DEFAULT_TIMEZONE = "UTC";
const DEFAULT_THEME: ThemeId = "light";
const VALID_THEMES: readonly ThemeId[] = ["light", "dark"];

/** True when `value` is one of the supported theme identifiers. */
function isValidTheme(value: unknown): value is ThemeId {
  return typeof value === "string" && (VALID_THEMES as readonly string[]).includes(value);
}

/**
 * Validate a raw stored value into safe {@link Preferences}, applying defaults.
 *
 * Precedence:
 * - timezone: a valid stored value, else a valid browser timezone, else `"UTC"`
 *   (Requirements 5.5, 5.6, 7.4, 7.6).
 * - theme: a valid stored value (`"light"` | `"dark"`), else the OS
 *   color-scheme preference (`prefersDark ? "dark" : "light"`), else `"light"`
 *   (Requirements 6.4, 7.5, 7.6). The OS preference is used only as a fallback
 *   when there is no valid stored theme; a valid stored theme always wins.
 *
 * A `null` raw value (Preference_Store unavailable) yields all defaults
 * (Requirement 7.7). Each field is validated independently so an invalid field
 * does not discard the other (Requirement 7.6). Never throws.
 */
export function resolvePreferences(
  raw: Partial<Record<keyof Preferences, unknown>> | null,
  browserTimezone: string | null,
  isValidTimezone: (tz: string) => boolean,
  prefersDark?: boolean
): Preferences {
  const storedTimezone = raw?.timezone;
  const storedTheme = raw?.theme;

  return {
    timezone: resolveTimezone(storedTimezone, browserTimezone, isValidTimezone),
    theme: isValidTheme(storedTheme) ? storedTheme : prefersDark ? "dark" : DEFAULT_THEME,
  };
}

/** Resolve the timezone following the stored -> browser -> UTC precedence. */
function resolveTimezone(
  storedTimezone: unknown,
  browserTimezone: string | null,
  isValidTimezone: (tz: string) => boolean
): string {
  if (typeof storedTimezone === "string" && safeIsValidTimezone(storedTimezone, isValidTimezone)) {
    return storedTimezone;
  }
  if (
    typeof browserTimezone === "string" &&
    browserTimezone.length > 0 &&
    safeIsValidTimezone(browserTimezone, isValidTimezone)
  ) {
    return browserTimezone;
  }
  return DEFAULT_TIMEZONE;
}

/** Guard the injected validator so a throwing validator cannot break totality. */
function safeIsValidTimezone(tz: string, isValidTimezone: (tz: string) => boolean): boolean {
  try {
    return isValidTimezone(tz);
  } catch {
    return false;
  }
}
