import { fileURLToPath } from "node:url";

// NOTE: The unit project and what the other projects share with it, apart from `vitest.config.ts`
// so that the mutation and nightly configs (`vitest.mutation.config.ts`, `vitest.nightly.config.ts`)
// import it without the type projects' setup (it writes their tsconfigs) or the browser and report
// plugins.
export const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const unitTests = ["tests/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)"];
// NOTE: A fixed time zone with DST keeps offset and DST transition tests deterministic. The nightly
// run (`vitest.nightly.config.ts`) sets each of its projects' own `TZ`, to find the tests that assume
// this one. `YUGA_TZ` runs the other projects in another.
// NOTE: What the coverage gate counts, shared by the config and `.circleci/coverage.ts`, which checks the
// same per-file thresholds after a Smarter Testing run (that run sets `COVERAGE_THRESHOLDS=0`, since
// Vitest would check them on whatever subset of files it was given).
export const coverageInclude = ["src/**/*.ts"];
export const coverageExclude = ["src/declarations/**", "src/**/*.d.ts"];
export const coverageThresholds = { statements: 98, branches: 92, functions: 93, lines: 98 };
export const timeZone = process.env["YUGA_TZ"] || "America/New_York";
export const resolve = {
  alias: [
    // NOTE: Extensions and plugins import `yugajs`, the source (not `dist`) and the same instance the
    // tests import through `@/`.
    { find: /^yugajs$/, replacement: fromRoot("src/index.ts") },
    // NOTE: Extensions and plugins can import each other (`yugajs/extension/localized-format`).
    {
      find: /^yugajs\/(extension|plugin)\/(.+)$/,
      replacement: `${fromRoot("src")}/$1/$2/index.ts`,
    },
    {
      find: /^@\/(.+)\.js$/,
      replacement: `${fromRoot("src")}/$1`,
    },
  ],
};

export const unit = {
  resolve,
  test: {
    name: "unit",
    include: unitTests,
    setupFiles: ["tests/unit/setup.ts"],
    env: { TZ: timeZone },
  },
};
