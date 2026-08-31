/**
 * Integration test (jsdom) for the initial-load rendering sequence.
 *
 * Verifies that when the controller boots, it evaluates the working-hours
 * state and renders exactly one message into the Display_Area without any
 * visitor interaction, and that the timezone control is populated from the
 * injected provider (Requirements 2.1, 2.4, 3.5).
 *
 * The DOM mirrors `index.html`, and every environmental capability (clock,
 * randomness, store, timezone discovery) is a deterministic fake so the
 * outcome is fixed: a Wednesday at noon UTC is IN_HOURS, so the rendered
 * message must be a member of the Affirmative_Pool.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { initApp, type AppController, type AppDependencies } from "./main";
import { MESSAGE_POOLS } from "./data/pools";
import type { Clock, PreferenceStore, RandomSource, TimezoneProvider } from "./adapters/types";

/** IANA zones offered by the fake provider (Requirement 5.1). */
const SUPPORTED_ZONES = ["UTC", "Europe/London", "America/New_York"];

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

/**
 * Deterministic fake adapters. The clock is pinned to Wednesday
 * 2024-01-03 12:00:00 UTC (IN_HOURS in UTC); random always yields 0 so the
 * selector deterministically picks the first pool member; the store is empty
 * so preferences resolve to defaults; the timezone provider reports UTC.
 */
function makeFakeDeps(): AppDependencies {
  const clock: Clock = {
    now: () => new Date(Date.UTC(2024, 0, 3, 12, 0, 0)),
  };
  const random: RandomSource = {
    next: () => 0,
  };
  const store: PreferenceStore = {
    load: () => null,
    save: () => true,
  };
  const timezoneProvider: TimezoneProvider = {
    browserTimezone: () => "UTC",
    isValid: (tz: string) => {
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    },
    supportedTimezones: () => [...SUPPORTED_ZONES],
  };
  const holidayProvider = {
    current: () => new Set<string>(),
    refresh: async () => new Set<string>(),
  };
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

describe("initial load rendering (integration)", () => {
  let controller: AppController | undefined;

  beforeEach(() => {
    buildDom();
    controller = undefined;
  });

  afterEach(() => {
    controller?.dispose();
    controller = undefined;
  });

  it("evaluates state and renders one non-empty message without interaction (Req 2.1, 2.4)", () => {
    controller = initApp(makeFakeDeps());

    const messageEl = document.getElementById("message");
    expect(messageEl).not.toBeNull();

    const text = messageEl?.textContent ?? "";
    // Display_Area is never left empty (Requirements 2.4, 2.5).
    expect(text.trim().length).toBeGreaterThan(0);
    // The rendered text is exactly what the controller recorded as its state.
    expect(text).toBe(controller.state.currentPhrase);
  });

  it("shows a message from the Affirmative_Pool for IN_HOURS at Wednesday noon UTC (Req 2.2, 3.4)", () => {
    controller = initApp(makeFakeDeps());

    const text = document.getElementById("message")?.textContent ?? "";
    // Wednesday noon UTC is within Working_Hours, so the phrase must belong to
    // the Affirmative_Pool and never the Dismissive_Pool (pools are disjoint).
    expect(MESSAGE_POOLS.affirmative).toContain(text);
    expect(MESSAGE_POOLS.dismissive).not.toContain(text);
  });

  it("presents exactly one message element in the Display_Area (Req 3.5)", () => {
    controller = initApp(makeFakeDeps());

    const displayArea = document.getElementById("display-area");
    expect(displayArea).not.toBeNull();

    const messageElements = displayArea?.querySelectorAll("#message") ?? [];
    expect(messageElements.length).toBe(1);

    // Only one message node carries text within the Display_Area.
    const nonEmpty = Array.from(
      displayArea?.querySelectorAll<HTMLElement>("*") ?? [],
    ).filter((el) => (el.textContent ?? "").trim().length > 0);
    // The <section> itself and the <p> both report text; the message node is
    // the sole text-bearing leaf.
    const leafTextNodes = nonEmpty.filter((el) => el.children.length === 0);
    expect(leafTextNodes.length).toBe(1);
    expect(leafTextNodes[0].id).toBe("message");
  });

  it("populates the timezone control from the provider with the active zone selected (Req 5.1)", () => {
    controller = initApp(makeFakeDeps());

    const select = document.getElementById("timezone-select") as HTMLSelectElement;
    expect(select).not.toBeNull();
    expect(select.options.length).toBe(SUPPORTED_ZONES.length);
    expect(select.value).toBe("UTC");
    expect(controller.state.activeTimezone).toBe("UTC");
  });

  it("does not flag the timezone as unresolved for a valid zone (Req 1.5, 2.1)", () => {
    controller = initApp(makeFakeDeps());

    expect(controller.state.timezoneUnresolved).toBe(false);
    const notice = document.getElementById("timezone-notice") as HTMLElement;
    expect(notice.hidden).toBe(true);
  });
});
