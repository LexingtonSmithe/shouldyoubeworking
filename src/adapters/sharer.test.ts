// @vitest-environment node
//
// Unit tests for the clipboard-only Sharer adapter. Runs in the node
// environment so we control the global `navigator` via vi.stubGlobal and are
// not affected by jsdom's own navigator/clipboard.
import { vi } from "vitest";

import { navigatorSharer } from "./sharer";

describe("navigatorSharer (clipboard-only)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns 'copied' and writes the URL when clipboard.writeText resolves", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    const result = await navigatorSharer.share("https://x/");

    expect(result).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://x/");
  });

  it("returns 'unavailable' (and does not throw) when writeText rejects", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await expect(navigatorSharer.share("https://x/")).resolves.toBe(
      "unavailable",
    );
  });

  it("returns 'unavailable' when the clipboard is absent", async () => {
    vi.stubGlobal("navigator", {});

    await expect(navigatorSharer.share("https://x/")).resolves.toBe(
      "unavailable",
    );
  });

  it("never calls navigator.share even when it is present", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share, clipboard: { writeText } });

    const result = await navigatorSharer.share("https://x/");

    expect(result).toBe("copied");
    expect(share).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith("https://x/");
  });
});
