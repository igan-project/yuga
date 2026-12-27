import { benchmarkProfiler, vitestReport } from "@igan/vitest-report";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { globSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { fromRoot, resolve, timeZone, unit, unitTests } from "./vitest.unit.ts";
import UniqueNames from "./tests/shared/unique-names.ts";
import { failedJobs } from "./tests/report/jobs.ts";

// NOTE: An app's view of the built types (`pnpm build` first, see `tests/types/tsconfig.json`). One
// project per file, with a tsconfig of its own that lists only that file: an extension's types are
// global, so in a program of several files one would see the types another imports. (Vitest passes
// the tsconfig to `tsc` as is, it doesn't narrow its `include`.)
const typesDir = fromRoot("tests/types");
const typesConfigs = fromRoot("node_modules/.cache/types");
const typeProjects = globSync("**/*.test-d.ts", { cwd: typesDir })
  .toSorted()
  .map((file) => {
    const name = file.slice(0, -".test-d.ts".length);
    const tsconfig = `${typesConfigs}/${name.replaceAll("/", "-")}.json`;

    mkdirSync(typesConfigs, { recursive: true });
    writeFileSync(
      tsconfig,
      JSON.stringify({ extends: `${typesDir}/tsconfig.json`, files: [`${typesDir}/${file}`] })
    );

    return {
      test: {
        name: `types:${name}`,
        include: [],
        typecheck: { enabled: true, only: true, include: [`tests/types/${file}`], tsconfig },
      },
    };
  });

// NOTE: `REPORT=1` also writes the CI report page (tests, benchmarks, `meta.json`) to `site/`.
// Reporters passed on the command line would replace these, so CI's commands pass `unique-names.ts`
// again (the Flakiness.io reporter only uploads, it doesn't fail the job on a duplicate).
const reporters = [
  "default",
  new UniqueNames(),
  ...(process.env["REPORT"]
    ? [
        vitestReport({
          outDir: "site",
          floor: "baseline",
          subject: "yugajs",
          repository: "https://github.com/igan-project/yuga",
          footer: "yugajs is part of igan, a set of libraries for calendars and scheduling.",
          descriptions: {
            tests:
              "Most tests compare yugajs against Day.js and Moment directly; the rest check behavior neither library has. Open a folder, then a file, to see each test.",
          },
        }),
      ]
    : []),
];

// NOTE: Vite's ids of the bundle's files: their real path (a symlinked checkout resolves) with
// forward slashes (Windows too). From the root, which exists before `pnpm build` writes `dist`.
const dist = `${realpathSync(fromRoot(".")).replaceAll("\\", "/")}/dist/`;

export default defineConfig({
  test: {
    reporters,
    // NOTE: `pnpm test:coverage` (the unit project), the thresholds are per file so a new extension or
    // plugin without tests fails the run. `lcovonly` writes `coverage/lcov.info` (no HTML), which the
    // `test` job uploads to Codecov.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/declarations/**", "src/**/*.d.ts"],
      reporter: ["text", "text-summary", "lcovonly"],
      thresholds: { perFile: true, statements: 98, branches: 92, functions: 93, lines: 98 },
    },
    projects: [
      // NOTE: With the tests of the nightly run and of CircleCI's scripts (`tests/ci`), in Node.js
      // only. The nightly and mutation projects run the library's tests alone.
      {
        ...unit,
        test: {
          ...unit.test,
          include: [...unitTests, "tests/ci/**/*.test.ts"],
        },
      },
      ...typeProjects,
      // NOTE: CI's `reports` job only (`REPORT_JOBS`): a failed test for every test job that didn't
      // pass, none when all did (the project has no files then).
      {
        test: {
          name: "jobs",
          include:
            process.env["REPORT_JOBS"] && failedJobs(fromRoot(".job-passed")).length > 0
              ? ["tests/report/jobs.test.ts"]
              : [],
        },
      },
      {
        test: {
          name: "bundle",
          globalSetup: ["./tests/bundle/global-setup.ts"],
          include: ["tests/bundle/**/*.{test,spec}.?(c|m)[jt]s?(x)"],
          // NOTE: The same time zone on every machine (CI's is UTC), so the system time zone has DST
          // and "add a day across DST" crosses it.
          env: { TZ: timeZone },
          // NOTE: Exposes `gc` to the worker, which the benchmarks' `baseline` calls before its
          // samples (see `batch` in `benchmarks/libraries.ts`). Nothing else uses it.
          execArgv: ["--expose-gc"],
          // NOTE: Node.js loads the built bundle itself, as it does for consumers. Vitest's module
          // runner would turn every import between its files (an extension's `yuga`, the duration
          // plugin's `relativeWords`) into a getter, and charge every call to the benchmarks.
          server: { deps: { external: [new RegExp(`^${RegExp.escape(dist)}`)] } },
          // NOTE: Benchmarks run against the built bundle, the same code consumers import.
          benchmark: {
            include: ["benchmarks/**/*.bench.ts"],
            // NOTE: `VITEST_REPORT_PROFILE=1` profiles every benchmark (CPU and memory flame graphs in
            // `profiles.json`) instead of measuring it, otherwise Vitest measures as usual.
            provider: benchmarkProfiler(),
          },
        },
      },
      {
        // NOTE: Vite finds `temporal-polyfill/implementation` (the oracle of `diff-exact.test.ts`), its
        // `full` one (`chronology.test.ts`) and `rrule-temporal` (the oracle of
        // `recurrence-oracle.test.ts`, and of `humanize` in `recurrence.test.ts`) only when a test
        // imports them, then bundles them and reloads the page mid-run. Bundled up front instead.
        // cspell:ignore totext
        optimizeDeps: {
          include: [
            "temporal-polyfill/implementation",
            "temporal-polyfill/full/implementation",
            "rrule-temporal",
            "rrule-temporal/totext",
            // NOTE: One found during the run makes Vite reload, and its locale lands on another Day.js.
            "dayjs",
            "dayjs/locale/*.js",
          ],
        },
        resolve: {
          alias: [
            ...resolve.alias,
            // NOTE: Moment.js's locale files are UMD, in a browser they don't register on the Moment.js
            // Vite serves. Its ESM build's locale files import `../moment`, the same instance.
            { find: /^moment$/, replacement: fromRoot("node_modules/moment/dist/moment.js") },
            {
              find: /^moment\/locale\/(.+)$/,
              replacement: `${fromRoot("node_modules/moment/dist/locale")}/$1`,
            },
          ],
        },
        test: {
          name: "browser",
          include: unitTests,
          // NOTE: Node.js only: `inspect.test.ts` reads `util.inspect` (`process.getBuiltinModule`),
          // `system-zone.test.ts` and `dst-system.test.ts` change `TZ` at runtime, and the snapshot of
          // `locale-getters.test.ts` has the names of Node.js's ICU.
          exclude: [
            "tests/unit/locale-getters.test.ts",
            "tests/unit/inspect.test.ts",
            "tests/unit/system-zone.test.ts",
            "tests/unit/dst-system.test.ts",
          ],
          setupFiles: ["tests/browser/setup.ts", "tests/unit/setup.ts"],
          browser: {
            enabled: true,
            headless: true,
            // NOTE: Browsers can't read `TZ`, the context pins the same time zone (and locale) as the
            // unit project.
            provider: playwright({
              contextOptions: { timezoneId: timeZone, locale: "en-US" },
            }),
            instances: [
              { browser: "chromium" },
              { browser: "firefox" },
              { browser: "webkit" },
              // NOTE: CI's macOS job (`WEBKIT_MACOS`), and the report (`REPORT`), which merges its
              // results into a project of their own.
              ...(process.env["WEBKIT_MACOS"] || process.env["REPORT"]
                ? [{ browser: "webkit" as const, name: "browser (webkit, macOS)" }]
                : []),
            ],
          },
        },
      },
    ],
  },
});
