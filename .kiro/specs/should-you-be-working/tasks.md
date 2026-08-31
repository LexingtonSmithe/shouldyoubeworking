# Implementation Plan: Should You Be Working?

## Overview

This plan implements a static, client-side TypeScript SPA using Vite (vanilla-ts) and plain DOM, with Vitest + fast-check for testing. Work proceeds from project scaffolding and core types, through the pure core (Schedule_Evaluator, Message_Selector, preference resolution), the impure adapters (Clock, RandomSource, PreferenceStore, TimezoneProvider), and finally the UI controller and rendering. Property-based tests validate the nine correctness properties of the pure core; example/unit and jsdom integration tests cover static-data invariants, fallback rendering, persistence side effects, and event wiring. Each step builds on the previous ones and ends with wiring everything together in `main.ts`.

## Tasks

- [x] 1. Scaffold project and define core types and static data
  - [x] 1.1 Set up Vite vanilla-ts project and test tooling
    - Initialize a Vite project using the vanilla-ts template (package.json, tsconfig.json, vite.config, index.html entry)
    - Add and configure Vitest with the `jsdom` environment and add fast-check as a dev dependency
    - Create the source directory structure (e.g. `src/core/`, `src/adapters/`, `src/data/`) and a test setup that supports both node and jsdom tests
    - _Requirements: 2.4_

  - [x] 1.2 Define core types and interfaces
    - Create `src/core/types.ts` with `WorkingHoursState`, `EvaluationResult`, `ThemeId`, `Preferences`, `MessagePools`, and `AppState`
    - Create the adapter interfaces `Clock`, `RandomSource`, `PreferenceStore`, `TimezoneProvider`
    - _Requirements: 1.5, 7.3_

  - [x] 1.3 Define static message pools and fallback message
    - Create `src/data/pools.ts` exporting `AFFIRMATIVE_POOL` (>= 3 distinct phrases), `DISMISSIVE_POOL` (>= 3 distinct phrases, disjoint from affirmative), and `FALLBACK_MESSAGE`
    - Export a `MessagePools` constant grouping the two pools
    - _Requirements: 3.1, 3.2, 3.6, 2.5_

  - [ ]* 1.4 Write unit tests for pool invariants
    - Assert each pool has at least three distinct phrases and the two pools are disjoint
    - _Requirements: 3.1, 3.2, 3.6_

- [x] 2. Implement the Schedule_Evaluator (pure core)
  - [x] 2.1 Implement `evaluateSchedule(now, timezone)`
    - Create `src/core/schedule.ts` using `Intl.DateTimeFormat` with `timeZone` and `formatToParts` to derive weekday/hour/minute/second in the timezone
    - Normalize hour `"24"` to `0`; treat weekends as OUT_OF_HOURS; treat weekday time in `[09:00:00, 17:00:00)` as IN_HOURS and otherwise OUT_OF_HOURS
    - Detect invalid/unresolvable timezone via `RangeError` and return `{ state: "OUT_OF_HOURS", timezoneUnresolved: true }`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

  - [ ]* 2.2 Write property test: weekday in-hours evaluates to IN_HOURS
    - **Property 1: For any weekday and any local time in [09:00:00, 17:00:00), evaluating the instant in a valid timezone reports IN_HOURS**
    - Tag: `Feature: should-you-be-working, Property 1: Weekday in-hours evaluates to IN_HOURS`
    - Include boundary edge cases `09:00:00` and `16:59:59`; run min 100 iterations with fast-check
    - **Validates: Requirements 1.1, 1.2**

  - [ ]* 2.3 Write property test: weekday outside window evaluates to OUT_OF_HOURS
    - **Property 2: For any weekday and any local time before 09:00:00 or at/after 17:00:00, evaluating the instant in a valid timezone reports OUT_OF_HOURS**
    - Tag: `Feature: should-you-be-working, Property 2: Weekday outside the window evaluates to OUT_OF_HOURS`
    - Include boundary edge cases `08:59:59` and `17:00:00`; run min 100 iterations with fast-check
    - **Validates: Requirements 1.1, 1.3**

  - [ ]* 2.4 Write property test: weekends always evaluate to OUT_OF_HOURS
    - **Property 3: For any Saturday or Sunday and any local time-of-day, evaluating the instant in a valid timezone reports OUT_OF_HOURS**
    - Tag: `Feature: should-you-be-working, Property 3: Weekends always evaluate to OUT_OF_HOURS`
    - Run min 100 iterations with fast-check
    - **Validates: Requirements 1.4**

  - [ ]* 2.5 Write property test: unresolvable timezone yields OUT_OF_HOURS with indication
    - **Property 4: For any non-resolvable IANA timezone string and any instant, evaluateSchedule returns state OUT_OF_HOURS and timezoneUnresolved = true**
    - Tag: `Feature: should-you-be-working, Property 4: Unresolvable timezone yields OUT_OF_HOURS with indication`
    - Generate garbage, empty, and near-miss timezone strings; run min 100 iterations with fast-check
    - **Validates: Requirements 1.5**

