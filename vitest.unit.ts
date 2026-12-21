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
export const timeZone = process.env["YUGA_TZ"] || "America/New_York";
export const resolve = {
  alias: [
    // NOTE: Addons import `yugajs`, the source (not `dist`) and the same instance the
    // tests import through `@/`.
    { find: /^yugajs$/, replacement: fromRoot("src/index.ts") },
    // NOTE: Addons import the helpers they share (`yugajs/helpers`) and the ones they depend on
    // (`yugajs/addons/duration`).
    { find: /^yugajs\/helpers$/, replacement: fromRoot("src/helpers/index.ts") },
    { find: /^yugajs\/addons$/, replacement: fromRoot("src/addons/index.ts") },
    {
      find: /^yugajs\/addons\/(.+)$/,
      replacement: `${fromRoot("src")}/addons/$1/index.ts`,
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
