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
      // `duration-format` adds to `yuga.Duration`, `interval` takes `yuga.DurationInput` and adds to `yuga.Recurrence`, `precise-diff` returns `yuga.Duration`). The import
      // is only for types, so the bundler drops it from the declaration.
      await Promise.all(
        [
          ["plugin/locale-data", "extension/locale-data"],
          ["plugin/duration-format", "plugin/duration"],
          ["plugin/interval", "plugin/duration", "plugin/recurrence"],
          ["extension/precise-diff", "plugin/duration"],
        ].map(async ([plugin, ...dependencies]) => {
          const file = `dist/${plugin}/index.d.ts`;
          const imports = dependencies.map((dependency) => `import "yugajs/${dependency}";\n`);

          await writeFile(file, `${imports.join("")}${await readFile(file, "utf8")}`);
        })
      );
    },
  },
  copy: [{ from: "src/declarations/*.d.ts", to: "dist/declarations" }],
});
