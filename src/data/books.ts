/**
 * Recommended resources shown on the /needhelp page.
 *
 * This is a data-driven list so it is trivial to extend later: the same
 * {@link BookRecommendation} shape is intended to be reused for future
 * iterations (e.g. curated YouTube talks and Spotify playlists), which will add
 * their own lists of the same shape rather than reinventing the structure.
 *
 * NOTE: the links are Amazon affiliate short links (link.amazon/...). Cards
 * render title + author only for now; the optional blurb field is left empty
 * until the user adds descriptions later.
 */

/** A recommended resource shown on the /needhelp page. */
export interface BookRecommendation {
  title: string;
  author: string;
  /** Outbound Amazon affiliate link (link.amazon short link). */
  url: string;
  /** Optional one-line reason/blurb. */
  blurb?: string;
}

export const BOOK_RECOMMENDATIONS: readonly BookRecommendation[] = [
  {
    title: "Work Won't Love You Back",
    author: "Sarah Jaffe",
    url: "https://link.amazon/B02uo9NVu",
  },
  {
    title: "The Good Enough Job",
    author: "Simone Stolzoff",
    url: "https://link.amazon/B0hVRGxI0",
  },
  {
    title: "The Refusal of Work",
    author: "David Frayne",
    url: "https://link.amazon/B00EZGgM1",
  },
  {
    title: "Bullshit Jobs",
    author: "David Graeber",
    url: "https://link.amazon/B04PLNmJS",
  },
  {
    title: "The Circle",
    author: "Dave Eggers",
    url: "https://link.amazon/B09kAcKmR",
  },
] as const;
