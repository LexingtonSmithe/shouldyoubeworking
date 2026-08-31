# Design Document

## Overview

Should You Be Working? is a client-side, static site (now a small multi-page site rather than strictly single-page) that answers "should you be working?" by comparing the current time in a chosen timezone against a fixed work schedule (09:00:00 inclusive to 17:00:00 exclusive, Monday–Friday). In-hours it shows a humorous affirmative phrase; out-of-hours it shows a derisive dismissive phrase. When the active timezone is a United Kingdom zone, schedule evaluation also treats England & Wales bank holidays as full non-working days (like weekends), reporting out-of-hours for the entire day. Visitors can request a new message (spacebar or click), change the timezone, and change the theme, with preferences persisted across visits. Visitors can also share a link that forces the answer to Yes or No via an `answer` query parameter; the schedule state and this forced answer are two independent inputs whose combination selects the displayed pool, and when the forced answer conflicts with the schedule a distinct conflict message is shown.

Beyond the core answer, the site adds several presentation and navigation features:

- **Timestamp line.** Above the question a human-readable line ("The time is HH:MM on a Monday. So.") reports the current time and weekday in the Active_Timezone, emphasizing the time and day and appending a bank-holiday note when applicable. It updates on load, on every re-render, and on a live minute tick.
- **Dynamic browser tab.** The tab title and favicon reflect the resolved yes/no answer (a green check for yes, a red cross for no), updating on every render.
- **OS-aware theme with a no-flash pre-paint script.** The default theme follows the OS `prefers-color-scheme` preference on first visit and live-updates with OS changes until the visitor picks a theme; a tiny synchronous inline `<head>` script applies the resolved theme before first paint to avoid a flash of the wrong theme when navigating between pages.
- **Keyboard shortcuts.** Space requests a new message, Left/Right select Yes/No, Enter confirms the focused Yes/No/Share control, and "C" copies the share link.
- **Second page (`/needhelp`).** A static Help page linked from the main page lists work-life-balance recommendations and shares the theme; it has no working-hours logic.

The application has no backend. All evaluation, message selection, and persistence happen in the browser, making it deployable as a purely static site (HTML, CSS, JS on any static host or CDN). It builds as a multi-page site (`index.html` + `needhelp.html`).

### Design Goals

- **Lightweight and static.** No server, no runtime framework dependency required for core logic. Ship a small bundle that loads and renders the initial answer well within the 1-second budget.
- **Correct timezone handling without heavy libraries.** Use the built-in `Intl.DateTimeFormat` API with a `timeZone` option to derive the weekday, hour, and minute in the Active_Timezone. This avoids bundling a date library (e.g. moment-timezone, ~200KB+) since browsers already carry the IANA tz database.
- **Pure, testable core.** The Schedule_Evaluator and Message_Selector are pure functions. Time, randomness, and storage are injected so the core logic is deterministic and property-testable.
- **Graceful degradation.** Timezone resolution failure, empty pools, and an unavailable/failing Preference_Store all resolve to safe defaults without leaving the UI in a broken or empty state.

### Recommended Stack

A pragmatic, lightweight stack for a static site:

