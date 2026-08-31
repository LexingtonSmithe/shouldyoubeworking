// Unit tests for the localStorage-backed PreferenceStore adapter.
//
// These run under the default jsdom environment, which provides a working
// `localStorage`. They verify the adapter's contract at the impure boundary:
//  - load() returns null on malformed JSON and when access throws (Requirement 7.6, 7.7)
//  - save() returns false when a write throws and true on success (Requirement 7.3)
//  - a valid Preferences object round-trips through save() -> load()
import { vi } from "vitest";
import {
  localStoragePreferenceStore,
  PREFERENCES_KEY,
} from "./preferenceStore";
import type { Preferences } from "../core/types";

const validPrefs: Preferences = { timezone: "Europe/London", theme: "dark" };

describe("localStoragePreferenceStore", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("round-trips a valid Preferences object through save() and load()", () => {
    expect(localStoragePreferenceStore.save(validPrefs)).toBe(true);
    expect(localStoragePreferenceStore.load()).toEqual(validPrefs);
  });

  it("load() returns null when no value is stored", () => {
    expect(localStoragePreferenceStore.load()).toBeNull();
  });

  it("load() returns null when the stored value is malformed JSON", () => {
    localStorage.setItem(PREFERENCES_KEY, "{ not json");
    expect(localStoragePreferenceStore.load()).toBeNull();
  });

  it("load() returns null when getItem throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(localStoragePreferenceStore.load()).toBeNull();
  });

  it("save() returns false when setItem throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(localStoragePreferenceStore.save(validPrefs)).toBe(false);
  });

  it("save() returns true on a successful write", () => {
    expect(localStoragePreferenceStore.save(validPrefs)).toBe(true);
  });
});
