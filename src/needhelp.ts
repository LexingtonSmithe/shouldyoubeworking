/**
 * Controller for the /needhelp page.
 *
 * This is a deliberately small, throwaway-simple page: it lists a few
 * work-life-balance book recommendations and shares the main app's theme so the
 * two pages feel like one site. It reuses the existing theme infrastructure
 * rather than reinventing it:
 *
 *   1. Resolve + apply the persisted theme on load, using the SAME precedence as
 *      the main page (stored theme wins, else OS preference, else light).
 *   2. Render the book list from {@link BOOK_RECOMMENDATIONS} into `#book-list`.
 *   3. Wire the theme toggle (flip light<->dark, apply, persist).
 *   4. Follow OS color-scheme changes until the visitor picks a theme, mirroring
 *      the main page's behavior for consistency.
 *
 * The back button is a plain anchor to "/" and needs no JavaScript.
 *
 * The logic is factored behind {@link initNeedHelp} with injectable deps so a
 * jsdom test can drive it with fakes; {@link renderBookList} is exported as a
 * pure DOM builder for direct testing.
 */

import type { Preferences, ThemeId } from "./core/types";
import type { PreferenceStore, ThemeQuery, TimezoneProvider } from "./adapters/types";

import { resolvePreferences } from "./core/preferences";
import { applyTheme, renderThemeToggle } from "./ui/render";

import { localStoragePreferenceStore } from "./adapters/preferenceStore";
import { intlTimezoneProvider } from "./adapters/timezoneProvider";
import { mediaThemeQuery } from "./adapters/themeQuery";

import { BOOK_RECOMMENDATIONS, type BookRecommendation } from "./data/books";

/** Stable element identifiers shared with `needhelp.html`. */
const SELECTORS = {
  /** Theme toggle button (sun/moon emoji) that flips light<->dark. */
  themeToggle: "theme-toggle",
  /** The `<ul>` the book cards are rendered into. */
  bookList: "book-list",
} as const;

/**
 * Injectable dependencies for the help page. Defaults to the real browser
 * adapters; tests inject fakes. Only the theme-relevant adapters are needed:
 * the timezone provider exists solely to satisfy {@link resolvePreferences}
 * (the resolved timezone is irrelevant to this page but keeps the stored shape
 * complete when we persist).
 */
export interface NeedHelpDependencies {
  store: PreferenceStore;
  timezoneProvider: TimezoneProvider;
  themeQuery: ThemeQuery;
}

/** The concrete adapters used when running in a real browser. */
export const defaultNeedHelpDependencies: NeedHelpDependencies = {
  store: localStoragePreferenceStore,
  timezoneProvider: intlTimezoneProvider,
  themeQuery: mediaThemeQuery,
};

/**
 * Build the book list DOM into the given `<ul>` from the provided books.
 *
 * Each entry becomes an `<li class="book">` containing an outbound
 * `<a class="book__link">` (opens in a new tab with `rel="noopener noreferrer"`)
 * with the title, a `<span class="book__author">` ("by Author"), and, when
 * present, the blurb in a `<p class="book__blurb">`. Built entirely with
 * `createElement` (no innerHTML) so it is safe against untrusted-looking data.
 *
 * Existing children are cleared first so repeated calls stay idempotent.
 *
 * @param list The `<ul>` element to populate.
 * @param books The recommendations to render.
 */
export function renderBookList(
  list: HTMLUListElement,
  books: readonly BookRecommendation[],
): void {
  list.replaceChildren();

  for (const book of books) {
    const item = document.createElement("li");
    item.className = "book";

    const link = document.createElement("a");
    link.className = "book__link";
    link.href = book.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = book.title;
    item.appendChild(link);

    const author = document.createElement("span");
    author.className = "book__author";
    author.textContent = `by ${book.author}`;
    item.appendChild(author);

    if (book.blurb != null && book.blurb.length > 0) {
      const blurb = document.createElement("p");
      blurb.className = "book__blurb";
      blurb.textContent = book.blurb;
      item.appendChild(blurb);
    }

    list.appendChild(item);
  }
}

/**
 * Run the help page's load sequence and wire the theme toggle.
 *
 * Resolves the persisted theme (stored -> OS -> light), applies it, renders the
 * book list, and installs the toggle + OS-live-update listeners. Mirrors the
 * main page so the theme stays consistent across pages (both share the same
 * localStorage key + origin).
 *
 * @param deps The adapters to run against. Defaults to the real browser
 *   adapters; tests inject fakes.
 * @returns A disposer that removes the theme toggle listener and the OS
 *   color-scheme subscription (for test cleanup).
 */
export function initNeedHelp(
  deps: NeedHelpDependencies = defaultNeedHelpDependencies,
): () => void {
  const { store, timezoneProvider, themeQuery } = deps;

  // Resolve preferences with the same precedence as the main page. The
  // timezone is irrelevant to this page, but resolving it gives us the theme
  // and keeps the stored shape complete when we persist a toggle.
  const raw = store.load();
  const prefs = resolvePreferences(
    raw,
    timezoneProvider.browserTimezone(),
    (tz) => timezoneProvider.isValid(tz),
    themeQuery.prefersDark(),
  );

  // Track the active theme locally so the toggle can flip it.
  let activeTheme: ThemeId = prefs.theme;

  // A valid stored theme counts as a prior explicit choice; a toggle click
  // (below) also flips this true. While false, OS changes live-update the
  // theme; once true they no longer override it.
  const storedTheme = raw?.theme;
  let themeIsUserChosen = storedTheme === "light" || storedTheme === "dark";

  // Apply the resolved theme to the whole UI and reflect it in the toggle.
  applyTheme(activeTheme);
  renderThemeToggle(activeTheme);

  // Render the book list.
  const list = document.getElementById(SELECTORS.bookList);
  if (list instanceof HTMLUListElement) {
    renderBookList(list, BOOK_RECOMMENDATIONS);
  }

  // Theme toggle: flip light<->dark, apply, reflect, and persist (keeping the
  // resolved timezone so the stored shape stays complete).
  const themeToggle = document.getElementById(SELECTORS.themeToggle);
  const onThemeToggle = (): void => {
    const next: ThemeId = activeTheme === "dark" ? "light" : "dark";
    activeTheme = next;
    applyTheme(next);
    renderThemeToggle(next);
    const toSave: Preferences = { timezone: prefs.timezone, theme: next };
    store.save(toSave);
    // The visitor has explicitly chosen a theme, so OS changes no longer win.
    themeIsUserChosen = true;
  };
  themeToggle?.addEventListener("click", onThemeToggle);

  // OS theme live-update: while the visitor has not explicitly chosen a theme,
  // follow OS color-scheme changes. We deliberately do NOT persist here.
  const unsubscribeTheme = themeQuery.onChange((prefersDark) => {
    if (themeIsUserChosen) {
      return;
    }
    const next: ThemeId = prefersDark ? "dark" : "light";
    activeTheme = next;
    applyTheme(next);
    renderThemeToggle(next);
  });

  return () => {
    themeToggle?.removeEventListener("click", onThemeToggle);
    unsubscribeTheme();
  };
}

/**
 * Bootstrap the help page in a real browser. Guarded so importing this module
 * in a non-DOM test environment does not trigger initialization; tests call
 * {@link initNeedHelp} directly with a prepared DOM and injected adapters.
 */
if (typeof document !== "undefined" && document.getElementById("book-list") !== null) {
  initNeedHelp();
}