- **Language:** TypeScript. Gives type safety around the state model and pool contracts; compiles to plain JS.
- **Build tool:** [Vite](https://vitejs.dev/) with the vanilla-ts template. Fast dev server, tiny production output, first-class static-site build (`vite build` emits static assets).
- **UI:** Plain DOM / vanilla TypeScript. The UI surface is small (one message area, a timezone select, a theme toggle). No component framework is needed, which keeps the bundle minimal and load time fast. (A framework like Preact/React would be acceptable but is not warranted here.)
- **Styling:** CSS with custom properties (CSS variables) for theming. Themes switch by setting a `data-theme` attribute on the root element; variables cascade to the whole UI.
- **Testing:** [Vitest](https://vitest.dev/) for the runner and [fast-check](https://github.com/dubzzz/fast-check) for property-based testing. Both integrate cleanly with a Vite/TypeScript project.

Rationale: the core logic (schedule evaluation, message selection) is pure and highly amenable to property-based testing, while the DOM wiring is thin. Vanilla TS + Vite keeps the deliverable a genuinely static, dependency-light site as the requirements intend.

## Architecture

The application is organized into a pure **core** (deterministic logic), a set of **adapters** for browser capabilities (clock, storage, timezone discovery, randomness), and a thin **UI/controller** layer that wires events to the core and renders results.

```mermaid
graph TD
    subgraph UI Layer
        A[index.html + main.ts<br/>Controller]
        DA[Display_Area]
        TZ[Timezone Control]
        TH[Theme Control]
        NB[Save-failure / TZ-failure notice]
    end

    subgraph Core (pure)
        SE[Schedule_Evaluator]
        MS[Message_Selector]
        POOLS[Message Pools<br/>Affirmative / Dismissive]
        PREF[Preference resolution / validation]
    end

    subgraph Adapters (impure, injected)
        CLK[Clock<br/>now: Date]
        RNG[Random source]
        STORE[Preference_Store<br/>localStorage adapter]
        TZD[Timezone discovery<br/>Intl.DateTimeFormat]
    end

    A -->|now, activeTimezone| SE
    SE -->|WorkingHoursState| MS
    MS -->|selected phrase| A
    MS --> POOLS
    A --> DA
    TZ --> A
    TH --> A
    A --> NB

    A --> CLK
    A --> RNG
    A --> STORE
    A --> TZD
    A --> PREF
    STORE --> PREF
```

### Data Flow

**Initial load (Requirements 2, 5, 6, 7):**

1. Controller reads preferences via the Preference_Store adapter.
2. Preference resolution validates the stored timezone and theme; missing/invalid/unavailable values fall back to defaults (timezone → browser timezone, else UTC; theme → the OS `prefers-color-scheme` preference via `themeQuery.prefersDark()`, else light).
3. The resolved theme is applied to the root element (the no-flash inline `<head>` script has already applied the same value before first paint).
4. The Schedule_Evaluator evaluates the current state using the injected clock, the resolved Active_Timezone, and the Holiday_Provider's synchronous `current()` set. Using `current()` (bundled/cached data) keeps the initial evaluation synchronous and within the 1-second render budget.
5. The Message_Selector picks a phrase from the pool matching the state (or the controller shows a fallback message if the state is unavailable or the pool is empty).
6. The message is rendered to the Display_Area, within 1 second of initial render.
7. After the initial render, a fire-and-forget `HolidayProvider.refresh()` freshens the bank-holiday set from the network in the background (never blocking the render). When it resolves, the controller re-evaluates the current instant; if the day's working-hours state has effectively changed (the current phrase no longer belongs to the correct pool), it selects and re-renders a message from the now-correct pool. If the state is unchanged, the display is left alone to avoid a distracting swap (Requirement 1.9).

**New message request (Requirement 4):**

1. A spacebar keypress or a page click triggers the controller.
2. The Schedule_Evaluator re-evaluates the current state.
3. The Message_Selector selects a new phrase, excluding the current phrase when the pool has more than one phrase, retaining it when the pool has exactly one.
4. The Display_Area is updated within 500ms.

**Timezone change (Requirements 5, 7):**

1. Visitor selects a timezone from the control.
2. Controller sets Active_Timezone, persists it (with save-failure handling), re-evaluates state within 1 second, and renders a message from the matching pool.

**Theme change (Requirements 6, 7):**

1. Visitor selects a theme.
2. Controller applies it to the whole UI within 1 second and persists it (with save-failure handling).

**Forced answer / link sharing (Requirement 8):**

1. On load, the controller reads the query string via `LocationProvider.search()` and calls `parseAnswerParam` to derive the session `forcedAnswer` (`"yes"`, `"no"`, or `null` for missing/invalid). This is stored in `AppState.forcedAnswer`.
2. When rendering, the controller resolves the pool via `resolveDisplayMode(state, state.forcedAnswer)` + `poolForDisplayMode`, so a forced answer that disagrees with the schedule renders from the matching Conflict_Pool, and one that agrees (or is absent) renders from the normal pool.
3. Because the forced answer lives in session state, it is reused on every new-message request (spacebar/click) and timezone change: those handlers re-evaluate the schedule and re-resolve the display mode against the retained `forcedAnswer` (Requirement 8.8).
4. Clicking the Yes or No toggle sets `AppState.forcedAnswer` to the chosen value, reflects the toggle's selected/not-selected state in the Share_Control, and re-renders the Display_Area from the newly resolved pool (Requirements 8.9, 8.10).
5. Clicking Share builds the shareable URL by taking `LocationProvider.href()` and setting its `answer` search param to `answerParamValue(forcedAnswer)`, then hands it to `Sharer.share`. On `"copied"` it shows a transient "Copied to clipboard" confirmation that auto-fades; on `"unavailable"` it shows the link for manual copying. If no answer is selected, it prompts "Pick Yes or No first" and copies nothing (Requirements 8.11–8.13). Clicks within the Share_Control are excluded from the page-click new-message handler so selecting share controls is not double-handled.

**Timestamp (Requirement 11):**

1. On load and on every re-evaluation, the controller computes the holiday flag via `isBankHolidayOn(now, activeTimezone, holidayProvider.current())` and renders `formatTimestamp(now, activeTimezone, isHoliday)` into `#timestamp` via `renderTimestamp` (DOM nodes, not `innerHTML`).
2. A `window.setInterval` minute tick (~60s) re-renders the line so the displayed time stays current without interaction; the interval id is captured and cleared by the disposer.

**Browser tab (Requirement 9):**

1. Every render resolves the `DisplayMode`, maps it to yes/no via `answerForDisplayMode`, and calls `renderTabState`, which sets `document.title` and regenerates the favicon (green check / red cross) via a canvas data URL. When a 2d canvas context is unavailable the favicon step is skipped and the title is still set.

**Keyboard shortcuts (Requirement 12):**

1. A single document `keydown` listener maps Space → new message (prevent scroll), Left/Right → select Yes/No, Enter → confirm only the focused Yes/No/Share control, and "C" → copy the share link (guarded against modifiers and form-field focus, reusing the Share handler).

**OS theme live-update (Requirements 6.4–6.6):**

1. On load, `resolvePreferences` is called with `themeQuery.prefersDark()` so the default theme follows the OS when there is no valid stored theme.
2. The controller subscribes with `themeQuery.onChange(...)`; while `themeIsUserChosen` is false, an OS change applies the matching theme (without persisting). A valid stored theme or a toggle click sets `themeIsUserChosen`, after which OS changes are ignored. The subscription's unsubscribe is folded into the disposer.

**Help page (`/needhelp`) (Requirement 10):**

1. The main page links to `/needhelp` via a plain anchor (`#need-help`), which is excluded from the page-click new-message handler.
2. `needhelp.ts`'s `initNeedHelp` resolves + applies the shared theme (same key and precedence as the main page), renders the book list from `BOOK_RECOMMENDATIONS`, and wires the theme toggle and OS live-update. A Back anchor returns to `"/"`. No schedule/answer logic runs on this page.

### Timezone Evaluation Strategy

To determine weekday/hour/minute in the Active_Timezone without a heavy dependency, the Schedule_Evaluator uses `Intl.DateTimeFormat` with `timeZone` set to the Active_Timezone and `formatToParts` to extract the components:

```ts
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: activeTimezone,
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
}).formatToParts(now);
```

- The `weekday` part yields the day of week in the target zone.
- The `hour`/`minute`/`second` parts (with `hour12: false`) yield 24-hour local time in the target zone. Note `hour: "2-digit"` can return `"24"` at midnight in some engines; the evaluator normalizes `"24"` to `0`.
- Timezone validity is checked by constructing the formatter and catching the `RangeError` that browsers throw for an unknown `timeZone`. This is how the "timezone cannot be resolved" path (Requirement 1.5) is detected.

This keeps the core pure: the current instant (`now: Date`) is injected, and the only environmental dependency is the `Intl` API, which is universally available in modern browsers.

**UK bank-holiday handling.** `evaluateSchedule` accepts an optional `holidays` set (`ReadonlySet<string>` of local `"YYYY-MM-DD"` dates). When the set is supplied and non-empty, the Active_Timezone is a UK zone (per the `isUkTimezone` helper), and the resolved local calendar date is a member of the set, the day is treated exactly like a weekend: it reports `OUT_OF_HOURS` regardless of the time of day (Requirement 1.6). For non-UK zones the set is ignored entirely (Requirement 1.7), and omitting the argument preserves the original two-argument behavior. The holiday dates are passed in rather than fetched so the core stays pure — it never derives or retrieves them itself. The local date is derived from the same `formatToParts` call (adding `year`/`month`/`day` parts) so it is consistent with the weekday/time evaluation. `isUkTimezone(timezone: string): boolean` is a pure string predicate that recognizes the IANA UK zones (Europe/London, Europe/Belfast, Europe/Guernsey, Europe/Jersey, Europe/Isle_of_Man) and the legacy aliases `GB` and `GB-Eire`, matched case-insensitively.

## Components and Interfaces

### Core types

```ts
type WorkingHoursState = "IN_HOURS" | "OUT_OF_HOURS";

interface EvaluationResult {
  state: WorkingHoursState;
  // true when the Active_Timezone could not be resolved and the result
  // defaulted to OUT_OF_HOURS (Requirement 1.5).
  timezoneUnresolved: boolean;
}

type ThemeId = "light" | "dark";

interface Preferences {
  timezone: string; // IANA timezone name
  theme: ThemeId;
}

// A forced yes/no answer supplied via a shared link, or null when none.
type ForcedAnswer = "yes" | "no" | null;

// Which pool to display, derived from the schedule state + the forced answer.
type DisplayMode =
  | "AFFIRMATIVE"
  | "DISMISSIVE"
  | "CONFLICT_SHOULD_BUT_NO" // schedule says work (IN_HOURS) but forced = no
  | "CONFLICT_NO_BUT_YES"; // schedule says rest (OUT_OF_HOURS) but forced = yes
```

The schedule state (`WorkingHoursState`) and the `ForcedAnswer` are two independent inputs; their combination resolves to a single `DisplayMode` (see `resolveDisplayMode` below), which in turn selects a pool.

The timestamp line is described by an ordered list of styled text runs:

```ts
// A styled run of text in the timestamp line (see formatTimestamp).
interface TimestampSegment {
  text: string;
  style?: "bold" | "underline"; // bold time/day; underlined bank-holiday clause
}
```

Two additional pure helpers round out the core:

- `resolvePreferences` gained an optional `prefersDark?: boolean` parameter, used **only** as the theme fallback when there is no valid stored theme (a valid stored theme still wins). See "Preference resolution" below.
- `answerForDisplayMode(mode: DisplayMode): "yes" | "no"` maps a resolved `DisplayMode` to the effective yes/no answer used by the browser tab (`AFFIRMATIVE`/`CONFLICT_NO_BUT_YES` → `"yes"`; `DISMISSIVE`/`CONFLICT_SHOULD_BUT_NO` → `"no"`).

### Schedule_Evaluator

Pure function that maps an instant + timezone to a working-hours state.

```ts
/**
 * Evaluate whether `now`, interpreted in `timezone`, falls within Working_Hours.
 * Working_Hours = [09:00:00, 17:00:00) on Mon–Fri, in the given timezone.
 * If `timezone` cannot be resolved, returns OUT_OF_HOURS with timezoneUnresolved=true.
 * When `holidays` is supplied and `timezone` is a UK zone, dates in the set are
 * treated as full non-working days (OUT_OF_HOURS all day), like weekends.
 */
function evaluateSchedule(
  now: Date,
  timezone: string,
  holidays?: ReadonlySet<string>
): EvaluationResult;
```

Behavior:
- Resolves local weekday/hour/minute/second (and year/month/day) in `timezone` via `Intl.DateTimeFormat`.
- Invalid/unresolvable `timezone` → `{ state: "OUT_OF_HOURS", timezoneUnresolved: true }` (Requirement 1.5).
- UK bank holiday: when `holidays` is non-empty, `isUkTimezone(timezone)` is true, and the resolved local `"YYYY-MM-DD"` date is in the set → `OUT_OF_HOURS` regardless of time of day (Requirement 1.6). For non-UK zones the set is ignored (Requirement 1.7).
- Weekend (Saturday/Sunday) → `OUT_OF_HOURS` (Requirement 1.4).
- Weekday with local time in `[09:00:00, 17:00:00)` → `IN_HOURS` (Requirements 1.1, 1.2).
- Weekday with local time `< 09:00:00` or `>= 17:00:00` → `OUT_OF_HOURS` (Requirement 1.3).

A pure helper classifies UK zones for the holiday check:

```ts
/** True when `timezone` is a UK IANA zone or legacy alias (case-insensitive). */
function isUkTimezone(timezone: string): boolean;
```

Recognized zones: `Europe/London`, `Europe/Belfast`, `Europe/Guernsey`, `Europe/Jersey`, `Europe/Isle_of_Man`, plus legacy aliases `GB` and `GB-Eire`.

### Message pools

```ts
interface MessagePools {
  affirmative: readonly string[]; // shown IN_HOURS
  dismissive: readonly string[]; // shown OUT_OF_HOURS
  conflictShouldButNo: readonly string[]; // IN_HOURS but forced "no"
  conflictNoButYes: readonly string[]; // OUT_OF_HOURS but forced "yes"
}
```

Pools are defined as constants. The Affirmative_Pool and Dismissive_Pool each contain at least three distinct phrases and share no common phrase (Requirements 3.1, 3.2, 3.6). A build-time/test-time assertion guards these invariants. In addition to the two schedule pools, `MessagePools` includes the two Conflict_Pools (`conflictShouldButNo`, `conflictNoButYes`) shown when the Forced_Answer disagrees with the schedule (Requirement 8).

### Message_Selector

Pure function; randomness injected as `random: () => number` in `[0, 1)`.

```ts
/**
 * Select a phrase from `pool` for a fresh selection.
 * - Empty pool -> null (caller shows fallback).
 * - Single-phrase pool -> that phrase (retain), even if it equals `current`.
 * - Multi-phrase pool -> a phrase != `current` when `current` is in the pool.
 */
function selectMessage(
  pool: readonly string[],
  current: string | null,
  random: () => number
): string | null;
```

Behavior:
- `pool.length === 0` → `null` (Requirement 2.5 fallback trigger).
- `pool.length === 1` → `pool[0]` (Requirement 4.5 retain).
- `pool.length > 1` and `current` is a member → uniformly pick from `pool` excluding `current` (Requirement 4.4 no-immediate-repeat).
- `pool.length > 1` and `current` is `null`/not a member → uniformly pick from the whole pool (initial selection, Requirements 2.2, 2.3, 3.3, 3.4).

A helper resolves the pool for a state:

```ts
function poolForState(state: WorkingHoursState, pools: MessagePools): readonly string[];
```

### Forced answer and display mode (pure core)

Two pure modules support the "forced answer via shared link" feature (Requirement 8). They are total, case-insensitive where relevant, and depend on no DOM/window APIs.

Parsing the shared-link parameter:

```ts
/**
 * Parse the `answer` query parameter into a ForcedAnswer. Accepts an optional
 * leading "?", is case-insensitive, trims whitespace, and returns null for a
 * missing, empty, or unrecognized value. Never throws.
 */
function parseAnswerParam(search: string): ForcedAnswer;

/** Serialize a ForcedAnswer to the query-param value ("yes" | "no"), or null. */
function answerParamValue(forced: ForcedAnswer): string | null;
```

Resolving which pool to show:

```ts
/**
 * Combine the schedule state and the forced answer into a DisplayMode.
 *  - forced null:  IN_HOURS -> AFFIRMATIVE;  OUT_OF_HOURS -> DISMISSIVE
 *  - forced "yes": IN_HOURS -> AFFIRMATIVE;  OUT_OF_HOURS -> CONFLICT_NO_BUT_YES
 *  - forced "no":  OUT_OF_HOURS -> DISMISSIVE; IN_HOURS -> CONFLICT_SHOULD_BUT_NO
 */
function resolveDisplayMode(state: WorkingHoursState, forced: ForcedAnswer): DisplayMode;

/** Resolve the Message_Pool for a DisplayMode. */
function poolForDisplayMode(mode: DisplayMode, pools: MessagePools): readonly string[];
```

`resolveDisplayMode` implements the truth table: when the forced answer is absent or agrees with the schedule the normal pool is chosen; when it disagrees the matching Conflict_Pool is chosen (Requirements 8.3–8.7). `poolForDisplayMode` then maps that mode onto the concrete pool in `MessagePools`. The controller uses these instead of `poolForState` once a Forced_Answer is in play.

### Timestamp (pure core)

Two pure helpers back the Timestamp_Line (Requirement 11). They depend only on the `Intl` API (no DOM/window) and are total: they never throw.

```ts
/**
 * Build the timestamp line as an ordered list of styled segments, evaluated in
 * `timezone`. The time (24-hour) and full weekday are emphasized in bold; when
 * `isBankHoliday` is true a ", which is a <u>bank holiday</u>. So." clause is
 * appended. On an unresolvable timezone it returns a single fallback segment
 * [{ text: "The time is unknown. So." }].
 */
function formatTimestamp(
  now: Date,
  timezone: string,
  isBankHoliday?: boolean
): TimestampSegment[];

/**
 * True when the local calendar date of `now` in `timezone` is a UK bank
 * holiday: `timezone` is a UK zone (isUkTimezone) AND the local "YYYY-MM-DD"
 * date is in `holidays`. Mirrors evaluateSchedule's date derivation so the
 * holiday clause stays consistent with the OUT_OF_HOURS decision. Returns false
 * on an unresolvable timezone or an empty/undefined set.
 */
function isBankHolidayOn(
  now: Date,
  timezone: string,
  holidays: ReadonlySet<string> | undefined
): boolean;
```

`formatTimestamp` uses `Intl.DateTimeFormat` (`weekday: "long"`, `hour: "2-digit"`, `minute: "2-digit"`, `hour12: false`) to derive the local weekday/time, normalizing a `"24"` hour to `"00"`. The controller computes the holiday flag with `isBankHolidayOn(now, timezone, holidayProvider.current())` and passes it in, keeping `formatTimestamp` free of any holiday lookup. The render layer (`renderTimestamp`) turns the segments into DOM nodes (`<b>`/`<u>`/text), never `innerHTML`.

### Answer for the browser tab (pure core)

```ts
/** Effective yes/no answer a DisplayMode represents, used for the tab title/favicon. */
function answerForDisplayMode(mode: DisplayMode): "yes" | "no";
```

Maps `AFFIRMATIVE` and `CONFLICT_NO_BUT_YES` to `"yes"`, and `DISMISSIVE` and `CONFLICT_SHOULD_BUT_NO` to `"no"` (Requirement 9). The controller feeds the result to `renderTabState`.

### Preference resolution

```ts
/** Validate a raw stored value into safe Preferences, applying defaults. */
function resolvePreferences(
  raw: Partial<Record<keyof Preferences, unknown>> | null,
  browserTimezone: string | null,
  isValidTimezone: (tz: string) => boolean,
  prefersDark?: boolean
): Preferences;
```

Behavior:
- Valid stored timezone → use it; else browser timezone if valid; else `"UTC"` (Requirements 5.5, 5.6, 7.4, 7.6).
- Valid stored theme (`"light"` | `"dark"`) → use it; else the OS color-scheme fallback (`prefersDark ? "dark" : "light"`); else `"light"` when `prefersDark` is omitted/false (Requirements 6.4, 7.5, 7.6). The optional `prefersDark` (from the `ThemeQuery` adapter) is used **only** as the theme fallback when there is no valid stored theme; a valid stored theme always wins, preserving the stored-theme precedence.
- `null` raw (store unavailable) → all defaults (timezone `"UTC"`; theme = the OS fallback, else `"light"`) (Requirement 7.7).

### Adapters (impure boundary)

```ts
interface Clock {
  now(): Date;
}

interface RandomSource {
  next(): number; // [0, 1)
}

interface PreferenceStore {
  load(): Partial<Preferences> | null; // null when unavailable/unreadable
  save(prefs: Preferences): boolean; // false on failure (Requirement 7.3)
}

interface TimezoneProvider {
  browserTimezone(): string | null; // Intl-reported zone, or null
  isValid(tz: string): boolean; // guards Intl.DateTimeFormat construction
  supportedTimezones(): string[]; // IANA list for the selection control
}

interface HolidayProvider {
  current(): ReadonlySet<string>; // synchronous best-effort dates (bundled + cached), available immediately
  refresh(): Promise<ReadonlySet<string>>; // fetch fresh dates; resolves to the updated set (or existing set on failure); never throws
}

interface LocationProvider {
  href(): string; // current full href, e.g. "https://site/app/?answer=yes"
  search(): string; // current query string incl. leading "?" (or "")
}

interface Sharer {
  // Copy a URL to the clipboard; resolves with a result, never rejects.
  //  - "copied": the URL was written to the clipboard.
  //  - "unavailable": the clipboard was not accessible.
  share(url: string): Promise<"copied" | "unavailable">;
}

interface ThemeQuery {
  prefersDark(): boolean; // true when the OS prefers a dark color scheme
  // Subscribe to OS color-scheme changes; returns an unsubscribe function.
  // No-op (returning a no-op unsubscribe) when matchMedia is unavailable.
  onChange(listener: (prefersDark: boolean) => void): () => void;
}
```

- `PreferenceStore` wraps `localStorage`. `load` returns `null` if `localStorage` access throws (e.g. disabled storage) or the payload is unparseable. `save` returns `false` when a write throws (e.g. quota exceeded) so the controller can show a save-failure indication while keeping the in-session selection.
- `TimezoneProvider.supportedTimezones()` uses `Intl.supportedValuesOf("timeZone")` where available, with a curated fallback list for older engines. `isValid` attempts to construct an `Intl.DateTimeFormat` with the zone and returns `false` on `RangeError`.
- `HolidayProvider` supplies England & Wales bank-holiday dates as local `"YYYY-MM-DD"` strings for the Schedule_Evaluator's UK holiday check. Scope is England & Wales only (not Scotland or Northern Ireland). The data source is the GOV.UK bank-holidays API (`https://www.gov.uk/bank-holidays.json`, `"england-and-wales"` division). A bundled static fallback list (`src/data/ukHolidays.ts`) seeds the set synchronously so `current()` always returns usable dates immediately — including offline and within the initial-render budget. `refresh()` fetches from GOV.UK and unions fresh dates over the fallback set (so static coverage is never lost), then resolves to the updated set. Graceful degradation: `refresh()` never throws — any network error, non-ok response, non-JSON body, or unexpected shape leaves the current set intact and resolves to it unchanged.
- `LocationProvider` reads the current page location (`href()` and `search()`) from `window.location`, guarding non-DOM environments (e.g. node-only tests) by returning empty strings so the pure `parseAnswerParam` can consume them harmlessly. The controller uses `search()` on load to read `?answer` and `href()` when building the shareable URL.
- `Sharer` copies a URL to the clipboard via `navigator.clipboard.writeText`. It is clipboard-only — it does **not** invoke the native share sheet (`navigator.share`). It is defensively coded so the promise never rejects: it resolves to `"copied"` on success and `"unavailable"` when `navigator`/`navigator.clipboard` is absent or `writeText` throws. On `"copied"` the controller shows a transient "Copied to clipboard" confirmation that auto-fades after a few seconds; on `"unavailable"` it surfaces the link for manual copying ("Copy this link: …") with no error (Requirements 8.11, 8.13).
- `ThemeQuery` (concrete `mediaThemeQuery`) reports the OS color-scheme preference via the `(prefers-color-scheme: dark)` media query and notifies subscribers when it changes. It guards environments without `window`/`matchMedia` (e.g. jsdom, SSR): `prefersDark()` returns `false` and `onChange` is a no-op returning a no-op unsubscribe. It supports both the standard `addEventListener("change", …)` and the legacy Safari `addListener` API. The controller feeds `prefersDark()` into `resolvePreferences` as the theme fallback and subscribes via `onChange` to live-update the theme while the visitor has not explicitly chosen one (Requirements 6.4–6.6).

### UI / Controller

`main.ts` orchestrates the main page:
- Initial load sequence (resolve prefs with `themeQuery.prefersDark()` → apply theme → read `?answer` → evaluate → render message + timestamp + tab state).
- Event listeners: `keydown` (keyboard shortcuts, below), page `click`, timezone `change`, theme toggle `click`, Yes/No toggle `click`, and Share `click`.
- Rendering the Display_Area, the Timestamp_Line, the browser tab state, the timezone-unresolved indication, the save-failure indication, and the transient share-status confirmation.
- Applying the theme via `document.documentElement.dataset.theme`. The theme control is a top-right sun/moon toggle button (flipping light↔dark) rather than a dropdown, and the timezone control is currently hidden from view but retained.

**Keyboard shortcuts** are handled by a single document `keydown` listener (Requirement 12):
- Space (`" "` / `code === "Space"`) → request a new message and `preventDefault()` to stop the page scroll.
- Left Arrow → select Yes; Right Arrow → select No (delegating to the Yes/No handlers).
- Enter → confirm **only** the currently focused control: if `document.activeElement` is the Yes toggle, the No toggle, or the Share button, run that control's action; otherwise do nothing (no default selection).
- "C" (upper/lower case, no Ctrl/Meta/Alt) → copy the share link (same behavior/guard as clicking Share, including the "Pick Yes or No first" prompt), unless focus is within an `INPUT`, `TEXTAREA`, or `SELECT`.

**Timestamp rendering.** `renderTimestampFor(state, deps)` computes the holiday flag (`isBankHolidayOn`) and renders `formatTimestamp(...)` via `renderTimestamp`. It runs on initial load and every re-evaluation (new message, timezone change, holiday refresh). A `window.setInterval` **minute tick** (~60s, guarded on `window`, cleared by the disposer) refreshes the line so the time stays current without interaction (Requirement 11).

**Browser tab.** Every render path calls `renderTabState(answerForDisplayMode(mode))`, which sets `document.title` and swaps the favicon (green check for yes, red cross for no) via a canvas data URL, skipping the favicon gracefully when a 2d context is unavailable (title still set) (Requirement 9).

**OS theme live-update.** The controller subscribes via `themeQuery.onChange(...)`: while the visitor has not explicitly chosen a theme (`themeIsUserChosen` is false — no valid stored theme and no toggle click yet), OS changes apply the matching theme (without persisting). A valid stored theme or a toggle click sets `themeIsUserChosen`, after which OS changes no longer override (Requirements 6.4–6.6).

**No-flash pre-paint script.** Both `index.html` and `needhelp.html` include a tiny synchronous inline `<head>` script placed before the stylesheet. It sets `data-theme` on `<html>` before first paint, reading the stored theme from `localStorage` (`"sybw:preferences"`) or, absent a valid stored theme, the OS `prefers-color-scheme`. It is fully guarded (nested try/catch) so storage/`matchMedia` failures leave the CSS default in place. The module controllers later re-apply the same theme, so there is no visible change (Requirement 6.7).

The controller holds minimal mutable UI state: the current Active_Timezone, Active_Theme, currently displayed phrase, the session Forced_Answer, and whether the theme has been user-chosen.

### Help page controller

`needhelp.ts` orchestrates the `/needhelp` Help_Page (Requirement 10). It deliberately reuses the theme infrastructure and adds no schedule/answer logic:

- `initNeedHelp(deps?)` resolves the persisted theme with the **same** precedence as the main page (stored theme → OS → light), applies it, renders the book list, wires the theme toggle (flip → apply → persist, keeping the resolved timezone so the stored shape stays complete), and subscribes to OS color-scheme changes until the visitor picks a theme. It returns a disposer for test cleanup. Its injectable deps are only the theme-relevant adapters (`PreferenceStore`, `TimezoneProvider`, `ThemeQuery`); the timezone provider exists solely to satisfy `resolvePreferences`.
- `renderBookList(list, books)` is a pure DOM builder: it clears the `<ul>` and appends one `<li class="book">` per recommendation, each containing an outbound `<a>` (`target="_blank"`, `rel="noopener noreferrer"`) with the title, a `by Author` span, and an optional blurb paragraph. Built with `createElement` (no `innerHTML`).
- The Back link is a plain anchor to `"/"` (no JavaScript).

## Data Models

### Application state (in-memory)

```ts
interface AppState {
  activeTimezone: string; // IANA name
  activeTheme: ThemeId;
  currentPhrase: string | null; // phrase in the Display_Area
  forcedAnswer: ForcedAnswer; // yes/no/none override from the shared-link ?answer param; persists for the session
  timezoneUnresolved: boolean; // drives the "timezone could not be determined" indication
  saveFailed: boolean; // drives the "preference could not be saved" indication
}
```

### Persisted model (Preference_Store)

Stored under a single key (e.g. `"sybw:preferences"`) as JSON:

```json
{
  "timezone": "Europe/London",
  "theme": "dark"
}
```

- Only `timezone` (IANA string) and `theme` (`"light"` | `"dark"`) are persisted.
- On read, each field is independently validated; an invalid or missing field falls back to its default without discarding the other field (Requirement 7.6).
- A malformed/unparseable payload or unavailable store is treated as `null` → full defaults (Requirement 7.7).

### Message pools (static data)

```ts
const AFFIRMATIVE_POOL = [
  "Sadly yes.",
  "I'm afraid so.",
  "Yes. Back to it.",
  "Unfortunately, yes.",
] as const;

const DISMISSIVE_POOL = [
  "No you mug, log off.",
  "Absolutely not. Relax.",
  "Nope. Go outside.",
  "Not a chance. Rest up.",
] as const;

// Conflict pools for the forced-answer feature (Requirement 8). Each is a
// message set (single- or multi-phrase) selected the same way as the schedule
// pools once the Display_Mode resolves to a conflict.
const CONFLICT_SHOULD_BUT_NO_POOL = [/* IN_HOURS but forced "no" */] as const;
const CONFLICT_NO_BUT_YES_POOL = [/* OUT_OF_HOURS but forced "yes" */] as const;
```

- Each schedule pool has ≥ 3 distinct phrases (Requirements 3.1, 3.2).
- The two schedule pools are disjoint (Requirement 3.6).
- The two Conflict_Pools (`conflictShouldButNo`, `conflictNoButYes`) are shown when the Forced_Answer disagrees with the schedule (Requirements 8.6, 8.7). Exact wording is data, not spec, so the phrasing is intentionally left light here.

### Fallback message (static)

```ts
const FALLBACK_MESSAGE = "Hmm, we can't tell right now.";
```

Shown when the state is unavailable or the resolved pool is empty (Requirement 2.5).

### Book recommendations (static data)

The Help_Page is data-driven from a list of recommendations (`src/data/books.ts`):

```ts
interface BookRecommendation {
  title: string;
  author: string;
  url: string; // outbound link
  blurb?: string; // optional one-line reason
}

const BOOK_RECOMMENDATIONS: readonly BookRecommendation[] = [/* … */];
```

`BOOK_RECOMMENDATIONS` currently holds five first-iteration placeholder entries — genuine work-life-balance / burnout books, but with Amazon UK **search** URLs (not fixed product pages) so links are less likely to go dead. The `BookRecommendation` shape is intended to be reused for future iterations (e.g. curated YouTube talks and Spotify playlists), which will add their own lists of the same shape rather than inventing a new structure (Requirement 10).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The following properties target the pure core (Schedule_Evaluator, Message_Selector, preference resolution), where behavior varies meaningfully with input and 100+ iterations meaningfully exercise boundary neighborhoods. UI wiring, timing budgets, static-data invariants, and persistence side effects are covered by example and integration tests in the Testing Strategy rather than as properties.

### Property 1: Weekday in-hours evaluates to IN_HOURS

*For any* weekday (Monday–Friday) and any local time-of-day in the interval `[09:00:00, 17:00:00)`, evaluating the corresponding instant in a valid timezone SHALL report `IN_HOURS`.

**Validates: Requirements 1.1, 1.2**

### Property 2: Weekday outside the window evaluates to OUT_OF_HOURS

*For any* weekday (Monday–Friday) and any local time-of-day before `09:00:00` or at or after `17:00:00`, evaluating the corresponding instant in a valid timezone SHALL report `OUT_OF_HOURS`. (This pins the `17:00:00`-exclusive and `09:00:00`-inclusive boundaries in conjunction with Property 1.)

**Validates: Requirements 1.1, 1.3**

### Property 3: Weekends always evaluate to OUT_OF_HOURS

*For any* Saturday or Sunday and any local time-of-day, evaluating the corresponding instant in a valid timezone SHALL report `OUT_OF_HOURS`.

**Validates: Requirements 1.4**

### Property 4: Unresolvable timezone yields OUT_OF_HOURS with indication

*For any* string that is not a resolvable IANA timezone and any instant, `evaluateSchedule` SHALL return `state = OUT_OF_HOURS` and `timezoneUnresolved = true`.

**Validates: Requirements 1.5**

### Property 5: Selected message matches the working-hours state

*For any* working-hours state and any random source, the phrase produced for that state SHALL be a member of the pool that corresponds to that state (`Affirmative_Pool` for `IN_HOURS`, `Dismissive_Pool` for `OUT_OF_HOURS`). Because the pools are disjoint, the phrase's membership uniquely reflects the state.

**Validates: Requirements 2.2, 2.3, 3.3, 3.4, 5.4**

### Property 6: An empty pool produces no phrase (fallback trigger)

*For any* currently displayed phrase, selecting from an empty pool SHALL return `null`, causing the System to present the fallback message and never leave the Display_Area empty.

**Validates: Requirements 2.5**

### Property 7: Multi-phrase pools never immediately repeat

*For any* pool containing at least two distinct phrases, any currently displayed phrase that is a member of that pool, and any random source, a new selection SHALL return a phrase that is a member of the pool and differs from the currently displayed phrase.

**Validates: Requirements 4.4**

### Property 8: Single-phrase pools retain the phrase

*For any* pool containing exactly one phrase, any currently displayed phrase, and any random source, a new selection SHALL return that single phrase.

**Validates: Requirements 4.5**

### Property 9: Preference resolution is total and respects precedence

*For any* raw stored value (including `null`, missing fields, or arbitrary invalid data) and any optional `prefersDark` flag, `resolvePreferences` SHALL return a `Preferences` object whose `timezone` is a valid IANA name and whose `theme` is one of the supported themes, applying this precedence: for timezone, a valid stored value, else a valid browser timezone, else `UTC`; for theme, a valid stored value, else the OS color-scheme fallback (`prefersDark ? "dark" : "light"`), else `light`. It SHALL never throw.

**Validates: Requirements 5.5, 5.6, 6.4, 7.4, 7.5, 7.6, 7.7**

## Error Handling

The System is designed to degrade gracefully; no error path leaves the UI empty or non-functional.

| Condition | Detection | Handling | Requirement |
|-----------|-----------|----------|-------------|
| Active_Timezone cannot be resolved | `Intl.DateTimeFormat` construction throws `RangeError` (via `TimezoneProvider.isValid`) | Schedule_Evaluator returns `OUT_OF_HOURS` with `timezoneUnresolved = true`; controller shows a "timezone could not be determined" indication | 1.5 |
| State unavailable or resolved pool empty on load | Selector returns `null` | Controller renders `FALLBACK_MESSAGE`; Display_Area remains non-empty; app continues | 2.5 |
| Browser reports no timezone | `TimezoneProvider.browserTimezone()` returns `null` | Preference resolution defaults timezone to `UTC` | 5.6, 6.4 |
| Preference_Store unavailable (access throws) | `PreferenceStore.load()` returns `null` | `resolvePreferences(null, ...)` applies full defaults (UTC / light); app continues | 7.7 |
| Stored value missing or invalid | Per-field validation in `resolvePreferences` | Invalid field falls back to its default without discarding the other field | 7.6 |
| Save to Preference_Store fails (e.g. quota, disabled storage) | `PreferenceStore.save()` returns `false` | Retain previously stored value, keep the current selection active for the session, set `state.saveFailed` and show a "preference could not be saved" indication | 7.3 |
| Malformed stored JSON | `JSON.parse` throws inside the store adapter | Treated as `null` (unavailable) → full defaults | 7.6, 7.7 |
| GOV.UK holidays fetch fails | `fetch` throws, response is non-ok, or the payload has an unexpected shape (caught inside the `HolidayProvider`) | Retain the bundled fallback set; `refresh()` resolves to the existing set unchanged; no error surfaced to the UI | 1.8 |
| Clipboard unavailable for Share | `navigator.clipboard` is absent or `writeText` throws (caught inside the `Sharer`) | `Sharer.share` resolves to `"unavailable"`; the controller surfaces the shareable link for manual copying ("Copy this link: …"); no error surfaced | 8.13 |

General principles:
- The impure boundary (adapters) catches environmental exceptions and converts them into typed results (`null`, `false`) so the pure core never has to handle exceptions.
- The pure core functions are total: they return well-formed results for all inputs rather than throwing.

## Testing Strategy

A dual approach: property-based tests verify universal correctness of the pure core; example and integration tests cover UI wiring, timing, static-data invariants, and persistence side effects.

### Tooling

- **Runner:** Vitest.
- **Property-based testing:** fast-check.
- **DOM/integration:** Vitest with `jsdom` for controller and rendering behavior; user events simulated via dispatched DOM events.

### Property-Based Tests

- Implement each correctness property (Properties 1–9) with a **single** property-based test.
- Configure each property test to run a **minimum of 100 iterations** (fast-check `numRuns: 100` or higher).
- Do **not** implement property-based testing from scratch; use fast-check generators.
- Tag each property test with a comment referencing its design property, using the format:
  `Feature: should-you-be-working, Property {number}: {property_text}`
- Generator notes:
  - For Properties 1–3, generate a timezone and a target local weekday/time, then construct the `Date` instant that maps to that local time in that zone (or inject a clock returning that instant). Include boundary values `08:59:59`, `09:00:00`, `16:59:59`, `17:00:00` as explicit edge cases alongside random times.
  - For Property 4, generate arbitrary non-IANA strings (garbage, empty string, near-miss names) as the timezone input.
  - For Properties 5–8, generate pools and current phrases (including current-not-in-pool and current-in-pool cases) and an arbitrary `random: () => number` seed sequence.
  - For Property 9, generate arbitrary raw objects (missing fields, wrong types, invalid timezone/theme strings, `null`) plus browser-timezone present/absent, and assert the output is always valid and matches the precedence rules.

### Example / Unit Tests

- Pool invariants: Affirmative_Pool and Dismissive_Pool each have ≥ 3 distinct phrases (Requirements 3.1, 3.2) and are disjoint (Requirement 3.6).
- Theme config: at least two themes including `light` and `dark` (Requirement 6.1).
- Fallback rendering: a `null` selection results in `FALLBACK_MESSAGE` in the Display_Area and a non-empty Display_Area (Requirement 2.5).
- Save-failure: with a store whose `save()` returns `false`, the session selection is retained and the save-failure indication is shown (Requirement 7.3).
- UK bank holidays: `schedule.holidays.test.ts` covers the Schedule_Evaluator's holiday behavior (UK zone + holiday date → `OUT_OF_HOURS` all day; non-UK zones ignore holidays; omitted/empty set preserves the base behavior) (Requirements 1.6, 1.7). `holidayProvider.test.ts` covers the adapter's GOV.UK parsing, England & Wales scope, bundled fallback, union-over-fallback, and graceful degradation (`refresh()` never throws) (Requirement 1.8).
- Forced answer / display mode: `forcedAnswer.test.ts` covers `parseAnswerParam`/`answerParamValue` (case-insensitivity, leading `?`, missing/invalid → `null`, round-tripping) and `displayMode.test.ts` covers `resolveDisplayMode`/`poolForDisplayMode` across the full truth table, including the two conflict cases (Requirement 8, criteria 8.1–8.7). The clipboard-only `Sharer` is covered by an adapter test (`sharer.test.ts`) asserting `"copied"` on success and `"unavailable"` when the clipboard is absent or `writeText` throws, and that it never rejects (Requirements 8.11, 8.13).
- Timestamp: `timestamp.test.ts` covers `formatTimestamp` (bold time/day segments, the underlined bank-holiday clause, the `"24"`→`"00"` midnight normalization, and the unresolvable-timezone fallback) and `isBankHolidayOn` (UK zone + holiday date → true; non-UK zones and empty/undefined sets → false) (Requirement 11).
- Answer for the tab: `answer.test.ts` covers `answerForDisplayMode` mapping each `DisplayMode` to the correct yes/no answer (Requirement 9).
- OS-aware theme default: the `resolvePreferences` `prefersDark` fallback (stored theme wins; else OS preference; else light) is exercised alongside the existing preference tests (`preferences.property.test.ts` / unit coverage) (Requirements 6.4, 7.6). The `mediaThemeQuery` adapter's guarded behavior is exercised indirectly through the controller/help-page integration tests.
- Book recommendations: `books.test.ts` covers the `BOOK_RECOMMENDATIONS` data shape (non-empty, each entry has a title, author, and a valid URL) (Requirement 10).

### Integration Tests (jsdom)

- Initial load evaluates state without interaction and shows exactly one message (Requirements 2.1, 2.4, 3.5).
- Spacebar keypress and page click each trigger re-evaluation and a new selection (Requirements 4.1, 4.2), with the Display_Area replaced (Requirement 4.3).
- Timezone control is populated from the provider list (Requirement 5.1); selecting a timezone updates Active_Timezone, re-evaluates, renders a matching-pool message, and persists (Requirements 5.2, 5.3, 5.4, 7.1).
- Theme control (Requirement 6.2); selecting a theme applies `data-theme` to the root element and persists (Requirements 6.3, 7.2).
- Restore-on-load: valid saved timezone and theme are applied on load (Requirements 7.4, 7.5); missing/invalid values and unavailable store fall back to defaults (Requirements 7.6, 7.7).
- UK bank holidays: `main.holidays.integration.test.ts` covers the initial synchronous evaluation using the holiday provider's `current()` set and the background `refresh()` re-rendering the Display_Area only when the current day's state changes (Requirements 1.8, 1.9).
- Forced answer / link sharing: end-to-end controller wiring is exercised through `main.ts` with injected `LocationProvider` and `Sharer` fakes — reading `?answer` on load and resolving the display mode, persistence of the forced answer across new-message/timezone events, Yes/No toggle selection re-rendering the Display_Area, and Share copying the `?answer` URL with transient feedback (including the "Pick Yes or No first" and clipboard-unavailable fallbacks) (Requirement 8).
- Timestamp / browser tab / keyboard shortcuts: the `main.*.integration.test.ts` suites (e.g. initial-load, new-message, timezone, theme, holidays) exercise the controller rendering the Timestamp_Line and the tab title/favicon on load and re-render, the minute-tick refresh, and the keyboard shortcuts (Space → new message with scroll prevented, Left/Right → Yes/No, Enter confirming only the focused control, "C" → copy the share link) (Requirements 9, 11, 12).
- OS theme live-update: the theme integration coverage drives `themeQuery.onChange` with a fake to assert the theme follows OS changes until the visitor picks one, after which a stored/chosen theme wins (Requirements 6.4–6.6).
- Help page: `needhelp.integration.test.ts` drives `initNeedHelp` with injected fakes under jsdom — the shared theme is resolved/applied and persists across pages, the theme toggle and OS live-update work, `renderBookList` builds outbound links opening safely in a new tab, the Back link targets `"/"`, and no working-hours logic runs (Requirement 10).

### Timing / Performance

The sub-second/2-second timing budgets (Requirements 2.4, 4.3, 5.3, 6.3, 7.4, 7.5) are validated with lightweight performance smoke checks and manual verification, since the operations are synchronous, in-memory computations well within the budgets. These are not property-tested.

## Deployment

The site is a static, multi-page Vite build with no backend.

- **Build.** `npm run build` (tsc + `vite build`) emits static assets to `dist/`. The build has two HTML entry points — `index.html` (the main page) and `needhelp.html` (the Help_Page) — so both pages and their module bundles ship together.
- **Hosting.** Deployed to Netlify (`netlify.toml`: `command = "npm run build"`, `publish = "dist"`).
- **Pretty URL for the Help page.** A Netlify redirect rewrites `/needhelp` (and `/needhelp/`) to `/needhelp.html` with `status = 200`, so the pretty route serves the page without changing the visible URL. The main page links to `/needhelp` and the Back link returns to `/`.
- **No backend.** All evaluation, message selection, timestamp rendering, tab updates, theming, and persistence happen in the browser; the only network call is the fire-and-forget GOV.UK bank-holidays refresh, which degrades gracefully when unavailable.
