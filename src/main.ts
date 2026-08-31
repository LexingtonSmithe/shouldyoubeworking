/**
 * Application entry point / controller.
 *
 * This module orchestrates the initial-load sequence (Requirements 2, 5, 6, 7):
 *
 *   1. Read preferences via the Preference_Store adapter.
 *   2. Resolve/validate them into safe {@link Preferences}, applying defaults.
 *   3. Apply the resolved theme to the root element.
 *   4. Evaluate the current working-hours state with the injected clock and the
 *      resolved Active_Timezone.
 *   5. Select a phrase from the pool matching the state (or fall back).
 *   6. Render the message and the timezone-unresolved indication.
 *
 * The logic is factored behind {@link initApp} so integration tests (task 9)
 * can drive it with injected adapters instead of the real browser environment.
 * After the initial load, {@link wireEventListeners} installs the interactive
 * handlers (spacebar/click for new messages, keyboard shortcuts for Yes/No,
 * Enter-confirms-focused, and "C" to copy the share link, timezone `change`,
 * and a theme toggle) plus a minute tick that refreshes the timestamp line;
 * that helper is exported so tests can drive events directly, and the returned
 * {@link AppController} exposes a `dispose` to remove the listeners and the OS
 * theme subscription. The controller also renders the timestamp line above the
 * question, reflects the resolved answer in the browser tab (title + favicon),
 * and follows the OS color scheme until the visitor picks a theme.
 */

import type {
  AppState,
  ForcedAnswer,
  Preferences,
  ThemeId,
  WorkingHoursState,
} from "./core/types";
import type {
  Clock,
  HolidayProvider,
  LocationProvider,
  PreferenceStore,
  RandomSource,
  Sharer,
  ThemeQuery,
  TimezoneProvider,
} from "./adapters/types";

import { evaluateSchedule } from "./core/schedule";
import { selectMessage } from "./core/selector";
import { resolvePreferences } from "./core/preferences";
import { parseAnswerParam, answerParamValue } from "./core/forcedAnswer";
import { resolveDisplayMode, poolForDisplayMode } from "./core/displayMode";
import { formatTimestamp, isBankHolidayOn } from "./core/timestamp";
import { answerForDisplayMode } from "./core/answer";

import { MESSAGE_POOLS } from "./data/pools";

import { systemClock } from "./adapters/clock";
import { mathRandomSource } from "./adapters/random";
import { localStoragePreferenceStore } from "./adapters/preferenceStore";
import { intlTimezoneProvider } from "./adapters/timezoneProvider";
import { govUkHolidayProvider } from "./adapters/holidayProvider";
import { windowLocationProvider } from "./adapters/location";
import { navigatorSharer } from "./adapters/sharer";
import { mediaThemeQuery } from "./adapters/themeQuery";

import {
  applyTheme,
  fitMessageToWidth,
  populateTimezoneSelect,
  renderForcedAnswerButtons,
  renderMessage,
  renderThemeToggle,
  renderTimestamp,
  renderTabState,
  setSaveNotice,
  setTimezoneNotice,
  showShareStatus,
  hideShareStatus,
  SELECTORS,
} from "./ui/render";

/**
 * Element identifiers used only by the controller for event wiring. The
 * Display_Area, notices, and timezone control live in {@link SELECTORS}; these
 * cover the page-level click target and the theme toggle.
 */
const CONTROLLER_SELECTORS = {
  /** Root element and page-level click target for new-message requests. */
  app: "app",
  /** Theme toggle button (sun/moon emoji) that flips light<->dark. */
  themeToggle: "theme-toggle",
  /** "Yes" forced-answer button in the share control. */
  answerYes: "answer-yes",
  /** "No" forced-answer button in the share control. */
  answerNo: "answer-no",
  /** Share/copy button. */
  shareButton: "share-button",
  /** Wrapper for all share controls; clicks within it must not request a new message. */
  share: "share",
} as const;

/**
 * The injectable dependencies for the controller. Every environmental
 * capability is an adapter so the controller stays deterministic and testable.
 * The {@link HolidayProvider} supplies UK bank-holiday dates: `current()` is
 * used for the synchronous initial evaluation (bundled/cached data, within the
 * load budget), and `refresh()` freshens the set from the network in the
 * background after the initial render.
 */
