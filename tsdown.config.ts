import { readFile, writeFile } from "node:fs/promises";
import { defineConfig } from "tsdown";

// NOTE: These augment the `yuga` namespace that core's types use (`Locale`, `Fields`, `Utils`,
// `Extension`, `Plugin`…). Core doesn't import them, so `dist/index.d.ts` references them for apps to
// get them with `yugajs` (in this repository the tsconfig includes all of `src`).
const declarations = [
  "declarations/fields.d.ts",
  "declarations/locale.d.ts",
  "declarations/mutable.d.ts",
  "declarations/utils.d.ts",
  "extension/index.d.ts",
  "plugin/index.d.ts",
]
  .map((path) => `/// <reference path="./${path}" />`)
  .join("\n");

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/plugin/index.ts",
    "src/plugin/*/index.ts",
    "src/extension/index.ts",
    "src/extension/*/index.ts",
  ],
  // NOTE: Class names are kept (`constructor.name` is `"Yuga"` rather than a letter), the minifier
  // renames everything else.
  minify: {
    compress: { keepNames: { function: false, class: true } },
    mangle: { keepNames: { function: false, class: true } },
  },
  outputOptions: { comments: false },
  treeshake: {
    moduleSideEffects: false,
    propertyReadSideEffects: false,
  },
  deps: {
    neverBundle: true,
  },
  platform: "neutral",
  hooks: {
    // NOTE: A hook rather than `banner`, which adds an empty line to every other file.
    "build:done": async () => {
      const path = "dist/index.d.ts";

      await writeFile(path, `${declarations}\n${await readFile(path, "utf8")}`);

      // NOTE: The plugins use types another entry declares (`locale-data` returns `yuga.LocaleData`,
      // `duration-format` adds to `yuga.Duration`, `interval` takes `yuga.DurationInput`, `precise-diff` returns `yuga.Duration`). `observable` isn't one: it declares `yuga.Recurrence.observe` itself, which merges with the recurrence plugin's interface when that is imported too, and imports nothing, so `yuga.recurrence` isn't typed by importing it alone. The import
      // is only for types, so the bundler drops it from the declaration.
      await Promise.all(
        [
          ["plugin/locale-data", "extension/locale-data"],
          ["plugin/duration-format", "plugin/duration"],
          ["plugin/interval", "plugin/duration"],
          ["extension/precise-diff", "plugin/duration"],
        ].map(async ([plugin, dependency]) => {
          const file = `dist/${plugin}/index.d.ts`;

          await writeFile(file, `import "yugajs/${dependency}";\n${await readFile(file, "utf8")}`);
        })
      );
    },
  },
  copy: [{ from: "src/declarations/*.d.ts", to: "dist/declarations" }],
});
