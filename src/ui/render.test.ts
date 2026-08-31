// Unit tests for the rendering helpers (jsdom environment).
//
// These exercise the DOM side effects in `render.ts` against a minimal DOM that
// mirrors the relevant structure in `index.html`. The global `afterEach` in
// `vitest.setup.ts` clears `document.body` and the root `data-theme` between
// tests, so each case starts from a clean slate.
//
// _Requirements: 2.5, 6.3, 7.3, 1.5_
import {
  renderMessage,
  applyTheme,
  setTimezoneNotice,
  setSaveNotice,
  populateTimezoneSelect,
  renderTimestamp,
  renderTabState,
  SELECTORS,
} from "./render";
import { FALLBACK_MESSAGE } from "../data/pools";

beforeEach(() => {
  // Mirror the relevant structure of index.html: a message paragraph, the two
  // graceful-degradation notices (hidden by default), and an empty select.
  document.body.innerHTML = `
    <p id="${SELECTORS.message}"></p>
    <p id="${SELECTORS.timestamp}"></p>
    <p id="${SELECTORS.timezoneNotice}" hidden></p>
    <p id="${SELECTORS.saveNotice}" hidden></p>
    <select id="${SELECTORS.timezoneSelect}"></select>
  `;
});

const originalTitle = document.title;
afterEach(() => {
  document.title = originalTitle;
});

describe("renderMessage", () => {
  it("renders FALLBACK_MESSAGE for a null selection and leaves the Display_Area non-empty (Requirement 2.5)", () => {
    const returned = renderMessage(null);

    const message = document.getElementById(SELECTORS.message);
    expect(message?.textContent).toBe(FALLBACK_MESSAGE);
    // The fallback must be a real, non-empty phrase so the area is never blank.
    expect((message?.textContent ?? "").length).toBeGreaterThan(0);
    expect(returned).toBe(FALLBACK_MESSAGE);
  });

  it("renders the provided phrase verbatim", () => {
    const returned = renderMessage("Yes.");

    expect(document.getElementById(SELECTORS.message)?.textContent).toBe("Yes.");
    expect(returned).toBe("Yes.");
  });
});

describe("applyTheme (Requirement 6.3)", () => {
  it("sets data-theme to dark", () => {
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("sets data-theme to light", () => {
    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});

describe("setTimezoneNotice (Requirement 1.5)", () => {
  it("toggles the timezone notice visibility", () => {
    const notice = document.getElementById(
      SELECTORS.timezoneNotice,
    ) as HTMLElement;

    setTimezoneNotice(true);
    expect(notice.hidden).toBe(false);

    setTimezoneNotice(false);
    expect(notice.hidden).toBe(true);
  });
});

describe("setSaveNotice (Requirement 7.3)", () => {
  it("toggles the save-failure notice visibility", () => {
    const notice = document.getElementById(SELECTORS.saveNotice) as HTMLElement;

    setSaveNotice(true);
    expect(notice.hidden).toBe(false);

    setSaveNotice(false);
    expect(notice.hidden).toBe(true);
  });
});

describe("renderTimestamp", () => {
  it("sets the #timestamp text", () => {
    renderTimestamp([
      { text: "It is " },
      { text: "9:00", style: "bold" },
      { text: " on a " },
      { text: "Monday", style: "bold" },
      { text: "." },
    ]);
    // textContent flattens the appended child nodes back into the full phrase.
    expect(document.getElementById(SELECTORS.timestamp)?.textContent).toBe(
      "It is 9:00 on a Monday.",
    );
    // The bold segments become <b> elements.
    const bolds = document.querySelectorAll("#timestamp b");
    expect(bolds.length).toBe(2);
    expect(Array.from(bolds).some((b) => b.textContent === "9:00")).toBe(true);
  });

  it("renders an underline segment as a <u> element", () => {
    renderTimestamp([
      { text: "x " },
      { text: "BANK HOLIDAY", style: "underline" },
    ]);
    expect(document.querySelector("#timestamp u")?.textContent).toBe(
      "BANK HOLIDAY",
    );
  });

  it("is a no-op when the element is absent", () => {
    document.getElementById(SELECTORS.timestamp)?.remove();
    expect(() => renderTimestamp([{ text: "nothing" }])).not.toThrow();
  });
});

describe("renderTabState", () => {
  it("sets the yes title", () => {
    renderTabState("yes");
    expect(document.title).toBe("Yes — Should you be working?");
  });

  it("sets the no title", () => {
    renderTabState("no");
    expect(document.title).toBe("No — Should you be working?");
  });
});

describe("populateTimezoneSelect", () => {
  it("creates an option per zone and preselects the active zone", () => {
    const select = document.getElementById(
      SELECTORS.timezoneSelect,
    ) as HTMLSelectElement;

    populateTimezoneSelect(["UTC", "Europe/London"], "Europe/London");

    expect(select.options.length).toBe(2);
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      "UTC",
      "Europe/London",
    ]);
    expect(select.value).toBe("Europe/London");
  });
});
