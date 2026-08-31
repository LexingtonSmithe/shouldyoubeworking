/**
 * Integration test (jsdom) for the forced-answer / share-link feature.
 *
 * Drives the real {@link initApp} controller against a DOM mirroring
 * `index.html` (including the full `#share` block) with injected fake adapters,
 * locking in the end-to-end wiring:
 *   - `?answer=yes|no` parsed on load into state.forcedAnswer, reflected in the
 *     Yes/No buttons (aria-pressed) and the `.share__answers` is-choosing class,
 *     and honored when rendering (conflict pools on disagreement).
 *   - Clicking the Yes/No buttons updates the forced answer and re-renders.
 *   - The Share button builds a `?answer=` URL from the location, hands it to
 *     the injected sharer, shows "Copied to clipboard", and fades the status.
 *   - Sharing without a selection shows "Pick Yes or No first" and never copies.
 *
 * _Validates: forced-answer / share-link feature (link sharing)._
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { initApp, type AppController, type AppDependencies } from "./main";
import { MESSAGE_POOLS } from "./data/pools";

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
        <p id="timezone-notice" class="notice notice--timezone" hidden></p>
        <p id="save-notice" class="notice notice--save" hidden></p>
      </div>
      <p class="hint">Press <kbd class="kbd">space</kbd> or click.</p>
      <footer class="footer">
        <div id="share" class="share">
          <span class="share__label">Send to a friend with the answer</span>
          <div class="share__answers" role="group" aria-label="Forced answer to share">
            <button type="button" id="answer-yes" class="answer-btn" data-answer="yes" aria-pressed="false">Yes</button>
            <button type="button" id="answer-no" class="answer-btn" data-answer="no" aria-pressed="false">No</button>
          </div>
          <span class="share__arrow" aria-hidden="true">→</span>
          <button type="button" id="share-button" class="share-btn">Share</button>
          <span id="share-status" class="share__status" role="status" aria-live="polite" hidden></span>
        </div>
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

/** IN_HOURS instant: Wednesday 2024-01-03 12:00:00 UTC. */
const IN_HOURS_INSTANT = new Date(Date.UTC(2024, 0, 3, 12, 0, 0));
/** OUT_OF_HOURS instant: Saturday 2024-01-06 12:00:00 UTC (weekend). */
const OUT_OF_HOURS_INSTANT = new Date(Date.UTC(2024, 0, 6, 12, 0, 0));

interface FakeSetup {
  deps: AppDependencies;
  /** URLs passed to sharer.share, in call order. */
  shared: string[];
}

/**
 * Build fake adapters with a configurable location (href/search) and a sharer
 * spy that records every URL and reports "copied".
 */
