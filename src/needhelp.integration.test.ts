/**
 * Integration test for the /needhelp page controller.
 *
 * Drives the real {@link initNeedHelp} against a jsdom DOM that mirrors
 * `needhelp.html`, using injected fake adapters so the load sequence is
 * deterministic. Verifies the book list renders, the persisted theme is
 * applied on load, and the theme toggle flips + persists.
 */

import { initNeedHelp, type NeedHelpDependencies } from "./needhelp";
import type { Preferences } from "./core/types";

/** Build the DOM structure that `needhelp.html` provides at runtime. */
function buildDom(): void {
  document.body.innerHTML = `
    <main id="needhelp-app" class="app">
      <div class="topbar">
        <button
          type="button"
          id="theme-toggle"
          class="theme-toggle"
          aria-label="Toggle light and dark theme"
          title="Toggle theme"
        >🌙</button>
      </div>
      <div class="stage stage--help">
        <h1 class="question">Need help?</h1>
        <p class="help-intro">A few books on getting your work–life balance back.</p>
        <ul id="book-list" class="book-list"></ul>
      </div>
      <footer class="footer">
        <a href="/" id="back-button" class="back-button">← Back</a>
      </footer>
    </main>
  `;
}

/** True when `tz` is a valid IANA zone, via a try/catch around Intl. */
function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Build fake deps with an overridable store and OS preference. */
function makeDeps(
  overrides: {
    load?: () => Partial<Preferences> | null;
    prefersDark?: boolean;
  } = {},
): { deps: NeedHelpDependencies; saveSpy: (prefs: Preferences) => boolean } {
  const saved: Preferences[] = [];
  const saveSpy = (prefs: Preferences): boolean => {
    saved.push(prefs);
    return true;
  };
  const deps: NeedHelpDependencies = {
    store: {
      load: overrides.load ?? (() => null),
      save: saveSpy,
    },
    timezoneProvider: {
      browserTimezone: () => "UTC",
      isValid: isValidTimezone,
      supportedTimezones: () => ["UTC"],
    },
    themeQuery: {
      prefersDark: () => overrides.prefersDark ?? false,
      onChange: () => () => {},
    },
  };
  // Attach the captured list so tests can assert on it via the spy closure.
  (saveSpy as unknown as { calls: Preferences[] }).calls = saved;
  return { deps, saveSpy };
}

describe("initNeedHelp", () => {
  let dispose: (() => void) | null = null;

  beforeEach(() => {
    buildDom();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    dispose?.();
    dispose = null;
    document.body.innerHTML = "";
  });

  it("renders 5 book cards with safe outbound links", () => {
    const { deps } = makeDeps();
    dispose = initNeedHelp(deps);

    const items = document.querySelectorAll("#book-list li.book");
    expect(items).toHaveLength(5);

    const firstLink = items[0].querySelector("a") as HTMLAnchorElement | null;
    expect(firstLink).not.toBeNull();
    expect(firstLink!.getAttribute("href")!.startsWith("https://")).toBe(true);
    expect(firstLink!.getAttribute("target")).toBe("_blank");
    expect(firstLink!.getAttribute("rel")).toContain("noopener");
  });

  it("applies the default light theme on load when nothing is stored", () => {
    const { deps } = makeDeps();
    dispose = initNeedHelp(deps);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.getElementById("theme-toggle")!.textContent).toBe("🌙");
  });

  it("flips to dark and persists when the toggle is clicked", () => {
    const { deps, saveSpy } = makeDeps();
    dispose = initNeedHelp(deps);

    const toggle = document.getElementById("theme-toggle")!;
    toggle.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(toggle.textContent).toBe("☀️");

    const calls = (saveSpy as unknown as { calls: Preferences[] }).calls;
    expect(calls.length).toBe(1);
    expect(calls[0].theme).toBe("dark");
  });

  it("applies a stored dark theme on load", () => {
    const { deps } = makeDeps({
      load: () => ({ timezone: "UTC", theme: "dark" }),
    });
    dispose = initNeedHelp(deps);

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.getElementById("theme-toggle")!.textContent).toBe("☀️");
  });
});
