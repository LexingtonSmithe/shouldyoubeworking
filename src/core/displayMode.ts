/**
 * Display-mode resolution (pure core).
 *
 * Combines the two independent inputs of the "forced answer via shared link"
 * feature — the schedule's working-hours state and an optional forced answer —
 * into a single DisplayMode, and maps that DisplayMode to a Message_Pool. No
 * DOM/window dependencies.
 */

import type {
  DisplayMode,
  ForcedAnswer,
  MessagePools,
  WorkingHoursState,
} from "./types";

/**
 * Resolve which DisplayMode to show from the schedule state and an optional
 * forced answer. When forced is null, mirrors the schedule (AFFIRMATIVE for
 * IN_HOURS, DISMISSIVE for OUT_OF_HOURS). When forced agrees with the schedule,
 * still the normal pool. When forced disagrees, the matching conflict mode.
 *
 * Truth table:
 * - forced null: IN_HOURS -> AFFIRMATIVE; OUT_OF_HOURS -> DISMISSIVE.
 * - forced "yes": IN_HOURS -> AFFIRMATIVE; OUT_OF_HOURS -> CONFLICT_NO_BUT_YES.
 * - forced "no": OUT_OF_HOURS -> DISMISSIVE; IN_HOURS -> CONFLICT_SHOULD_BUT_NO.
 *
 * @param state The reported working-hours state.
 * @param forced The forced answer from a shared link, or null.
 * @returns The resolved DisplayMode.
 */
export function resolveDisplayMode(
  state: WorkingHoursState,
  forced: ForcedAnswer
): DisplayMode {
  if (state === "IN_HOURS") {
    // Schedule says work: affirmative unless forced disagrees ("no").
    return forced === "no" ? "CONFLICT_SHOULD_BUT_NO" : "AFFIRMATIVE";
  }
  // OUT_OF_HOURS: schedule says rest: dismissive unless forced disagrees ("yes").
  return forced === "yes" ? "CONFLICT_NO_BUT_YES" : "DISMISSIVE";
}

/**
 * Resolve the Message_Pool for a DisplayMode.
 *
 * @param mode The resolved DisplayMode.
 * @param pools The available message pools.
 * @returns The pool matching `mode`.
 */
export function poolForDisplayMode(
  mode: DisplayMode,
  pools: MessagePools
): readonly string[] {
  switch (mode) {
    case "AFFIRMATIVE":
      return pools.affirmative;
    case "DISMISSIVE":
      return pools.dismissive;
    case "CONFLICT_SHOULD_BUT_NO":
      return pools.conflictShouldButNo;
    case "CONFLICT_NO_BUT_YES":
      return pools.conflictNoButYes;
  }
}
