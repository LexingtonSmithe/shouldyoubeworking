// Global test setup shared by both node and jsdom test environments.
//
// This file is intentionally environment-agnostic: it must not assume the
// presence of DOM globals so that files opting into the `node` environment
// (via `// @vitest-environment node`) can still use it. DOM-specific helpers
// should be guarded with a `typeof document !== "undefined"` check.

// Ensure each test starts from a clean DOM when running under jsdom.
import { afterEach } from "vitest";

afterEach(() => {
  if (typeof document !== "undefined") {
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("data-theme");
  }
});
