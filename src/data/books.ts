/**
 * Recommended resources shown on the /needhelp page.
 *
 * This is a data-driven list so it is trivial to extend later: the same
 * {@link BookRecommendation} shape is intended to be reused for future
 * iterations (e.g. curated YouTube talks and Spotify playlists), which will add
 * their own lists of the same shape rather than reinventing the structure.
 *
 * NOTE: the links are Amazon affiliate short links (link.amazon/...). Each
 * entry now includes a one-line blurb, rendered under the title/author. The
 * shape stays reusable for future YouTube/Spotify lists.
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
    blurb: "How 'do what you love' became a trap that quietly gets us to overwork for less.",
  },
  {
    title: "The Good Enough Job",
    author: "Simone Stolzoff",
    url: "https://link.amazon/B0hVRGxI0",
    blurb: "On untangling your identity from your job and reclaiming the rest of your life.",
  },
  {
    title: "The Refusal of Work",
    author: "David Frayne",
    url: "https://link.amazon/B00EZGgM1",
    blurb: "Questions why work sits at the centre of life, and what happens when people step back.",
  },
  {
    title: "Bullshit Jobs",
    author: "David Graeber",
    url: "https://link.amazon/B04PLNmJS",
    blurb: "The case that huge numbers of jobs are pointless, and what that does to the people in them.",
  },
  {
    title: "The Circle",
    author: "Dave Eggers",
    url: "https://link.amazon/B09kAcKmR",
    blurb: "A novel on always-on tech culture and the quiet creep of total work.",
  },
] as const;