export interface AppDependencies {
  clock: Clock;
  random: RandomSource;
  store: PreferenceStore;
  timezoneProvider: TimezoneProvider;
  holidayProvider: HolidayProvider;
  /** Reads the current page location for building/reading shareable URLs. */
  location: LocationProvider;
  /** Shares or copies the shareable URL (native share / clipboard fallback). */
  sharer: Sharer;
  /**
   * Reports the OS color-scheme preference and notifies on changes. Used as the
   * first-visit theme fallback and to live-update the theme while the visitor
   * has not explicitly chosen one this session.
   */
  themeQuery: ThemeQuery;
}

/** The concrete adapters used when running in a real browser. */
export const defaultDependencies: AppDependencies = {
  clock: systemClock,
  random: mathRandomSource,
  store: localStoragePreferenceStore,
  timezoneProvider: intlTimezoneProvider,
  holidayProvider: govUkHolidayProvider,
  location: windowLocationProvider,
  sharer: navigatorSharer,
  themeQuery: mediaThemeQuery,
};

/**
 * A handle returned by {@link initApp} exposing the live {@link AppState} and
 * the resolved dependencies. This is the seam future event wiring (task 7.5)
 * uses to re-evaluate and re-render in response to user interaction.
 */
export interface AppController {
  /** The mutable in-memory application state (Data Models § Application state). */
  readonly state: AppState;
  /** The dependencies the controller was initialized with. */
  readonly deps: AppDependencies;
  /** Removes all event listeners installed during initialization. */
  readonly dispose: () => void;
}

/**
 * Create the initial {@link AppState} from resolved preferences and the first
 * evaluation. Kept separate so tests can assert the state shape directly.
 */
function createInitialState(
  prefs: Preferences,
  timezoneUnresolved: boolean,
  forced: ForcedAnswer,
): AppState {
  return {
    activeTimezone: prefs.timezone,
    activeTheme: prefs.theme,
    currentPhrase: null,
    forcedAnswer: forced,
    timezoneUnresolved,
    saveFailed: false,
  };
}

/**
 * Re-evaluate the current working-hours state and render a fresh message.
 *
 * Shared by every new-message trigger (spacebar, page click) and by the
 * timezone change handler: it re-runs {@link evaluateSchedule} against the
 * current {@link AppState.activeTimezone}, updates the timezone-unresolved
 * indication, selects a phrase from the matching pool (excluding the currently
 * displayed one when the pool has more than one), and renders it. The displayed
 * text is recorded back into `state.currentPhrase` so subsequent selections can
 * avoid an immediate repeat.
 *
 * _Requirements: 4.1, 4.2, 4.3, 5.3, 5.4, 1.5_
 */
function reevaluateAndRender(state: AppState, deps: AppDependencies): void {
  const evaluation = evaluateSchedule(
    deps.clock.now(),
    state.activeTimezone,
    deps.holidayProvider.current(),
  );
  state.timezoneUnresolved = evaluation.timezoneUnresolved;
  setTimezoneNotice(state.timezoneUnresolved);

  renderForState(state, evaluation.state, deps);
  renderTimestampFor(state, deps);
}

/**
 * Render the timestamp line for the current instant in the Active_Timezone.
 *
 * Formats the injected clock's `now()` in {@link AppState.activeTimezone} via
 * the pure {@link formatTimestamp} and writes it to the `#timestamp` element.
 * Shared by the initial render, every new-message/timezone re-render, and the
 * live minute tick so the line always reflects the current instant and zone.
 */
function renderTimestampFor(state: AppState, deps: AppDependencies): void {
  const now = deps.clock.now();
  const isHoliday = isBankHolidayOn(now, state.activeTimezone, deps.holidayProvider.current());
  renderTimestamp(formatTimestamp(now, state.activeTimezone, isHoliday));
}

/**
 * Select and render a message for the given schedule state, honoring the
 * session's forced answer. Uses resolveDisplayMode + poolForDisplayMode so a
 * forced answer that conflicts with the schedule shows the matching conflict
 * pool; with no forced answer it behaves exactly like the plain affirmative/
 * dismissive selection. Also reflects the resolved yes/no answer in the browser
 * tab (title + favicon) via {@link renderTabState}.
 */
function renderForState(
  state: AppState,
  scheduleState: WorkingHoursState,
  deps: AppDependencies,
): void {
  const mode = resolveDisplayMode(scheduleState, state.forcedAnswer);
  const pool = poolForDisplayMode(mode, MESSAGE_POOLS);
  const selected = selectMessage(pool, state.currentPhrase, () => deps.random.next());
  state.currentPhrase = renderMessage(selected);
  // Reflect the resolved yes/no answer in the browser tab (title + favicon).
  // This runs for every render path (load, new message, timezone change,
  // holiday refresh) so the tab always matches the shown message.
  renderTabState(answerForDisplayMode(mode));
}

