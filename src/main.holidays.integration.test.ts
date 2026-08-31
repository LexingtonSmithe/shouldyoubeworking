/**
 * Integration test (jsdom) for UK bank-holiday awareness end-to-end.
 *
 * Verifies that the controller applies UK bank holidays through the injected
 * {@link HolidayProvider}: a UK-zone local date present in the holiday set is
 * treated as OUT_OF_HOURS regardless of the time of day, so the rendered
 * message comes from the Dismissive_Pool even at noon on a weekday. It also
 * verifies the control path (a normal UK weekday stays IN_HOURS), that the
 * background `refresh()` flips the displayed message when a new holiday is
 * discovered, and that holidays are ignored for a non-UK Active_Timezone.
 *
 * The DOM mirrors `index.html` and every environmental capability is a
 * deterministic fake so the outcome is fixed.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { initApp, type AppController, type AppDependencies } from "./main";
import { MESSAGE_POOLS } from "./data/pools";
import type {
  Clock,
  HolidayProvider,
  PreferenceStore,
  RandomSource,
  TimezoneProvider,
} from "./adapters/types";

/**
 * Build the DOM the controller expects, matching the structure in
 * `index.html`: an `#app` root containing the top-right theme toggle, the
 * Display_Area, the notice regions (hidden), and the (hidden) timezone control.
 */
function buildDom(): void {
  document.body.innerHTML = `
    <main id="app" class="app">
      <div class="topbar">
        <button type="button" id="theme-toggle" class="theme-toggle" aria-label="Toggle light and dark theme" title="Toggle theme">🌙</button>
      </div>
      <section id="display-area" class="display-area" aria-live="polite">
        <p id="message" class="message"></p>
      </section>
      <div class="notices" role="status" aria-live="polite">
        <p id="timezone-notice" class="notice notice--timezone" hidden></p>
        <p id="save-notice" class="notice notice--save" hidden></p>
      </div>
      <div class="controls">
        <label class="control control--hidden" for="timezone-select">
          <span class="control__label">Timezone</span>
          <select id="timezone-select" class="control__input"></select>
        </label>
      </div>
    </main>
  `;
}

/** Deterministic randomness: always yields 0 so the selector picks the first pool member. */
const fixedRandom: RandomSource = { next: () => 0 };

/** Empty store so preferences resolve to defaults. */
const emptyStore: PreferenceStore = {
  load: () => null,
  save: () => true,
};

