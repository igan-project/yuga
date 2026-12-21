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
  "declarations/addons.d.ts",
]
  .map((path) => `/// <reference path="./${path}" />`)
  .join("\n");

export default defineConfig({
  entry: ["src/index.ts", "src/addons/index.ts", "src/addons/*/index.ts", "src/helpers/index.ts"],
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

      // NOTE: Some addons use types another entry declares (`duration-format` adds to `yuga.Duration`,
      // `interval` takes `yuga.DurationInput`, `precise-diff` returns `yuga.Duration`, `shift` and
      // `relative-time` call `diff`, `advanced-format` and `recurrence` read zone names, six addons
      // call `startOf` and the comparisons of `bounds`). `observable` declares
      // `yuga.Recurrence.observe` itself, which merges with the recurrence addon's interface when that
      // is imported too, and imports nothing of it, so `yuga.recurrence` isn't typed by importing it
      // alone. The import is only for types, so the bundler drops it from the declaration.
      await Promise.all(
        Object.entries({
          "business-days": ["bounds"],
          "duration-format": ["duration"],
          interval: ["duration", "diff", "bounds"],
          "is-between": ["bounds"],
          observable: ["bounds"],
          round: ["bounds"],
          "precise-diff": ["duration"],
          "custom-chronology": ["chronology", "diff"],
          shift: ["diff"],
          "relative-time": ["diff"],
          "advanced-format": ["zone-names"],
          recurrence: ["zone-names", "bounds"],
        }).map(async ([addon, dependencies]) => {
          const file = `dist/addons/${addon}/index.d.ts`;

          await writeFile(
            file,
            `${dependencies.map((dependency) => `import "yugajs/addons/${dependency}";\n`).join("")}${await readFile(file, "utf8")}`
          );
        })
      );
    },
  },
  copy: [{ from: "src/declarations/*.d.ts", to: "dist/declarations" }],
});
