/**
 * Core domain types for Should You Be Working?
 *
 * These types model the pure core: working-hours evaluation, message pools,
 * user preferences, and the in-memory application state. They carry no
 * behavior and depend on no browser APIs.
 */

/** The two working-hours states the Schedule_Evaluator can report. */
export type WorkingHoursState = "IN_HOURS" | "OUT_OF_HOURS";

/** Result of evaluating an instant against the work schedule in a timezone. */
export interface EvaluationResult {
  state: WorkingHoursState;
  /**
   * true when the Active_Timezone could not be resolved and the result
   * defaulted to OUT_OF_HOURS (Requirement 1.5).
   */
  timezoneUnresolved: boolean;
}

/** A forced yes/no answer supplied via a shared link, or null when none. */
export type ForcedAnswer = "yes" | "no" | null;

/** Which message pool to display, derived from schedule state + forced answer. */
export type DisplayMode =
  | "AFFIRMATIVE"
  | "DISMISSIVE"
  | "CONFLICT_SHOULD_BUT_NO"   // schedule says work (IN_HOURS) but forced = no
  | "CONFLICT_NO_BUT_YES";     // schedule says rest (OUT_OF_HOURS) but forced = yes

/** Identifier for a selectable visual theme. */
export type ThemeId = "light" | "dark";

/** User preferences persisted across visits. */
export interface Preferences {
  /** IANA timezone name. */
  timezone: string;
  theme: ThemeId;
}

/** Static collections of phrases for each working-hours state. */
export interface MessagePools {
  /** Shown IN_HOURS. */
  affirmative: readonly string[];
  /** Shown OUT_OF_HOURS. */
  dismissive: readonly string[];
  /** Shown when IN_HOURS but the shared link forced "no". */
  conflictShouldButNo: readonly string[];
  /** Shown when OUT_OF_HOURS but the shared link forced "yes". */
  conflictNoButYes: readonly string[];
}

/** In-memory application state held by the controller. */
export interface AppState {
  /** IANA name of the Active_Timezone. */
  activeTimezone: string;
  activeTheme: ThemeId;
  /** Phrase currently shown in the Display_Area (null before first render). */
  currentPhrase: string | null;
  /**
   * Forced yes/no answer from the shared-link ?answer param; overrides the
   * schedule for the session, null when none.
   */
  forcedAnswer: ForcedAnswer;
  /** Drives the "timezone could not be determined" indication (Requirement 1.5). */
  timezoneUnresolved: boolean;
  /** Drives the "preference could not be saved" indication (Requirement 7.3). */
  saveFailed: boolean;
}
