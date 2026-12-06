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

      // NOTE: The plugin returns `yuga.LocaleData`, which the extension declares. The import is only
      // for types, so the bundler drops it from the declaration.
      const plugin = "dist/plugin/locale-data/index.d.ts";

      await writeFile(
        plugin,
        `import "yugajs/extension/locale-data";\n${await readFile(plugin, "utf8")}`
      );
    },
  },
  copy: [{ from: "src/declarations/*.d.ts", to: "dist/declarations" }],
});
