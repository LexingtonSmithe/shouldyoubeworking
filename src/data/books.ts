/**
 * Recommended resources shown on the /needhelp page.
 *
 * This is a data-driven list so it is trivial to extend later: the same
 * {@link BookRecommendation} shape is intended to be reused for future
 * iterations (e.g. curated YouTube talks and Spotify playlists), which will add
 * their own lists of the same shape rather than reinventing the structure.
 *
 * NOTE: these are FIRST-ITERATION PLACEHOLDER entries. The titles/authors are
 * genuine work-life-balance / burnout books, but the links are Amazon UK
 * *search* URLs (not fixed product pages) so they are far less likely to go
 * dead. Future iterations may swap these for canonical product links and add
 * YouTube/Spotify recommendation lists alongside.
 */

/** A recommended resource shown on the /needhelp page. */
export interface BookRecommendation {
  title: string;
  author: string;
  /** Outbound link (placeholder Amazon UK search URLs for now). */
  url: string;
  /** Optional one-line reason/blurb. */
  blurb?: string;
}

export const BOOK_RECOMMENDATIONS: readonly BookRecommendation[] = [
  {
    title: "Rest: Why You Get More Done When You Work Less",
    author: "Alex Soojung-Kim Pang",
    url: "https://www.amazon.co.uk/s?k=Rest+Why+You+Get+More+Done+When+You+Work+Less+Alex+Soojung-Kim+Pang",
    blurb: "Makes the case that deliberate rest is a skill, and a driver of better work rather than a reward for it.",
  },
  {
    title: "Burnout: The Secret to Unlocking the Stress Cycle",
    author: "Emily Nagoski and Amelia Nagoski",
    url: "https://www.amazon.co.uk/s?k=Burnout+The+Secret+to+Unlocking+the+Stress+Cycle+Nagoski",
    blurb: "A practical look at how stress accumulates in the body and what actually helps you complete the stress cycle.",
  },
  {
    title: "Four Thousand Weeks: Time Management for Mortals",
    author: "Oliver Burkeman",
    url: "https://www.amazon.co.uk/s?k=Four+Thousand+Weeks+Time+Management+for+Mortals+Oliver+Burkeman",
    blurb: "Reframes productivity around the fact that time is finite, and that trying to do everything is the trap.",
  },
  {
    title: "Do Nothing: How to Break Away from Overworking",
    author: "Celeste Headlee",
    url: "https://www.amazon.co.uk/s?k=Do+Nothing+How+to+Break+Away+from+Overworking+Celeste+Headlee",
    blurb: "Traces how overwork became a habit and offers gentle ways to step off the always-on treadmill.",
  },
  {
    title: "Why We Sleep",
    author: "Matthew Walker",
    url: "https://www.amazon.co.uk/s?k=Why+We+Sleep+Matthew+Walker",
    blurb: "A readable tour of the science of sleep and why protecting it is one of the highest-leverage things you can do.",
  },
] as const;
