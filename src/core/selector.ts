/**
 * Message_Selector (pure core).
 *
 * Selects a phrase from a Message_Pool for a fresh selection, and resolves
 * which pool corresponds to a given working-hours state. Randomness is
 * injected as `random: () => number` in [0, 1) so selection is deterministic
 * and testable.
 */

import type { MessagePools, WorkingHoursState } from "./types";

/**
 * Select a phrase from `pool` for a fresh selection.
 *
 * - Empty pool -> `null` (caller shows the fallback message; Requirement 2.5).
 * - Single-phrase pool -> that phrase, even if it equals `current`
 *   (Requirement 4.5 retain).
 * - Multi-phrase pool where `current` is a member -> a phrase != `current`,
 *   chosen uniformly from the remaining phrases (Requirement 4.4
 *   no-immediate-repeat).
 * - Multi-phrase pool where `current` is `null` or not a member -> a phrase
 *   chosen uniformly from the whole pool (initial selection; Requirements
 *   2.2, 2.3, 3.3, 3.4, 5.4).
 *
 * @param pool The Message_Pool to select from.
 * @param current The phrase currently shown, or `null` for an initial pick.
 * @param random A source of numbers in [0, 1).
 * @returns The selected phrase, or `null` when the pool is empty.
 */
export function selectMessage(
  pool: readonly string[],
  current: string | null,
  random: () => number
): string | null {
  if (pool.length === 0) {
    return null;
  }

  if (pool.length === 1) {
    return pool[0];
  }

  // Multi-phrase pool: exclude `current` only when it is actually a member.
  const candidates =
    current !== null && pool.includes(current)
      ? pool.filter((phrase) => phrase !== current)
      : pool;

  const index = clampIndex(random(), candidates.length);
  return candidates[index];
}

/**
 * Resolve the Message_Pool that corresponds to a working-hours state:
 * the Affirmative_Pool for IN_HOURS and the Dismissive_Pool for OUT_OF_HOURS.
 *
 * @param state The reported working-hours state.
 * @param pools The available message pools.
 * @returns The pool matching `state`.
 */
export function poolForState(
  state: WorkingHoursState,
  pools: MessagePools
): readonly string[] {
  return state === "IN_HOURS" ? pools.affirmative : pools.dismissive;
}

/**
 * Map a random value in [0, 1) to a valid array index in [0, length).
 * Guards against `random()` returning exactly 1 (or slightly out of range)
 * so the result is always a valid index.
 */
function clampIndex(value: number, length: number): number {
  const index = Math.floor(value * length);
  if (index < 0) {
    return 0;
  }
  if (index >= length) {
    return length - 1;
  }
  return index;
}
