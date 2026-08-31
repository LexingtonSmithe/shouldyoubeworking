/**
 * Answer mapping (pure core).
 *
 * Maps a {@link DisplayMode} to the effective yes/no answer it represents, used
 * by the tab title/favicon. Pure and total.
 */

import type { DisplayMode } from "./types";

/**
 * The effective yes/no answer a {@link DisplayMode} represents:
 * - `AFFIRMATIVE` and `CONFLICT_NO_BUT_YES`  -> `"yes"` (the shown answer is yes)
 * - `DISMISSIVE` and `CONFLICT_SHOULD_BUT_NO` -> `"no"`
 *
 * The conflict pools still resolve to a final yes/no for the tab:
 * `CONFLICT_NO_BUT_YES` is a forced "yes" (friend says work) and
 * `CONFLICT_SHOULD_BUT_NO` is a forced "no".
 */
export function answerForDisplayMode(mode: DisplayMode): "yes" | "no" {
  switch (mode) {
    case "AFFIRMATIVE":
    case "CONFLICT_NO_BUT_YES":
      return "yes";
    case "DISMISSIVE":
    case "CONFLICT_SHOULD_BUT_NO":
      return "no";
  }
}
