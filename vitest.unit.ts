import { fileURLToPath } from "node:url";

// NOTE: The unit project and what the other projects share with it, apart from `vitest.config.ts`
// so that the mutation config (`vitest.mutation.config.ts`) imports it without the type projects'
// setup (it writes their tsconfigs) or the browser and report plugins.
export const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export const unitTests = ["tests/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)"];
// NOTE: A fixed time zone with DST keeps offset and DST transition tests deterministic. The nightly
// run (`.circleci/nightly.sh`) sets `YUGA_TZ` to others, to find the tests that assume this one.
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