- [x] 3. Implement the Message_Selector (pure core)
  - [x] 3.1 Implement `selectMessage(pool, current, random)` and `poolForState`
    - Create `src/core/selector.ts`: empty pool -> `null`; single-phrase pool -> that phrase; multi-phrase pool with `current` in pool -> uniform pick excluding `current`; otherwise uniform pick from whole pool
    - Implement `poolForState(state, pools)` returning the affirmative pool for IN_HOURS and dismissive pool for OUT_OF_HOURS
    - _Requirements: 2.2, 2.3, 3.3, 3.4, 4.4, 4.5, 5.4, 2.5_

  - [ ]* 3.2 Write property test: selected message matches the working-hours state
    - **Property 5: For any working-hours state and any random source, the produced phrase is a member of the pool corresponding to that state**
    - Tag: `Feature: should-you-be-working, Property 5: Selected message matches the working-hours state`
    - Run min 100 iterations with fast-check
    - **Validates: Requirements 2.2, 2.3, 3.3, 3.4, 5.4**

  - [ ]* 3.3 Write property test: an empty pool produces no phrase
    - **Property 6: For any currently displayed phrase, selecting from an empty pool returns null**
    - Tag: `Feature: should-you-be-working, Property 6: An empty pool produces no phrase (fallback trigger)`
    - Run min 100 iterations with fast-check
    - **Validates: Requirements 2.5**

  - [ ]* 3.4 Write property test: multi-phrase pools never immediately repeat
    - **Property 7: For any pool with >= 2 distinct phrases, any current phrase that is a member, and any random source, a new selection is a member of the pool and differs from the current phrase**
    - Tag: `Feature: should-you-be-working, Property 7: Multi-phrase pools never immediately repeat`
    - Run min 100 iterations with fast-check
    - **Validates: Requirements 4.4**

  - [ ]* 3.5 Write property test: single-phrase pools retain the phrase
    - **Property 8: For any single-phrase pool, any current phrase, and any random source, a new selection returns that single phrase**
    - Tag: `Feature: should-you-be-working, Property 8: Single-phrase pools retain the phrase`
    - Run min 100 iterations with fast-check
    - **Validates: Requirements 4.5**

- [x] 4. Implement preference resolution (pure core)
  - [x] 4.1 Implement `resolvePreferences(raw, browserTimezone, isValidTimezone)`
    - Create `src/core/preferences.ts`: for timezone, use valid stored value, else valid browser timezone, else `"UTC"`; for theme, use valid stored value (`"light"`/`"dark"`), else `"light"`
    - Validate each field independently so an invalid field does not discard the other; treat `null` raw as full defaults; never throw
    - _Requirements: 5.5, 5.6, 6.4, 7.4, 7.5, 7.6, 7.7_

  - [ ]* 4.2 Write property test: preference resolution is total and respects precedence
    - **Property 9: For any raw stored value (null, missing fields, invalid data) resolvePreferences returns valid timezone and theme following precedence rules and never throws**
    - Tag: `Feature: should-you-be-working, Property 9: Preference resolution is total and respects precedence`
    - Generate arbitrary raw objects plus browser-timezone present/absent; run min 100 iterations with fast-check
    - **Validates: Requirements 5.5, 5.6, 6.4, 7.4, 7.5, 7.6, 7.7**

- [x] 5. Checkpoint - Ensure all core tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement impure adapters
  - [x] 6.1 Implement Clock and RandomSource adapters
    - Create `src/adapters/clock.ts` returning `new Date()` from `now()`
    - Create `src/adapters/random.ts` returning `Math.random()` from `next()`
    - _Requirements: 2.1, 3.3, 3.4_

  - [x] 6.2 Implement PreferenceStore adapter over localStorage
    - Create `src/adapters/preferenceStore.ts`: `load()` reads and JSON-parses the `"sybw:preferences"` key, returning `null` when access throws or the payload is unparseable
    - `save(prefs)` writes JSON and returns `false` when the write throws (e.g. quota exceeded, disabled storage)
    - _Requirements: 7.1, 7.2, 7.3, 7.7_

  - [ ]* 6.3 Write unit tests for PreferenceStore adapter
    - Test load returns null on throw and on malformed JSON; test save returns false when write throws and true on success
    - _Requirements: 7.3, 7.7_

  - [x] 6.4 Implement TimezoneProvider adapter
    - Create `src/adapters/timezoneProvider.ts`: `browserTimezone()` from `Intl.DateTimeFormat().resolvedOptions().timeZone` (null when unavailable); `isValid(tz)` by constructing `Intl.DateTimeFormat` and catching `RangeError`; `supportedTimezones()` from `Intl.supportedValuesOf("timeZone")` with a curated fallback list
    - _Requirements: 5.1, 5.5, 5.6_

  - [ ]* 6.5 Write unit tests for TimezoneProvider adapter
    - Test `isValid` accepts known IANA zones and rejects garbage; test `supportedTimezones` returns a non-empty list and `browserTimezone` handling
    - _Requirements: 5.1, 5.5_