/** A timezone provider anchored to a single zone, validating via Intl. */
function makeTimezoneProvider(zone: string, supported: string[]): TimezoneProvider {
  return {
    browserTimezone: () => zone,
    isValid: (tz: string) => {
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    supportedTimezones: () => [...supported],
  };
}

/** A fixed clock pinned to the given instant. */
function fixedClock(instant: Date): Clock {
  return { now: () => instant };
}

/** Assemble dependencies from the individual fakes. */
function makeDeps(
  clock: Clock,
  timezoneProvider: TimezoneProvider,
  holidayProvider: HolidayProvider,
): AppDependencies {
  return {
    clock,
    random: fixedRandom,
    store: emptyStore,
    timezoneProvider,
    holidayProvider,
    location: { href: () => "https://example.test/", search: () => "" },
    sharer: { share: async () => "copied" as const },
    themeQuery: { prefersDark: () => false, onChange: () => () => {} },
  };
}

/** London timezone provider used by the UK-zone cases. */
const londonProvider = makeTimezoneProvider("Europe/London", [
  "Europe/London",
  "UTC",
]);

describe("UK bank-holiday awareness (integration)", () => {
  let controller: AppController | undefined;

  beforeEach(() => {
    buildDom();
    controller = undefined;
  });

  afterEach(() => {
    controller?.dispose();
    controller = undefined;
  });

  it("shows a dismissive message on a UK bank holiday during work hours", () => {
    // Christmas Day 2024-12-25 is a Wednesday; 12:00 UTC == 12:00 London in
    // winter, inside 09:00-17:00 on a weekday, yet the date is a bank holiday.
    const clock = fixedClock(new Date(Date.UTC(2024, 11, 25, 12, 0, 0)));
    const holidayProvider: HolidayProvider = {
      current: () => new Set(["2024-12-25"]),
      refresh: async () => new Set(["2024-12-25"]),
    };

    controller = initApp(makeDeps(clock, londonProvider, holidayProvider));

    const text = document.getElementById("message")?.textContent ?? "";
    // Holiday => OUT_OF_HOURS, so the phrase belongs to the Dismissive_Pool
    // even though it is a Wednesday at noon.
    expect(MESSAGE_POOLS.dismissive).toContain(text);
    expect(MESSAGE_POOLS.affirmative).not.toContain(text);
  });

  it("treats a normal UK weekday as IN_HOURS when not a holiday", () => {
    // Tuesday 2024-12-24 12:00 UTC: a working day not in the holiday set.
    const clock = fixedClock(new Date(Date.UTC(2024, 11, 24, 12, 0, 0)));
    const holidayProvider: HolidayProvider = {
      current: () => new Set(["2024-12-25"]),
      refresh: async () => new Set(["2024-12-25"]),
    };

    controller = initApp(makeDeps(clock, londonProvider, holidayProvider));

    const text = document.getElementById("message")?.textContent ?? "";
    expect(MESSAGE_POOLS.affirmative).toContain(text);
  });

  it("background refresh flips to dismissive when a new holiday is discovered", async () => {
    // Christmas at noon London, but the synchronous set is initially empty so
    // the first render is IN_HOURS (affirmative). The background refresh then
    // discovers the holiday and the display flips to dismissive.
    const clock = fixedClock(new Date(Date.UTC(2024, 11, 25, 12, 0, 0)));
    const holidayProvider: HolidayProvider = {
      current: () => new Set<string>(),
      refresh: async () => new Set(["2024-12-25"]),
    };

    controller = initApp(makeDeps(clock, londonProvider, holidayProvider));

    // Initial synchronous evaluation with the empty set: IN_HOURS -> affirmative.
    const initialText = document.getElementById("message")?.textContent ?? "";
    expect(MESSAGE_POOLS.affirmative).toContain(initialText);

    // Flush the fire-and-forget refresh chain. A macrotask via setTimeout(0)
    // reliably drains the promise `.then` continuation under vitest/jsdom
    // (microtask-only awaits can resolve before the resolved-promise chain has
    // scheduled its continuation, so the timer flush is the robust choice).
    await new Promise((resolve) => setTimeout(resolve, 0));

    // After the discovered holiday, the state is OUT_OF_HOURS. The affirmative
    // phrase is not in the dismissive pool (pools are disjoint), so the
    // controller re-renders from the dismissive pool.
    const flippedText = document.getElementById("message")?.textContent ?? "";
    expect(MESSAGE_POOLS.dismissive).toContain(flippedText);
    expect(MESSAGE_POOLS.affirmative).not.toContain(flippedText);
  });

  it("non-UK timezone ignores holidays", () => {
    // 10:00 UTC == 11:00 Paris (winter), in-hours. The date is a UK bank
    // holiday, but the Active_Timezone is not a UK zone, so it is ignored.
    const clock = fixedClock(new Date(Date.UTC(2024, 11, 25, 10, 0, 0)));
    const parisProvider = makeTimezoneProvider("Europe/Paris", ["Europe/Paris"]);
    const holidayProvider: HolidayProvider = {
      current: () => new Set(["2024-12-25"]),
      refresh: async () => new Set(["2024-12-25"]),
    };

    controller = initApp(makeDeps(clock, parisProvider, holidayProvider));

    const text = document.getElementById("message")?.textContent ?? "";
    expect(MESSAGE_POOLS.affirmative).toContain(text);
  });
});
