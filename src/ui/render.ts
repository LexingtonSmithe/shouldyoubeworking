/**
 * Rendering helpers for Should You Be Working?
 *
 * These functions perform the DOM side effects the controller needs: writing a
 * single message into the Display_Area, applying the visual theme, toggling the
 * graceful-degradation indications, and populating the timezone selection
 * control. They operate against the stable selectors defined in `index.html`
 * and hold no state of their own, so they can be exercised directly under
 * jsdom.
 *
 * _Requirements: 2.5, 3.5, 5.1, 6.3, 1.5, 7.3_
 */

import type { ForcedAnswer, ThemeId } from "../core/types";
import type { TimestampSegment } from "../core/timestamp";
import { FALLBACK_MESSAGE } from "../data/pools";

/** Stable element identifiers shared with `index.html`. */
export const SELECTORS = {
  message: "message",
  timestamp: "timestamp",
  timezoneNotice: "timezone-notice",
  saveNotice: "save-notice",
  timezoneSelect: "timezone-select",
  themeToggle: "theme-toggle",
  answerYes: "answer-yes",
  answerNo: "answer-no",
  shareStatus: "share-status",
} as const;

/** Class name toggled on the answers container while a forced answer is active. */
const SHARE_ANSWERS_SELECTOR = ".share__answers";
const IS_CHOOSING_CLASS = "is-choosing";

/**
 * Resolves a required element by id, throwing when it is missing so wiring
 * mistakes surface immediately rather than silently no-op'ing.
 */
function requireElement<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id) as T | null;
  if (el === null) {
    throw new Error(`render: required element #${id} was not found`);
  }
  return el;
}

/**
 * Renders exactly one message into the Display_Area.
 *
 * When `message` is `null` (no state available or the resolved pool was empty),
 * the {@link FALLBACK_MESSAGE} is shown so the Display_Area is never left empty
 * (Requirements 2.5, 3.5).
 *
 * @param message The phrase to display, or `null` to fall back.
 * @returns The text actually written to the Display_Area.
 */
export function renderMessage(message: string | null): string {
  const text = message ?? FALLBACK_MESSAGE;
  const el = requireElement(SELECTORS.message);
  el.textContent = text;
  fitMessageToWidth();
  return text;
}

/** Smallest font-size the fitter will apply, in pixels. */
const MIN_MESSAGE_FONT_SIZE_PX = 12;
/** Safety factor applied to the scale ratio to absorb sub-pixel metrics. */
const FIT_SAFETY_FACTOR = 0.98;
/** Upper bound on refinement iterations so the loop can never run away. */
const FIT_MAX_ITERATIONS = 200;

/**
 * Shrinks the answer's font-size so it renders on a single line within the
 * Display_Area, and restores it to the CSS maximum for phrases that already
 * fit.
 *
 * The message is kept on one line by `white-space: nowrap` (see styles.css);
 * this helper measures the laid-out text and reduces the font-size until the
 * message no longer overflows its container. It first resets any previously
 * applied inline size so short phrases scale back up to the base/maximum.
 *
 * The helper is deliberately tolerant of environments without a layout engine
 * (e.g. jsdom, where element widths are `0`): in that case it returns without
 * changing anything, so it is safe to call from every render path.
 */
