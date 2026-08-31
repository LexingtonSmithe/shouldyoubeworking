/**
 * Integration test for the theme control (task 9.4).
 *
 * Drives the real {@link initApp} controller against a jsdom DOM that mirrors
 * `index.html`, using injected fake adapters so the load sequence is
 * deterministic. Verifies that clicking the `#theme-toggle` sun/moon button
 * flips the theme, applies `data-theme` to the root `<html>` element, updates
 * the in-memory Active_Theme, refreshes the toggle emoji, and persists the
 * choice via the Preference_Store.
 *
 * _Requirements: 6.2, 6.3, 7.2_
 */

import { initApp, type AppController, type AppDependencies } from "./main";
import type { Preferences } from "./core/types";

/** Build the DOM structure that `index.html` provides at runtime. */
function buildDom(): void {
  document.body.innerHTML = `
    <main id="app" class="app">
      <div class="topbar">
        <button
          type="button"
          id="theme-toggle"
          class="theme-toggle"
          aria-label="Toggle light and dark theme"
          title="Toggle theme"
        >🌙</button>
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
      <p class="hint">Press <kbd class="kbd">space</kbd> or click.</p>
      <footer class="footer">
        <div class="controls">
          <label class="control control--hidden" for="timezone-select">
            <span class="control__label">Timezone</span>
            <select id="timezone-select" class="control__input"></select>
          </label>
        </div>
      </footer>
    </main>
  `;
}

/** Fixed instant: Wednesday 2024-01-03 12:00:00 UTC. */
const FIXED_INSTANT = new Date(Date.UTC(2024, 0, 3, 12, 0, 0));

/**
 * Build fake adapters plus a spy list capturing every persisted
 * {@link Preferences}. `load` returns null so no stored preferences exist and
 * the resolved theme falls back to the default ("light").
 */
function buildFakeDeps(): { deps: AppDependencies; saved: Preferences[] } {
  const saved: Preferences[] = [];
  const deps: AppDependencies = {
    clock: { now: () => FIXED_INSTANT },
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
      supportedTimezones: () => ["UTC", "Europe/London"],
    },
    random: { next: () => 0 },
    holidayProvider: {
      current: () => new Set<string>(),
      refresh: async () => new Set<string>(),
    },
    location: { href: () => "https://example.test/", search: () => "" },
    sharer: { share: async () => "copied" as const },
    themeQuery: { prefersDark: () => false, onChange: () => () => {} },
  };
  return { deps, saved };
}

function themeToggle(): HTMLButtonElement {
  return document.getElementById("theme-toggle") as HTMLButtonElement;
}

function clickThemeToggle(): void {
  themeToggle().dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

function toggleEmoji(): string {
  return themeToggle().textContent ?? "";
}

function rootTheme(): string | undefined {
  return document.documentElement.dataset.theme;
}

describe("theme control (integration)", () => {
  let controller: AppController;
  let saved: Preferences[];

  beforeEach(() => {
    buildDom();
    const fake = buildFakeDeps();
    saved = fake.saved;
    controller = initApp(fake.deps);
  });

  afterEach(() => {
    controller.dispose();
    document.body.innerHTML = "";
    delete document.documentElement.dataset.theme;
  });

  it("applies the resolved default theme to the root element on load (Req 6.3)", () => {
    // No stored preferences -> default theme "light" applied to <html>.
    expect(rootTheme()).toBe("light");
    expect(controller.state.activeTheme).toBe("light");
    // Toggle shows the moon on load (light => "switch to dark").
    expect(toggleEmoji()).toBe("🌙");
  });

  it("toggles to dark and persists when the toggle is clicked (Req 6.2, 6.3, 7.2)", () => {
    const savesBefore = saved.length;

    clickThemeToggle();

    // Req 6.2, 6.3: the whole UI reflects the theme via the root element.
    expect(rootTheme()).toBe("dark");
    // In-memory Active_Theme tracks the selection.
    expect(controller.state.activeTheme).toBe("dark");
    // Req 7.2: the choice is persisted via the Preference_Store.
    expect(saved.length).toBe(savesBefore + 1);
    expect(saved[saved.length - 1].theme).toBe("dark");
    // Toggle now shows the sun (dark => "switch to light").
    expect(toggleEmoji()).toBe("☀️");
  });

  it("toggles back to light and persists on a second click (Req 6.2, 6.3, 7.2)", () => {
    clickThemeToggle();
    expect(rootTheme()).toBe("dark");

    clickThemeToggle();

    expect(rootTheme()).toBe("light");
    expect(controller.state.activeTheme).toBe("light");
    expect(saved[saved.length - 1].theme).toBe("light");
    // Back to the moon (light => "switch to dark").
    expect(toggleEmoji()).toBe("🌙");
  });
});
