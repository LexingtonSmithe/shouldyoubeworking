// Integration tests (jsdom) for persistence side effects and restore-on-load.
//
// Covers task 9.5:
//  - Save-failure handling: with a store whose save() returns false, the
//    in-session selection is retained and the save-failure indication shows
//    (Requirement 7.3).
//  - Restore-on-load: a valid saved timezone and theme are applied on load
//    (Requirements 7.4, 7.5).
//  - Fallback: missing/invalid stored values fall back to defaults
//    (Requirement 7.6) and an unavailable store falls back to defaults
//    (Requirement 7.7).
//
// These drive the real controller (initApp) against a prepared DOM and injected
// fake adapters, exercising the initial-load sequence and the change handlers.

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { initApp, type AppController, type AppDependencies } from "./main";
import type { Preferences } from "./core/types";
import type { PreferenceStore } from "./adapters/types";
import { SELECTORS } from "./ui/render";

/** Fixed instant: Wednesday 2024-01-03 12:00:00 UTC (in-hours in UTC). */
const clock = { now: () => new Date(Date.UTC(2024, 0, 3, 12, 0, 0)) };

/** Deterministic random source so selection is stable. */
const random = { next: () => 0 };

/**
 * Timezone provider fake: browser reports a valid zone, validity is checked via
 * Intl, and a small supported list is offered for the select control.
 */
const timezoneProvider = {
  browserTimezone: () => "America/New_York",
  isValid: (tz: string): boolean => {
    try {
      // Throws RangeError for unknown zones.
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  supportedTimezones: () => [
    "UTC",
    "Europe/London",
    "America/New_York",
    "Asia/Tokyo",
  ],
};

/** No-op holiday provider: no holiday dates, refresh resolves to an empty set. */
const holidayProvider = {
  current: () => new Set<string>(),
  refresh: async () => new Set<string>(),
};

/** Build a dependency bundle around a specific store. */
function makeDeps(store: PreferenceStore): AppDependencies {
  return {
    clock,
    random,
    store,
    timezoneProvider,
    holidayProvider,
    location: { href: () => "https://example.test/", search: () => "" },
    sharer: { share: async () => "copied" as const },
    themeQuery: { prefersDark: () => false, onChange: () => () => {} },
  };
}

/** Recreate the DOM structure from index.html needed by the controller. */
function buildDom(): void {
  document.body.innerHTML = `
    <main id="app" class="app">
      <section id="display-area" class="display-area" aria-live="polite">
        <p id="message" class="message"></p>
      </section>
      <div class="notices" role="status" aria-live="polite">
        <p id="timezone-notice" class="notice notice--timezone" hidden>
          The selected timezone could not be resolved.
        </p>
        <p id="save-notice" class="notice notice--save" hidden>
          Your preference could not be saved.
        </p>
      </div>
      <div class="topbar">
        <button type="button" id="theme-toggle" class="theme-toggle">🌙</button>
      </div>
      <div class="controls">
        <label class="control control--hidden" for="timezone-select">
          <span class="control__label">Timezone</span>
          <select id="timezone-select" class="control__input"></select>
        </label>
      </div>
      <p class="hint">Press <kbd class="kbd">space</kbd> or click.</p>
    </main>
  `;
}

let controller: AppController | null = null;

beforeEach(() => {
  buildDom();
  controller = null;
});

afterEach(() => {
  controller?.dispose();
  controller = null;
  // Reset the theme applied to the root between tests (the global setup also
  // removes the attribute, but be explicit for clarity within this suite).
  delete document.documentElement.dataset.theme;
});

/** Read a required element by id. */
function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id) as T | null;
  if (found === null) {
    throw new Error(`test: missing element #${id}`);
  }
  return found;
}

describe("persistence integration (jsdom)", () => {
  it("retains the theme selection and shows the save notice when save fails (Req 7.3)", () => {
    const store: PreferenceStore = {
      load: () => null,
      save: () => false,
    };
    controller = initApp(makeDeps(store));

    const themeToggle = el<HTMLButtonElement>("theme-toggle");
    themeToggle.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    // Session selection is retained even though persistence failed.
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(controller.state.activeTheme).toBe("dark");
    // Save failure is recorded and surfaced.
    expect(controller.state.saveFailed).toBe(true);
    expect(el(SELECTORS.saveNotice).hidden).toBe(false);
  });

  it("retains the timezone selection and shows the save notice when save fails (Req 7.3)", () => {
    const store: PreferenceStore = {
      load: () => null,
      save: () => false,
    };
    controller = initApp(makeDeps(store));

    const timezoneSelect = el<HTMLSelectElement>(SELECTORS.timezoneSelect);
    timezoneSelect.value = "Asia/Tokyo";
    timezoneSelect.dispatchEvent(new Event("change", { bubbles: true }));

    // In-session timezone stays applied despite the failed save.
    expect(controller.state.activeTimezone).toBe("Asia/Tokyo");
    expect(controller.state.saveFailed).toBe(true);
    expect(el(SELECTORS.saveNotice).hidden).toBe(false);
  });

  it("applies a valid saved timezone and theme on load (Req 7.4, 7.5)", () => {
    const store: PreferenceStore = {
      load: (): Partial<Preferences> => ({
        timezone: "Europe/London",
        theme: "dark",
      }),
      save: () => true,
    };
    controller = initApp(makeDeps(store));

    expect(controller.state.activeTimezone).toBe("Europe/London");
    expect(controller.state.activeTheme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(el<HTMLSelectElement>(SELECTORS.timezoneSelect).value).toBe(
      "Europe/London",
    );
  });

  it("falls back to defaults for missing/invalid stored values (Req 7.6)", () => {
    const store: PreferenceStore = {
      load: (): Partial<Preferences> =>
        ({
          timezone: "Not/AZone",
          theme: "banana",
        }) as unknown as Partial<Preferences>,
      save: () => true,
    };
    controller = initApp(makeDeps(store));

    // Invalid stored timezone -> valid browser zone (America/New_York).
    expect(controller.state.activeTimezone).toBe("America/New_York");
    // Invalid stored theme -> default light.
    expect(controller.state.activeTheme).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("falls back to defaults when the store is unavailable (Req 7.7)", () => {
    const store: PreferenceStore = {
      load: () => null,
      save: () => true,
    };
    controller = initApp(makeDeps(store));

    // Null stored value -> browser timezone (America/New_York) and light theme.
    expect(controller.state.activeTimezone).toBe("America/New_York");
    expect(controller.state.activeTheme).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