/**
 * Persist the current {@link Preferences} via the store, applying the
 * save-failure handling from Requirement 7.3: on failure keep the in-session
 * selection but set {@link AppState.saveFailed} and show the indication; on
 * success clear the indication. The store adapter retains the previously stored
 * value when its write fails, so no explicit rollback is needed here.
 *
 * _Requirements: 7.1, 7.2, 7.3_
 */
function persistPreferences(state: AppState, deps: AppDependencies): void {
  const prefs: Preferences = {
    timezone: state.activeTimezone,
    theme: state.activeTheme,
  };
  const saved = deps.store.save(prefs);
  state.saveFailed = !saved;
  setSaveNotice(state.saveFailed);
}

/**
 * Install the event listeners that drive interactive behavior, using `state`
 * and `deps` to re-evaluate and re-render. Exposed so integration tests
 * (task 9) can install handlers against a prepared DOM and injected adapters;
 * {@link initApp} calls it from its wiring seam during normal startup.
 *
 * Handlers:
 * - `keydown` on the document: spacebar requests a new message (preventing the
 *   default page scroll); Left/Right arrows select Yes/No; Enter confirms only
 *   the currently focused Yes/No/share button; "C" copies the share link
 *   (ignored while typing in a form field or with a modifier held)
 *   (Requirements 4.1, 4.3).
 * - `click` on the page root: request a new message, but ignore clicks that
 *   originate from the timezone or theme controls so a control interaction is
 *   not double-handled as a new-message request (Requirements 4.2, 4.3).
 * - `change` on the timezone control: set Active_Timezone, persist, re-evaluate,
 *   and render a matching-pool message (Requirements 5.2, 5.3, 5.4, 7.1, 7.3).
 * - `click` on the theme toggle: flip light<->dark, apply the theme to the
 *   whole UI, refresh the toggle emoji, and persist it; also marks the theme as
 *   user-chosen via {@link onThemeChosen} so OS live-updates stop overriding it
 *   (Requirements 6.2, 6.3, 7.2, 7.3).
 * - A `window.setInterval` minute tick refreshes the timestamp line even
 *   without interaction; it is cleared by the disposer.
 *
 * @param onThemeChosen Optional callback invoked when the visitor explicitly
 *   flips the theme, so the caller can stop applying OS-driven theme changes.
 * @returns A disposer that removes every installed listener and clears timers.
 *
 * _Requirements: 4.1, 4.2, 4.3, 5.2, 5.3, 5.4, 6.2, 6.3, 7.1, 7.2, 7.3_
 */
