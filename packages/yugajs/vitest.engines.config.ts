import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { resolve } from "./vitest.unit.ts";
import UniqueNames from "./tests/shared/unique-names.ts";

// NOTE: The engine comparison (`pnpm test:engines`, the nightly's jobs, `.circleci/nightly.yml`): every
// text-producing API in every locale, against the fixtures of `tests/browser/engine-text/fixtures`
// (CLDR's text, written by Node.js, whose ICU is CLDR). It is a config of its own, never part of a
// push's or a pull request's tests: it loads every locale's packs and runs for minutes.
//
//   pnpm vitest run --config vitest.engines.config.ts --project "engines (webkit)"
//
// `pnpm engine-text:update` writes the fixtures again (Node.js only).
const include = ["tests/browser/engine-text/engine-text.test.ts"];

export default defineConfig({
  test: {
    reporters: ["default", new UniqueNames()],
    projects: [
      {
        resolve,
        test: {
          name: "engines (node)",
          include: [
            ...include,
            "tests/browser/engine-text/update.test.ts",
            "tests/browser/engine-text/parent-locales.test.ts",
          ],
        },
      },
      {
        resolve,
        test: {
          name: "engines",
          include,
          setupFiles: ["tests/browser/setup.ts"],
          // NOTE: The slowest comparison is a few seconds in WebKit, the page loads every pack of a locale.
          testTimeout: 60_000,
          browser: {
            enabled: true,
            headless: true,
            // NOTE: The same context as the unit tests' browser project: a time zone and a locale
            // the browsers can't read from the environment.
            provider: playwright({ contextOptions: { timezoneId: "UTC", locale: "en-US" } }),
            instances: [{ browser: "chromium" }, { browser: "firefox" }, { browser: "webkit" }],
          },
        },
      },
    ],
  },
});
