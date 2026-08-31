/**
 * Integration test for new-message events (task 9.2).
 *
 * Drives the real {@link initApp} controller against a jsdom DOM that mirrors
 * `index.html`, using injected fake adapters so selection is deterministic.
 * Verifies that a spacebar keypress and a page click each re-evaluate the
 * schedule and select a new message, replacing the Display_Area content, and
 * that clicking a control does not double-handle as a new-message request.
 *
 * _Requirements: 4.1, 4.2, 4.3_
 */

import { initApp, type AppController, type AppDependencies } from "./main";

/** Build the DOM structure that `index.html` provides at runtime. */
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
        <p id="timezone-notice" class="notice notice--timezone" hidden>
          The selected timezone could not be resolved.
        </p>
        <p id="save-notice" class="notice notice--save" hidden>
          Your preference could not be saved.
        </p>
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

/**
 * Fixed instant: Wednesday 2024-01-03 12:00:00 UTC. Evaluated in UTC this
 * falls within Working_Hours, so the Affirmative_Pool (four distinct phrases)
 * is used and no-immediate-repeat selection applies.
 */
const IN_HOURS_INSTANT = new Date(Date.UTC(2024, 0, 3, 12, 0, 0));

/**
 * Build fake adapters. The random source returns a controllable sequence so
 * successive selections from the four-phrase affirmative pool differ.
 */
function buildFakeDeps(): AppDependencies {
  let calls = 0;
  const seq = [0, 0.5, 0.99, 0.25];
  return {
    clock: { now: () => IN_HOURS_INSTANT },
    store: { load: () => null, save: () => true },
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
      supportedTimezones: () => ["UTC", "Europe/London"],
    },
    random: {
      next: () => seq[calls++ % seq.length],
    },
    holidayProvider: {
      current: () => new Set<string>(),
      refresh: async () => new Set<string>(),
    },
    location: { href: () => "https://example.test/", search: () => "" },
    sharer: { share: async () => "copied" as const },
    themeQuery: { prefersDark: () => false, onChange: () => () => {} },
  };
}

function messageText(): string {
  return document.getElementById("message")?.textContent ?? "";
}

describe("new-message events (integration)", () => {
  let controller: AppController;

  beforeEach(() => {
    buildDom();
    controller = initApp(buildFakeDeps());
  });

  afterEach(() => {
    controller.dispose();
    document.body.innerHTML = "";
  });

  it("re-evaluates and selects a new message on spacebar keypress (Req 4.1, 4.3)", () => {
    const initial = messageText();
    expect(initial).not.toBe("");

    const event = new KeyboardEvent("keydown", {
      key: " ",
      code: "Space",
      bubbles: true,
      cancelable: true,
    });
    // preventDefault path (Req 4.3 no page scroll) must not error.
    expect(() => document.dispatchEvent(event)).not.toThrow();
    expect(event.defaultPrevented).toBe(true);

    const afterSpace = messageText();
    expect(afterSpace).not.toBe("");
    expect(afterSpace).not.toBe(initial);
  });

  it("re-evaluates and selects a new message on page click (Req 4.2)", () => {
    const initial = messageText();
    expect(initial).not.toBe("");

    document
      .getElementById("app")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const afterClick = messageText();
    expect(afterClick).not.toBe("");
    expect(afterClick).not.toBe(initial);
  });

  it("replaces the Display_Area content on successive spacebar and click (Req 4.1, 4.2, 4.3)", () => {
    const initial = messageText();

    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: " ",
        code: "Space",
        bubbles: true,
        cancelable: true,
      }),
    );
    const afterSpace = messageText();

    document
      .getElementById("app")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const afterClick = messageText();

    expect(afterSpace).not.toBe(initial);
    expect(afterClick).not.toBe(afterSpace);
    expect(afterClick).not.toBe("");
  });

  it("does not treat a click on the timezone control as a new-message request (Req 4.3)", () => {
    const initial = messageText();

    const select = document.getElementById("timezone-select");
    select?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    // Control clicks are excluded from new-message handling, so the displayed
    // message is unchanged.
    expect(messageText()).toBe(initial);
  });
});