export function wireEventListeners(
  state: AppState,
  deps: AppDependencies,
  onThemeChosen?: () => void,
): () => void {
  const appRoot = document.getElementById(CONTROLLER_SELECTORS.app);
  const timezoneSelect = document.getElementById(
    SELECTORS.timezoneSelect,
  ) as HTMLSelectElement | null;
  const themeToggle = document.getElementById(CONTROLLER_SELECTORS.themeToggle);
  const answerYes = document.getElementById(CONTROLLER_SELECTORS.answerYes);
  const answerNo = document.getElementById(CONTROLLER_SELECTORS.answerNo);
  const shareButton = document.getElementById(CONTROLLER_SELECTORS.shareButton);

  // Auto-fade timer for the share status. Whenever a status is shown we clear
  // any pending timer and schedule a fresh fade-out (~2500ms) via
  // hideShareStatus. The id is captured here so dispose() can clear a pending
  // timer and avoid leaking timers in tests/teardown. Guarded on `window` so it
  // is safe under jsdom (window exists) and no-ops in non-DOM environments.
  const SHARE_STATUS_FADE_MS = 2500;
  let shareStatusTimer: number | null = null;
  const showShareStatusWithFade = (message: string): void => {
    showShareStatus(message);
    if (typeof window === "undefined") {
      return;
    }
    if (shareStatusTimer !== null) {
      window.clearTimeout(shareStatusTimer);
    }
    shareStatusTimer = window.setTimeout(() => {
      shareStatusTimer = null;
      hideShareStatus();
    }, SHARE_STATUS_FADE_MS);
  };

  // A page click requests a new message, unless it came from a control so that
  // selecting a timezone/theme/share control is not double-handled as a
  // new-message request (Requirements 4.2, 4.3).
  const onClick = (event: MouseEvent): void => {
    const target = event.target as Element | null;
    if (
      target != null &&
      target.closest(
        `#${SELECTORS.timezoneSelect}, #${CONTROLLER_SELECTORS.themeToggle}, #${CONTROLLER_SELECTORS.share}, #need-help`,
      ) !== null
    ) {
      return;
    }
    reevaluateAndRender(state, deps);
  };

  // Forced-answer buttons: set the session's forced answer, reflect it in the
  // buttons, and re-render the displayed message via the display-mode pipeline.
  const onAnswerYes = (): void => {
    state.forcedAnswer = "yes";
    renderForcedAnswerButtons(state.forcedAnswer);
    reevaluateAndRender(state, deps);
  };
  const onAnswerNo = (): void => {
    state.forcedAnswer = "no";
    renderForcedAnswerButtons(state.forcedAnswer);
    reevaluateAndRender(state, deps);
  };

  // Share: build a shareable URL carrying the forced answer and hand it to the
  // sharer (native share / clipboard fallback), showing appropriate feedback.
  const onShare = (): void => {
    if (state.forcedAnswer === null) {
      showShareStatusWithFade("Pick Yes or No first");
      return;
    }
    let shareUrl: string;
    try {
      const url = new URL(deps.location.href());
      url.searchParams.set("answer", answerParamValue(state.forcedAnswer)!);
      shareUrl = url.toString();
    } catch {
      shareUrl = deps.location.href();
    }
    void deps.sharer
      .share(shareUrl)
      .then((result) => {
        showShareStatusWithFade(
          result === "copied"
            ? "Copied to clipboard"
            : "Copy this link: " + shareUrl,
        );
      })
      .catch(() => {
        showShareStatusWithFade("Copy this link: " + shareUrl);
      });
  };

  // Keyboard shortcuts on the document. Defined after onAnswerYes/onAnswerNo/
  // onShare so it can delegate to them directly.
  // - Space: request a new message and prevent the default page scroll (4.1, 4.3).
  // - Left/Right arrows: select Yes/No (same as clicking the buttons).
  // - Enter: confirm ONLY the currently focused Yes/No/share button; no default.
  // - "C": copy the share link, unless a modifier is held or the user is typing
  //   in a form field.
  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      reevaluateAndRender(state, deps);
      return;
    }

    if (event.key === "ArrowLeft") {
      onAnswerYes();
      return;
    }
    if (event.key === "ArrowRight") {
      onAnswerNo();
      return;
    }

    if (event.key === "Enter") {
      const active = document.activeElement;
      if (active === answerYes) {
        onAnswerYes();
      } else if (active === answerNo) {
        onAnswerNo();
      } else if (active === shareButton) {
        onShare();
      }
      // Otherwise Enter does nothing: no default selection.
      return;
    }

    if (event.key === "c" || event.key === "C") {
      // Ignore when a modifier is held (e.g. Ctrl+C copy) or while the visitor
      // is typing into a form control, so the shortcut never hijacks input.
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        return;
      }
      onShare();
      return;
    }
  };

  // Timezone change: set Active_Timezone, persist, re-evaluate, render (5.2-5.4).
  const onTimezoneChange = (event: Event): void => {
    const value = (event.target as HTMLSelectElement).value;
    state.activeTimezone = value;
    persistPreferences(state, deps);
    reevaluateAndRender(state, deps);
  };

  // Theme toggle: flip light<->dark, apply to the whole UI, refresh the toggle
  // emoji, and persist (Requirements 6.2, 6.3, 7.2).
  const onThemeToggle = (): void => {
    const next: ThemeId = state.activeTheme === "dark" ? "light" : "dark";
    state.activeTheme = next;
    applyTheme(next);
    renderThemeToggle(next);
    persistPreferences(state, deps);
    // The visitor has explicitly chosen a theme this session, so OS-driven live
    // updates should no longer override it.
    onThemeChosen?.();
  };

  // Viewport resize: re-fit the currently displayed message so it stays on one
  // line as the available width changes. The current text already lives in the
  // DOM, so refitting it is all that is needed.
  const onResize = (): void => {
    fitMessageToWidth();
  };

  document.addEventListener("keydown", onKeydown);
  appRoot?.addEventListener("click", onClick);
  timezoneSelect?.addEventListener("change", onTimezoneChange);
  themeToggle?.addEventListener("click", onThemeToggle);
  answerYes?.addEventListener("click", onAnswerYes);
  answerNo?.addEventListener("click", onAnswerNo);
  shareButton?.addEventListener("click", onShare);
  window.addEventListener("resize", onResize);

  // Live minute tick: refresh the timestamp line every 60s so the displayed
  // time advances even without any interaction. Guarded on `window` so it is a
  // no-op in non-DOM environments; the id is captured for cleanup in dispose.
  const TIMESTAMP_TICK_MS = 60000;
  let timestampTimer: number | null = null;
  if (typeof window !== "undefined") {
    timestampTimer = window.setInterval(() => {
      const now = deps.clock.now();
      const isHoliday = isBankHolidayOn(now, state.activeTimezone, deps.holidayProvider.current());
      renderTimestamp(formatTimestamp(now, state.activeTimezone, isHoliday));
    }, TIMESTAMP_TICK_MS);
  }

  return () => {
    document.removeEventListener("keydown", onKeydown);
    appRoot?.removeEventListener("click", onClick);
    timezoneSelect?.removeEventListener("change", onTimezoneChange);
    themeToggle?.removeEventListener("click", onThemeToggle);
    answerYes?.removeEventListener("click", onAnswerYes);
    answerNo?.removeEventListener("click", onAnswerNo);
    shareButton?.removeEventListener("click", onShare);
    window.removeEventListener("resize", onResize);
    // Clear any pending share-status fade timer so it does not fire after
    // teardown (prevents leaked timers in tests).
    if (typeof window !== "undefined" && shareStatusTimer !== null) {
      window.clearTimeout(shareStatusTimer);
      shareStatusTimer = null;
    }
    // Clear the live minute-tick interval so it does not fire after teardown.
    if (typeof window !== "undefined" && timestampTimer !== null) {
      window.clearInterval(timestampTimer);
      timestampTimer = null;
    }
  };
}