export function fitMessageToWidth(): void {
  const el = document.getElementById(SELECTORS.message);
  const container = document.getElementById("display-area");
  if (el === null || container === null) {
    return;
  }

  // Reset to the CSS-defined maximum so short phrases scale back up and the
  // measurement below reflects the base size, not a previously shrunk one.
  el.style.fontSize = "";

  const containerWidth = container.clientWidth;
  const text = el.textContent ?? "";

  // Guard for non-layout environments (jsdom) and empty content: without a real
  // layout, widths are 0, so there is nothing meaningful to fit.
  if (!Number.isFinite(containerWidth) || containerWidth <= 0 || text === "") {
    return;
  }

  // Already fits on one line at the maximum size: nothing to do.
  if (el.scrollWidth <= containerWidth) {
    return;
  }

  const computed =
    typeof window !== "undefined" && typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(el)
      : null;
  const currentPx = computed ? parseFloat(computed.fontSize) : NaN;
  if (!Number.isFinite(currentPx) || currentPx <= 0) {
    return;
  }

  // First pass: scale by the width ratio (with a small safety margin), floored
  // to a sensible minimum.
  const ratio = (containerWidth / el.scrollWidth) * FIT_SAFETY_FACTOR;
  let newSize = Math.floor(currentPx * ratio);
  if (newSize < MIN_MESSAGE_FONT_SIZE_PX) {
    newSize = MIN_MESSAGE_FONT_SIZE_PX;
  }
  el.style.fontSize = `${newSize}px`;

  // Refinement: a single ratio pass can be slightly off due to letter metrics,
  // so step down 1px at a time until it fits or we hit the floor.
  let iterations = 0;
  while (
    el.scrollWidth > containerWidth &&
    newSize > MIN_MESSAGE_FONT_SIZE_PX &&
    iterations < FIT_MAX_ITERATIONS
  ) {
    newSize -= 1;
    el.style.fontSize = `${newSize}px`;
    iterations += 1;
  }
}

/**
 * Applies the visual theme to the whole UI by setting `data-theme` on the root
 * `<html>` element (Requirements 6.3).
 *
 * @param theme The theme identifier to apply.
 */
export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme;
}

/**
 * Update the theme toggle button to reflect the theme it will switch TO.
 *
 * Convention: the button shows the theme the user would get by clicking it.
 * In light mode it shows a moon (🌙 = switch to dark); in dark mode it shows a
 * sun (☀️ = switch to light). The accessible label/title are updated to match.
 *
 * Tolerant of a missing element (returns silently) so it is safe to call from
 * every render path.
 *
 * @param theme The currently active theme.
 */
export function renderThemeToggle(theme: ThemeId): void {
  const el = document.getElementById(SELECTORS.themeToggle);
  if (el === null) {
    return;
  }
  const switchingToDark = theme === "light";
  el.textContent = switchingToDark ? "🌙" : "☀️";
  const label = switchingToDark ? "Switch to dark theme" : "Switch to light theme";
  el.setAttribute("aria-label", label);
  el.setAttribute("title", label);
}

/**
 * Toggles the "timezone could not be resolved" indication (Requirement 1.5).
 *
 * @param visible `true` to show the notice, `false` to hide it.
 */
export function setTimezoneNotice(visible: boolean): void {
  const el = requireElement(SELECTORS.timezoneNotice);
  el.hidden = !visible;
}

/**
 * Toggles the "preference could not be saved" indication (Requirement 7.3).
 *
 * @param visible `true` to show the notice, `false` to hide it.
 */
export function setSaveNotice(visible: boolean): void {
  const el = requireElement(SELECTORS.saveNotice);
  el.hidden = !visible;
}

/**
 * Populates the timezone selection control with the supported zones and marks
 * the active zone as selected (Requirement 5.1).
 *
 * Existing options are cleared first so the control reflects exactly the
 * provided list. When `selected` is present in `zones`, it becomes the selected
 * option; otherwise the control falls back to its first option.
 *
 * @param zones The IANA timezone identifiers to offer.
 * @param selected The currently Active_Timezone to preselect, if any.
 */
export function populateTimezoneSelect(
  zones: readonly string[],
  selected?: string | null,
): void {
  const select = requireElement<HTMLSelectElement>(SELECTORS.timezoneSelect);
  select.replaceChildren();

  for (const zone of zones) {
    const option = document.createElement("option");
    option.value = zone;
    option.textContent = zone;
    if (selected != null && zone === selected) {
      option.selected = true;
    }
    select.append(option);
  }

  if (selected != null && zones.includes(selected)) {
    select.value = selected;
  }
}

/**
 * Reflect the current forced answer in the Yes/No share buttons.
 *
 * Sets `aria-pressed` on each button ("true" when its `data-answer` matches
 * `forced`, else "false") and toggles the `is-choosing` class on the
 * `.share__answers` container (present when a selection is active, absent when
 * `forced` is null). Tolerant of missing share markup: if any element is
 * absent the helper returns silently so tests with partial DOM do not crash.
 *
 * @param forced The current forced answer, or null when none is selected.
 */
