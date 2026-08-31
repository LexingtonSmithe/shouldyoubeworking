/**
 * Forced-answer parsing (pure core).
 *
 * Reads and serializes the `answer` query parameter used by the
 * "forced answer via shared link" feature. All helpers are total: they never
 * throw and depend on no DOM/window APIs.
 */

import type { ForcedAnswer } from "./types";

/**
 * Parse the `answer` query parameter from a URL query/search string into a
 * ForcedAnswer. Accepts an optional leading "?", is case-insensitive, and
 * trims whitespace. Returns "yes"/"no" for those values, otherwise null
 * (missing, empty, or any other value). Never throws.
 *
 * @param search The query/search string, e.g. "?answer=yes" or "answer=no".
 * @returns "yes" | "no" | null.
 */
export function parseAnswerParam(search: string): ForcedAnswer {
  const raw = readAnswerRaw(search);
  if (raw === null) {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "yes") {
    return "yes";
  }
  if (normalized === "no") {
    return "no";
  }
  return null;
}

/**
 * Serialize a ForcedAnswer to the query param value, or null when none.
 *
 * @param forced The forced answer.
 * @returns "yes" | "no" | null.
 */
export function answerParamValue(forced: ForcedAnswer): string | null {
  return forced;
}

/**
 * Read the raw value of the "answer" key from a search string. Prefers
 * URLSearchParams (which tolerates a leading "?"); falls back to a manual
 * regex parse in environments without URLSearchParams. Returns null when the
 * key is absent. Never throws.
 */
function readAnswerRaw(search: string): string | null {
  if (typeof URLSearchParams !== "undefined") {
    try {
      const params = new URLSearchParams(
        search.startsWith("?") ? search.slice(1) : search
      );
      return params.get("answer");
    } catch {
      // Fall through to the manual parse below.
    }
  }
  return manualReadAnswer(search);
}

/**
 * Manual fallback: extract the (decoded) value of the last `answer=` pair from
 * a raw query string. Returns null when the key is absent.
 */
function manualReadAnswer(search: string): string | null {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const match = query.match(/(?:^|&)answer=([^&]*)/i);
  if (match === null) {
    return null;
  }
  try {
    return decodeURIComponent(match[1].replace(/\+/g, " "));
  } catch {
    return match[1];
  }
}