- [x] 7. Implement UI controller and rendering
  - [x] 7.1 Build the HTML structure and theme styling
    - Define the DOM in `index.html`: Display_Area, timezone select control, theme control, and notice regions for timezone-unresolved and save-failure indications
    - Create `src/styles.css` using CSS custom properties with light and dark theme variables switched via `data-theme` on the root element
    - _Requirements: 6.1, 6.2_

  - [x] 7.2 Implement rendering helpers
    - Create `src/ui/render.ts`: render exactly one message into the Display_Area (using `FALLBACK_MESSAGE` when selection is null so the area is never empty), apply the theme via `document.documentElement.dataset.theme`, and toggle the timezone-unresolved and save-failure indications
    - Populate the timezone select from `TimezoneProvider.supportedTimezones()`
    - _Requirements: 2.5, 3.5, 5.1, 6.3, 1.5, 7.3_

  - [ ]* 7.3 Write unit tests for rendering helpers (jsdom)
    - Test that a null selection renders `FALLBACK_MESSAGE` and a non-empty Display_Area; test theme application sets `data-theme`; test save-failure and timezone-unresolved indications toggle
    - _Requirements: 2.5, 6.3, 7.3, 1.5_

  - [x] 7.4 Implement controller initial load sequence
    - Create `src/main.ts`: resolve preferences (load store -> `resolvePreferences`), apply theme, evaluate schedule with the clock and Active_Timezone, select a message via `poolForState`/`selectMessage`, and render within the load budget; initialize `AppState`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 6.4, 7.4, 7.5, 7.6, 7.7_

  - [x] 7.5 Wire event listeners for new-message, timezone, and theme changes
    - Add `keydown` (spacebar) and page `click` handlers that re-evaluate state and select a new message, updating the Display_Area
    - Add timezone `change` handler that sets Active_Timezone, persists via the store (setting `saveFailed` and showing the indication on failure while keeping the session selection), re-evaluates, and renders a matching-pool message
    - Add theme `change` handler that applies the theme to the whole UI and persists it with the same save-failure handling
    - _Requirements: 4.1, 4.2, 4.3, 5.2, 5.3, 5.4, 6.2, 6.3, 7.1, 7.2, 7.3_

- [x] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Integration tests and final wiring (jsdom)
  - [ ]* 9.1 Write integration test for initial load rendering
    - Assert initial load evaluates state without interaction and shows exactly one message within the Display_Area
    - _Requirements: 2.1, 2.4, 3.5_

  - [ ]* 9.2 Write integration test for new-message events
    - Simulate spacebar keypress and page click; assert each triggers re-evaluation and a new selection, replacing the Display_Area content
    - _Requirements: 4.1, 4.2, 4.3_

  - [ ]* 9.3 Write integration test for timezone control
    - Assert the timezone control is populated from the provider list; selecting a timezone updates Active_Timezone, re-evaluates, renders a matching-pool message, and persists
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 7.1_

  - [ ]* 9.4 Write integration test for theme control
    - Assert selecting a theme applies `data-theme` to the root element and persists the choice
    - _Requirements: 6.2, 6.3, 7.2_

  - [ ]* 9.5 Write integration test for save-failure and restore-on-load
    - With a store whose `save()` returns false, assert the session selection is retained and the save-failure indication is shown; assert valid saved timezone and theme are applied on load and that missing/invalid values and an unavailable store fall back to defaults
    - _Requirements: 7.3, 7.4, 7.5, 7.6, 7.7_

- [x] 10. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP.
- Each task references specific requirements for traceability.
- Checkpoints ensure incremental validation.
- Property tests (Properties 1-9) validate universal correctness of the pure core using fast-check with a minimum of 100 iterations each, tagged `Feature: should-you-be-working, Property {number}: {property_text}`.
- Example/unit and jsdom integration tests cover static-data invariants, rendering, persistence side effects, and event wiring per the design's Testing Strategy.
- Timing budgets are synchronous in-memory operations well within limits and are not property-tested.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["1.3", "2.1", "3.1", "4.1", "6.1", "6.2", "6.4"] },
    { "id": 3, "tasks": ["1.4", "2.2", "2.3", "2.4", "2.5", "3.2", "3.3", "3.4", "3.5", "4.2", "6.3", "6.5", "7.1"] },
    { "id": 4, "tasks": ["7.2"] },
    { "id": 5, "tasks": ["7.3", "7.4"] },
    { "id": 6, "tasks": ["7.5"] },
    { "id": 7, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5"] }
  ]
}
```
