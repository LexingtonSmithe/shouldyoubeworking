/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Directory of this config file, derived in an ESM-safe way (no __dirname).
const root = fileURLToPath(new URL(".", import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    target: "es2020",
    rollupOptions: {
      // Multi-page: build both the main page and the /needhelp page.
      input: {
        main: resolve(root, "index.html"),
        needhelp: resolve(root, "needhelp.html"),
      },
    },
  },
  test: {
    globals: true,
    // Default to jsdom so UI/DOM tests work out of the box. Pure-core tests
    // run fine under jsdom too, but individual files may opt into the node
    // environment with a docblock, e.g.:
    //   // @vitest-environment node
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.ts"],
  },
});