export function renderForcedAnswerButtons(forced: ForcedAnswer): void {
  const yes = document.getElementById(SELECTORS.answerYes);
  const no = document.getElementById(SELECTORS.answerNo);
  const container = document.querySelector<HTMLElement>(SHARE_ANSWERS_SELECTOR);
  if (yes === null || no === null || container === null) {
    return;
  }

  for (const button of [yes, no]) {
    const answer = button.getAttribute("data-answer");
    button.setAttribute("aria-pressed", answer === forced ? "true" : "false");
  }

  container.classList.toggle(IS_CHOOSING_CLASS, forced !== null);
}

/**
 * Show a transient share status message (e.g. "Copied to clipboard").
 *
 * Writes `message` into `#share-status`, clears the initial `hidden` attribute,
 * and adds the `is-visible` class so CSS fades it in (opacity 0 -> 1). No-op
 * when the element is absent. The controller schedules {@link hideShareStatus}
 * to fade it back out.
 *
 * @param message The status text to display.
 */
export function showShareStatus(message: string): void {
  const el = document.getElementById(SELECTORS.shareStatus);
  if (el === null) {
    return;
  }
  el.textContent = message;
  el.hidden = false;
  el.classList.add("is-visible");
}

/**
 * Fade the share status region out (no-op when the element is absent).
 *
 * Removes the `is-visible` class so CSS transitions opacity back to 0; the
 * element is deliberately left in the DOM (not re-`hidden`) so the fade is
 * visible rather than an instant `display:none` disappearance.
 */
export function hideShareStatus(): void {
  const el = document.getElementById(SELECTORS.shareStatus);
  if (el === null) {
    return;
  }
  el.classList.remove("is-visible");
}

/**
 * Render the timestamp line above the question from styled segments. Clears the
 * #timestamp element and appends a node per segment: bold segments become <b>,
 * underline segments become <u>, and plain segments become text nodes. Tolerant
 * of a missing element / non-DOM (returns silently).
 *
 * @param segments The styled runs of text to display.
 */
export function renderTimestamp(segments: TimestampSegment[]): void {
  if (typeof document === "undefined") return;
  const el = document.getElementById(SELECTORS.timestamp);
  if (el === null) return;
  el.replaceChildren(); // clear
  for (const seg of segments) {
    if (seg.style === "bold") {
      const b = document.createElement("b");
      b.textContent = seg.text;
      el.appendChild(b);
    } else if (seg.style === "underline") {
      const u = document.createElement("u");
      u.textContent = seg.text;
      el.appendChild(u);
    } else {
      el.appendChild(document.createTextNode(seg.text));
    }
  }
}

/** Solid background + white glyph colors for the generated favicon. */
const FAVICON_YES_BG = "#16a34a";
const FAVICON_NO_BG = "#dc2626";
const FAVICON_GLYPH_COLOR = "#ffffff";

/**
 * Reflect the current yes/no answer in the browser tab: sets document.title and
 * swaps the favicon to a generated icon (green check for yes, red cross for no).
 * Tolerant of non-DOM/unsupported environments (returns silently).
 *
 * The title is always set when a `document` exists; the favicon drawing is
 * skipped when there is no real 2d canvas context (e.g. jsdom) so tests can
 * assert the title without needing canvas support.
 *
 * @param answer The current forced/derived answer to reflect.
 */
export function renderTabState(answer: "yes" | "no"): void {
  if (typeof document === "undefined") {
    return;
  }

  document.title =
    answer === "yes"
      ? "Yes — Should you be working?"
      : "No — Should you be working?";

  try {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    if (ctx === null) {
      // No real 2d context (e.g. jsdom): skip the favicon, title is set above.
      return;
    }

    const isYes = answer === "yes";
    ctx.fillStyle = isYes ? FAVICON_YES_BG : FAVICON_NO_BG;
    ctx.fillRect(0, 0, 32, 32);

    ctx.fillStyle = FAVICON_GLYPH_COLOR;
    ctx.font = "bold 24px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isYes ? "\u2713" : "\u2717", 16, 17);

    const href = canvas.toDataURL("image/png");

    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (link === null) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = href;
  } catch {
    // Any canvas/DOM failure just skips the favicon; the title remains set.
  }
}