function buildFakeDeps(options?: {
  instant?: Date;
  href?: string;
  search?: string;
}): FakeSetup {
  const instant = options?.instant ?? IN_HOURS_INSTANT;
  const href = options?.href ?? "https://example.test/";
  const search = options?.search ?? "";

  const shared: string[] = [];

  const deps: AppDependencies = {
    clock: { now: () => instant },
    store: {
      load: () => null,
      save: () => true,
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
    location: { href: () => href, search: () => search },
    sharer: {
      share: async (url: string) => {
        shared.push(url);
        return "copied" as const;
      },
    },
    themeQuery: { prefersDark: () => false, onChange: () => () => {} },
  };

  return { deps, shared };
}

function el(id: string): HTMLElement {
  return document.getElementById(id) as HTMLElement;
}

function messageText(): string {
  return el("message").textContent ?? "";
}

function answersContainer(): HTMLElement {
  return document.querySelector(".share__answers") as HTMLElement;
}

function click(id: string): void {
  el(id).dispatchEvent(new MouseEvent("click", { bubbles: true }));
}

describe("forced-answer / share-link feature (integration)", () => {
  let controller: AppController | undefined;

  beforeEach(() => {
    buildDom();
    controller = undefined;
  });

  afterEach(() => {
    controller?.dispose();
    controller = undefined;
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  it("no forced answer on load: both buttons neutral, not choosing", () => {
    const { deps } = buildFakeDeps({ search: "" });
    controller = initApp(deps);

    expect(el("answer-yes").getAttribute("aria-pressed")).toBe("false");
    expect(el("answer-no").getAttribute("aria-pressed")).toBe("false");
    expect(answersContainer().classList.contains("is-choosing")).toBe(false);

    // IN_HOURS, no forced answer -> affirmative pool.
    expect(MESSAGE_POOLS.affirmative).toContain(messageText());
  });

  it("loads with ?answer=no applied: button reflects it and message is the conflict pool", () => {
    const { deps } = buildFakeDeps({
      search: "?answer=no",
      instant: IN_HOURS_INSTANT,
    });
    controller = initApp(deps);

    expect(controller.state.forcedAnswer).toBe("no");
    expect(el("answer-no").getAttribute("aria-pressed")).toBe("true");
    expect(el("answer-yes").getAttribute("aria-pressed")).toBe("false");
    expect(answersContainer().classList.contains("is-choosing")).toBe(true);

    // IN_HOURS + forced "no" -> conflictShouldButNo.
    expect(MESSAGE_POOLS.conflictShouldButNo).toContain(messageText());
  });

  it("loads with ?answer=yes on an OUT_OF_HOURS instant: conflict no-but-yes", () => {
    const { deps } = buildFakeDeps({
      search: "?answer=yes",
      instant: OUT_OF_HOURS_INSTANT,
    });
    controller = initApp(deps);

    expect(controller.state.forcedAnswer).toBe("yes");
    expect(el("answer-yes").getAttribute("aria-pressed")).toBe("true");
    expect(el("answer-no").getAttribute("aria-pressed")).toBe("false");
    expect(answersContainer().classList.contains("is-choosing")).toBe(true);

    // OUT_OF_HOURS + forced "yes" -> conflictNoButYes.
    expect(MESSAGE_POOLS.conflictNoButYes).toContain(messageText());
  });

  it("clicking Yes selects it and updates the message, then clicking No flips it", () => {
    const { deps } = buildFakeDeps({ search: "", instant: IN_HOURS_INSTANT });
    controller = initApp(deps);

    // Start neutral, affirmative message.
    expect(MESSAGE_POOLS.affirmative).toContain(messageText());

    // Click Yes: IN_HOURS + forced "yes" agrees -> still affirmative.
    click("answer-yes");
    expect(controller.state.forcedAnswer).toBe("yes");
    expect(el("answer-yes").getAttribute("aria-pressed")).toBe("true");
    expect(el("answer-no").getAttribute("aria-pressed")).toBe("false");
    expect(answersContainer().classList.contains("is-choosing")).toBe(true);
    expect(MESSAGE_POOLS.affirmative).toContain(messageText());

    // Click No: IN_HOURS + forced "no" disagrees -> conflictShouldButNo.
    click("answer-no");
    expect(controller.state.forcedAnswer).toBe("no");
    expect(el("answer-no").getAttribute("aria-pressed")).toBe("true");
    expect(el("answer-yes").getAttribute("aria-pressed")).toBe("false");
    expect(MESSAGE_POOLS.conflictShouldButNo).toContain(messageText());
  });

  it("clicking a Yes/No button does not throw and leaves a valid pool member", () => {
    const { deps } = buildFakeDeps({ search: "", instant: IN_HOURS_INSTANT });
    controller = initApp(deps);

    expect(() => click("answer-yes")).not.toThrow();
    // Still a valid affirmative-pool member (yes agrees with IN_HOURS).
    expect(MESSAGE_POOLS.affirmative).toContain(messageText());
  });

  it("Share with a selection copies the ?answer URL and shows feedback", async () => {
    const { deps, shared } = buildFakeDeps({
      search: "",
      href: "https://example.test/app",
      instant: IN_HOURS_INSTANT,
    });
    controller = initApp(deps);

    click("answer-yes");
    click("share-button");

    // Let the async share() resolve and the status render (real timers here).
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(shared.length).toBe(1);
    expect(shared[shared.length - 1]).toContain("answer=yes");

    const status = el("share-status");
    expect(status.textContent).toBe("Copied to clipboard");
    expect(status.classList.contains("is-visible")).toBe(true);
    expect(status.hidden).toBe(false);
  });

  it("Share status fades out after the timeout", async () => {
    vi.useFakeTimers();
    const { deps, shared } = buildFakeDeps({
      search: "",
      href: "https://example.test/app",
      instant: IN_HOURS_INSTANT,
    });
    controller = initApp(deps);

    click("answer-yes");
    click("share-button");

    // Advance past the share-status fade timeout (~2500ms). We advance by a
    // bounded amount rather than draining every timer, because the controller
    // also installs a recurring minute-tick interval for the timestamp line
    // that would otherwise never terminate. This still flushes the awaited
    // share() promise chain and fires the scheduled fade-out.
    await vi.advanceTimersByTimeAsync(3000);

    expect(shared.length).toBe(1);
    const status = el("share-status");
    expect(status.classList.contains("is-visible")).toBe(false);
  });

  it("Share without a selection shows 'Pick Yes or No first' and does not copy", () => {
    const { deps, shared } = buildFakeDeps({ search: "" });
    controller = initApp(deps);

    expect(controller.state.forcedAnswer).toBeNull();

    click("share-button");

    expect(shared.length).toBe(0);
    expect(el("share-status").textContent).toBe("Pick Yes or No first");
  });
});
