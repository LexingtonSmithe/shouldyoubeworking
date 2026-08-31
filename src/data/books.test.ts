// @vitest-environment node
//
// Unit tests for the /needhelp book recommendation data.
// Pure-data tests, so they opt into the node environment.
import { BOOK_RECOMMENDATIONS } from "./books";

describe("BOOK_RECOMMENDATIONS", () => {
  it("has exactly 5 entries", () => {
    expect(BOOK_RECOMMENDATIONS).toHaveLength(5);
  });

  it("each entry has a non-empty title, author, and an https URL", () => {
    for (const book of BOOK_RECOMMENDATIONS) {
      expect(book.title.trim().length).toBeGreaterThan(0);
      expect(book.author.trim().length).toBeGreaterThan(0);
      expect(book.url.startsWith("https://")).toBe(true);
    }
  });

  it("has distinct titles", () => {
    const titles = BOOK_RECOMMENDATIONS.map((b) => b.title);
    expect(new Set(titles).size).toBe(titles.length);
  });
});
