import { defineConfig } from "vitest/config";

/*
 * The unit tests, or with HORIZONS_LIVE set the live comparison with NASA. The browser harnesses are
 * Playwright specs — they share the tests/ directory but not the runner, and vitest tries to execute
 * them unless told otherwise.
 */
export default defineConfig({
  test: { include: [process.env.HORIZONS_LIVE ? "tests/nasa.live.test.ts" : "tests/**/!(*.live).test.ts"] },
});
