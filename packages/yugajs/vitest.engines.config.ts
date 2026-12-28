import { execFileSync } from "node:child_process";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { resolve } from "./vitest.unit.ts";
import UniqueNames from "./tests/shared/unique-names.ts";

// NOTE: The engine comparison (`pnpm test:engines`, the nightly's jobs, `.circleci/nightly.yml`): every
// text-producing API in every locale, against the fixtures of `tests/browser/engine-text/fixtures`
// (CLDR's text, written by Node.js, whose ICU is CLDR). It is a config of its own: it loads every
// locale's packs and runs for minutes in a browser. A pull request runs the Node.js project only
// (the `nightly-preview` job), which finds fixtures that a change of the texts left behind.
//
//   pnpm vitest run --config vitest.engines.config.ts --project "engines (webkit)"
//
// `pnpm engine-text:update` writes the fixtures again (Node.js only).
const include = ["tests/browser/engine-text/engine-text.test.ts"];
// NOTE: WebKit on macOS writes the system's data, some known differences are of one version's
// (`known-differences.ts`). The browser can't tell it, its user agent's is frozen.
const macos =
  process.platform === "darwin"
    ? execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8" }).split(".")[0]
    : "";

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
          env: { MACOS_VERSION: macos },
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