/**
 * Run the initial-load sequence and return an {@link AppController}.
 *
 * The sequence resolves preferences, applies the theme, evaluates the schedule
 * (using the holiday provider's synchronous `current()` set for UK bank-holiday
 * awareness), selects and renders a message, populates the timezone control,
 * and toggles the timezone-unresolved indication. All this work is synchronous
 * and in-memory, so it completes well within the 1-second initial-render budget
 * (Requirement 2.4) and the 2-second preference-restore budget (Requirements
 * 7.4, 7.5). After the initial render, a fire-and-forget
 * {@link HolidayProvider.refresh} freshens the bank-holiday set in the
 * background and re-renders only if the state has effectively flipped.
 *
 * @param deps The adapters to run against. Defaults to the real browser
 *   adapters; tests inject fakes.
 * @returns A controller handle exposing the live {@link AppState}.
 *
 * _Requirements: 2.1, 2.2, 2.3, 2.4, 6.4, 7.4, 7.5, 7.6, 7.7_
 */
export function initApp(deps: AppDependencies = defaultDependencies): AppController {
  const { clock, store, timezoneProvider, holidayProvider, location } = deps;

  // Parse the forced answer from the current location once for the session.
  const forced = parseAnswerParam(location.search());

  // 1-2. Resolve preferences: load raw stored value (null when the store is
  // unavailable) and validate into safe defaults (Requirements 6.4, 7.4-7.7).
  const raw = store.load();
  const prefs = resolvePreferences(
    raw,
    timezoneProvider.browserTimezone(),
    (tz) => timezoneProvider.isValid(tz),
    deps.themeQuery.prefersDark(),
  );

  // Track whether the visitor has explicitly chosen a theme this session. A
  // valid *stored* theme counts as a prior explicit choice; a theme-toggle
  // click (below) also flips this true. While it is false, OS color-scheme
  // changes live-update the theme; once true they no longer override it.
  const storedTheme = raw?.theme;
  let themeIsUserChosen = storedTheme === "light" || storedTheme === "dark";

  // 3. Apply the resolved theme to the whole UI (Requirements 6.3, 6.4, 7.5).
  applyTheme(prefs.theme);

  // 4. Evaluate the current working-hours state in the Active_Timezone using the
  // injected clock, without any visitor interaction (Requirements 2.1, 1.x).
  // Holiday awareness uses the synchronous `current()` set (bundled/cached), so
  // the initial evaluation stays within the 1-second render budget.
  const evaluation = evaluateSchedule(
    clock.now(),
    prefs.timezone,
    holidayProvider.current(),
  );

  // Initialize the in-memory application state.
  const state = createInitialState(
    prefs,
    evaluation.timezoneUnresolved,
    forced,
  );

  // 5-6. Select and render exactly one message within the load budget
  // (Requirement 2.4), routing through the display-mode pipeline so a forced
  // answer from the shared link is honored. The renderer substitutes
  // FALLBACK_MESSAGE when the pool yields nothing so the Display_Area is never
  // empty, and records what is shown so later selections avoid an immediate
  // repeat (Requirements 2.2, 2.3, 2.5).
  renderForState(state, evaluation.state, deps);

  // Render the timestamp line for the current instant/zone on initial load.
  renderTimestampFor(state, deps);

  // Populate the timezone control and preselect the Active_Timezone
  // (Requirement 5.1). This also readies the control for the change-handler
  // wired in task 7.5.
  populateTimezoneSelect(
    timezoneProvider.supportedTimezones(),
    state.activeTimezone,
  );

  // Surface the "timezone could not be determined" indication based on the
  // evaluation result (Requirement 1.5). No save has occurred yet on load.
  setTimezoneNotice(state.timezoneUnresolved);
  setSaveNotice(state.saveFailed);

  // Reflect any forced answer from the shared link in the Yes/No buttons.
  renderForcedAnswerButtons(state.forcedAnswer);

  // Show the correct toggle emoji for the active theme (🌙 in light, ☀️ in dark).
  renderThemeToggle(state.activeTheme);

  // Wire interactive behavior: spacebar/click request a new message; keyboard
  // shortcuts drive Yes/No/share; the timezone control and theme toggle set
  // state, persist, and re-render. A minute tick refreshes the timestamp.
  // `state` and `deps` are captured so handlers re-evaluate against the live
  // Active_Timezone (Requirements 4.1, 4.2, 4.3, 5.2, 5.3, 5.4, 6.2, 6.3, 7.1,
  // 7.2, 7.3).
  const disposeListeners = wireEventListeners(state, deps, () => {
    themeIsUserChosen = true;
  });

  // OS theme live-update: while the visitor has not explicitly chosen a theme,
  // follow OS color-scheme changes by applying + reflecting the new theme. We
  // deliberately do NOT persist here, since the visitor has not made a choice.
  // Once themeIsUserChosen is true (stored theme or a toggle click), this is a
  // no-op. The unsubscribe is folded into the controller's disposer below.
  const unsubscribeTheme = deps.themeQuery.onChange((prefersDark) => {
    if (themeIsUserChosen) {
      return;
    }
    const next: ThemeId = prefersDark ? "dark" : "light";
    state.activeTheme = next;
    applyTheme(next);
    renderThemeToggle(next);
  });

  const dispose = (): void => {
    disposeListeners();
    unsubscribeTheme();
  };

  // Background holiday refresh: freshen the bank-holiday set from the network
  // WITHOUT blocking the initial render or this return (Requirement 2.4 budget
  // is met by the synchronous `current()` evaluation above). When the fresh set
  // resolves, re-evaluate the CURRENT instant; if the working-hours state has
  // effectively flipped (e.g. a newly recognized holiday), the currently shown
  // phrase will no longer belong to the correct pool, so we select and render a
  // message from the now-correct pool. If the state is unchanged (the pool
  // still contains the current phrase) we leave the display alone to avoid a
  // distracting swap. `refresh()` never rejects per its contract; the `catch`
  // is purely defensive so this fire-and-forget block never goes unhandled.
  holidayProvider
    .refresh()
    .then((freshSet) => {
      const refreshed = evaluateSchedule(
        clock.now(),
        state.activeTimezone,
        freshSet,
      );
      const mode = resolveDisplayMode(refreshed.state, state.forcedAnswer);
      const pool = poolForDisplayMode(mode, MESSAGE_POOLS);
      // Only re-render when the state has effectively changed: if the current
      // phrase is still a member of the correct pool, nothing needs updating.
      if (
        state.currentPhrase === null ||
        !pool.includes(state.currentPhrase)
      ) {
        state.timezoneUnresolved = refreshed.timezoneUnresolved;
        setTimezoneNotice(state.timezoneUnresolved);
        renderForState(state, refreshed.state, deps);
      }
    })
    .catch(() => {
      /* refresh() never rejects; defensive no-op keeps this fire-and-forget. */
    });

  return { state, deps, dispose };
}

/**
 * Bootstrap the app in a real browser. Guarded so importing this module in a
 * non-DOM test environment does not trigger initialization; integration tests
 * call {@link initApp} directly with a prepared DOM and injected adapters.
 */
if (typeof document !== "undefined" && document.getElementById("message") !== null) {
  initApp();
}
