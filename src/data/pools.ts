/**
 * Static message data for Should You Be Working?
 *
 * The Affirmative_Pool is shown IN_HOURS and the Dismissive_Pool is shown
 * OUT_OF_HOURS. Each pool contains at least three distinct phrases
 * (Requirements 3.1, 3.2) and the two pools share no common phrase
 * (Requirement 3.6). The fallback message is shown when the state is
 * unavailable or the resolved pool is empty (Requirement 2.5).
 *
 * Two additional conflict pools cover the "forced answer via shared link"
 * feature: the Conflict_Should_But_No pool is shown when the schedule says
 * work (IN_HOURS) but the shared link forced "no", and the Conflict_No_But_Yes
 * pool is shown when the schedule says rest (OUT_OF_HOURS) but the shared link
 * forced "yes".
 */

import type { MessagePools } from "../core/types";

/** Humorous affirmative phrases shown IN_HOURS (Requirement 3.1). */
export const AFFIRMATIVE_POOL = [
  "Technically most probably, yes.",
  "Maybe, but nobody specified how hard...",
  "Only contractually...",
  "Quite probably",
  "Well hobbies don't pay for themselves",
  "Afraid so.",
  "Depends, what's it like outside?",
  "Alas poor you..."
] as const;

/** Derisive dismissive phrases shown OUT_OF_HOURS (Requirements 3.2, 3.6). */
export const DISMISSIVE_POOL = [
  "NO YOU MUG, LOG OFF",
  "ABSOLUTELY NOT",
  "NOPE",
  "HOW DO YOU NOT KNOW?",
  "NO, GO TOUCH GRASS",
  "WORK ON YOUR BOUNDARIES, NOT THIS BULLSHIT",
  "NOT RIGHT NOW!",
  "NOT YOUR MONKEY, NOT YOUR CIRCUS",
  "SHUT THE LAPTOP. NOW.",
  "NO. AND STOP CHECKING.",
  "GO HOME. OR STAY HOME. JUST STOP WORKING.",
  "THE COMPANY WILL SURVIVE WITHOUT YOU."
] as const;

/** Shown when the schedule says work (IN_HOURS) but the shared link forced "no". */
export const CONFLICT_SHOULD_BUT_NO_POOL = [
  "MAYBE, BUT YOUR MATE SAYS OTHERWISE",
  "THE SCHEDULE SAYS PROBABLY. YOUR FRIEND SAYS NO!",
  "YOU SHOULD BE, BUT SOMEONE WANTS YOU TO HAVE A LIFE",
  "YES ACCORDING TO THE CLOCK. NO ACCORDING TO WHOEVER SENT THIS.",
  "YOUR FRIEND THINKS YOU DESERVE A BREAK. TAKE THE HINT.",
] as const;

/** Shown when the schedule says rest (OUT_OF_HOURS) but the shared link forced "yes". */
export const CONFLICT_NO_BUT_YES_POOL = [
  "Normally no, but whoever sent you this is a boot-licker.",
  "Normally no, but whoever sent you this is a killjoy.",
  "Normally no, but whoever sent you this chose violence.",
  "No, but someone out there wants you to suffer.",
  "The schedule says rest. Your friend says grind.",
  "You're off the clock, but someone clearly hates you.",
] as const;

/** Shown when no state or pool is available (Requirement 2.5). */
export const FALLBACK_MESSAGE = "Hmm, we can't tell right now.";

/** The pools grouped for the Message_Selector. */
export const MESSAGE_POOLS: MessagePools = {
  affirmative: AFFIRMATIVE_POOL,
  dismissive: DISMISSIVE_POOL,
  conflictShouldButNo: CONFLICT_SHOULD_BUT_NO_POOL,
  conflictNoButYes: CONFLICT_NO_BUT_YES_POOL,
};
