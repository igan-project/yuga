import { vitestReport } from "@igan/vitest-report";
import { defineConfig } from "vitest/config";

// NOTE: `REPORT=1` also writes the CI report page (the tests, `meta.json`, `banner.svg`) to `site/`.
// No bundle size: the codemod is a command-line tool, its own code says nothing about what running it
// downloads, which is mostly jscodeshift.
const reporters = [
  "default",
  ...(process.env["REPORT"]
    ? [
        vitestReport({
          outDir: "site",
          title: "@yugajs/codemod",
          subject: "@yugajs/codemod",
          repository: "https://github.com/igan-project/yuga",
          footer:
            "@yugajs/codemod is part of igan, a set of libraries for calendars and scheduling.",
          sizes: false,
          descriptions: {
            tests:
              "The codemod's rewrites of Day.js code, its command line, and its output run next to the original. Open a folder, then a file, to see each test.",
          },
        }),
      ]
    : []),
];

// NOTE: The end-to-end test runs the output against the library's built bundle (`packages/yugajs/dist`),
// so `pnpm build` comes first (see `turbo.json`). The same time zone as the library's tests.
export default defineConfig({
  test: {
    name: "codemod",
    reporters,
    include: ["test/**/*.test.ts"],
    env: { TZ: process.env["YUGA_TZ"] || "America/New_York" },
    // NOTE: The CLI tests run the codemod as a child process over a folder of files, which takes
    // over 5 s on a loaded CI machine.
    testTimeout: 20_000,
  },
});
