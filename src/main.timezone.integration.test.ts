/**
 * Integration test for the timezone control (task 9.3).
 *
 * Drives {@link initApp} under jsdom with fully injected adapters to exercise
 * the "Timezone change" data flow from design.md:
 *
 *   1. The timezone control is populated from the TimezoneProvider list and
 *      preselects the resolved Active_Timezone (Requirement 5.1).
 *   2. Selecting a timezone updates Active_Timezone (Requirement 5.2),
 *      persists it via the Preference_Store (Requirement 7.1), re-evaluates the
 *      schedule, and renders a message from the matching pool (Requirements
 *      5.3, 5.4).
 *
 * The pinned instant is chosen so the timezone choice flips the working-hours
 * state, proving re-evaluation happens: Wed 2024-01-03 02:00 UTC is OUT_OF_HOURS
 * in "UTC" (02:00) but IN_HOURS in "Asia/Tokyo" (UTC+9 -> 11:00 Wed).
 *
 * _Requirements: 5.1, 5.2, 5.3, 5.4, 7.1_
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { initApp, type AppController, type AppDependencies } from "./main";
import type { Preferences } from "./core/types";
import { MESSAGE_POOLS } from "./data/pools";

/** Wed 2024-01-03 02:00:00 UTC: OUT in UTC, IN in Asia/Tokyo (11:00 Wed). */
const PINNED_INSTANT = new Date(Date.UTC(2024, 0, 3, 2, 0, 0));

const SUPPORTED_TIMEZONES = ["UTC", "Asia/Tokyo"] as const;

/** Build the DOM structure matching index.html. */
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

describe("timezone control integration", () => {
  let controller: AppController;
  let saved: Preferences[];

  beforeEach(() => {
    buildDom();
    saved = [];

    const deps: AppDependencies = {
      clock: { now: () => PINNED_INSTANT },
      random: { next: () => 0 },
      store: {
        load: () => null,
        save: (prefs: Preferences) => {
          saved.push(prefs);
          return true;
        },
      },
      timezoneProvider: {
        browserTimezone: () => "UTC",
        isValid: (tz: string) => {
          try {
            new Intl.DateTimeFormat("en-US", { timeZone: tz });
            return true;
          } catch {
            return false;
          }
        },
        supportedTimezones: () => [...SUPPORTED_TIMEZONES],
      },
      holidayProvider: {
        current: () => new Set<string>(),
        refresh: async () => new Set<string>(),
      },
      location: { href: () => "https://example.test/", search: () => "" },
      sharer: { share: async () => "copied" as const },
      themeQuery: { prefersDark: () => false, onChange: () => () => {} },
    };

    controller = initApp(deps);
  });

  afterEach(() => {
    controller.dispose();
  });

  it("populates the control from the provider list and preselects the active zone (Req 5.1)", () => {
    const select = document.getElementById(
      "timezone-select",
    ) as HTMLSelectElement;

    expect(select.options.length).toBe(2);
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toContain("UTC");
    expect(values).toContain("Asia/Tokyo");
    // Resolved Active_Timezone is the browser zone "UTC" and is preselected.
    expect(select.value).toBe("UTC");
    expect(controller.state.activeTimezone).toBe("UTC");
  });

  it("shows a dismissive message initially because UTC 02:00 Wed is OUT_OF_HOURS", () => {
    const message = document.getElementById("message") as HTMLParagraphElement;
    expect(MESSAGE_POOLS.dismissive).toContain(message.textContent);
  });

  it("selecting a timezone updates state, persists, re-evaluates, and renders the matching pool (Req 5.2, 5.3, 5.4, 7.1)", () => {
    const select = document.getElementById(
      "timezone-select",
    ) as HTMLSelectElement;
    const message = document.getElementById("message") as HTMLParagraphElement;

    // Sanity: initial render is dismissive (OUT_OF_HOURS in UTC).
    expect(MESSAGE_POOLS.dismissive).toContain(message.textContent);

    select.value = "Asia/Tokyo";
    select.dispatchEvent(new Event("change", { bubbles: true }));

    // Req 5.2: Active_Timezone updated to the selected value.
    expect(controller.state.activeTimezone).toBe("Asia/Tokyo");

    // Req 7.1: the preference was persisted with the new timezone.
    expect(saved.length).toBeGreaterThan(0);
    const lastSave = saved[saved.length - 1];
    expect(lastSave.timezone).toBe("Asia/Tokyo");

    // Req 5.3, 5.4: re-evaluated in Asia/Tokyo (11:00 Wed -> IN_HOURS) and a
    // message from the affirmative pool is rendered, flipping the pool.
    expect(MESSAGE_POOLS.affirmative).toContain(message.textContent);
    expect(MESSAGE_POOLS.dismissive).not.toContain(message.textContent);
  });
});
