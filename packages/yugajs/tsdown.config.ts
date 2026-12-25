import { readFile, writeFile } from "node:fs/promises";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type UserConfig } from "tsdown";

// NOTE: These augment the `yuga` namespace that core's types use (`Locale`, `Fields`, `Utils`,
// `Extension`, `Plugin`…). Core doesn't import them, so `dist/index.d.ts` references them for apps to
// get them with `yugajs` (in this repository the tsconfig includes all of `src`).
//
// NOTE: The types use the global `Temporal`, which only the `esnext.temporal` lib declares (TypeScript's
// own, or `temporal-polyfill`'s): without it an app on `lib: ["ES2022"]` gets "Cannot find namespace
// 'Temporal'" or, with `skipLibCheck`, `any`. A `/// <reference lib>` in `src/index.ts` isn't kept by
// the bundler, so it's added here. The same goes for `Symbol.dispose` (`observable`'s subscriptions) and
// the `esnext.disposable` lib.
//
// NOTE: It imports every addon's declarations too, for types only: a `.d.ts` that names a factory
// (`export declare const yuga: Factory<"format">`, from a package that shares one) imports only
// `yugajs`, so the app compiling against it would miss the addon's members. Factories show them by
// their ids, so a factory without the addon doesn't have them.
const declarations = [
  '/// <reference lib="esnext.temporal" />',
  '/// <reference lib="esnext.disposable" />',
  ...[
    "declarations/fields.d.ts",
    "declarations/locale.d.ts",
    "declarations/mutable.d.ts",
    "declarations/utils.d.ts",
    "declarations/addons.d.ts",
  ].map((path) => `/// <reference path="./${path}" />`),
  'import "./addons/index.js";',
].join("\n");

// NOTE: The modules core imports. Addons import them too, and a bundler puts what several entries
// share in chunks of their own, `index.js` would import five files (about 540 B of brotli more than
// one). This plugin makes everything that isn't core import them through `src/index.ts`, which
// re-exports them all (`export *`: with named re-exports the bundler makes a chunk of the entry again),
// so the chunk that holds core is `index.js` itself and the addons import what they need from it.
// A bundler keeps the names an entry exports, so `generateBundle` renames the ones the addons import
// (`fieldsAt` is `$ab`, a name that starts with `$` is not API) in `index.js` and in what imports them.
const coreModules = ["internal", "utils", "manipulate", "text", "date-text", "methods"];
const sourceDirectory = fileURLToPath(new URL("src/", import.meta.url));
const sourceIndex = `${sourceDirectory}index.ts`;
const coreFiles = new Set(coreModules.map((name) => `${sourceDirectory}${name}.ts`));
// NOTE: What `src/index.ts` exports itself (its runtime values), read from it before the `export *` lines are
// appended: the names that stay as they are, every other one `index.js` exports is renamed.
const publicNames = new Set<string>();
const namespaceImport = /import\s*\*\s*as\s+[\w$]+\s+from\s*["'](\.[^"']*)["']/g;
const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

// NOTE: The only form of an import of `index.js` the rename reads (what the minifier writes for named
// imports), anything else of it fails the build.
const importOfIndex = /(^|[;}\n])import\{([^}]*)\}from"((?:\.\.?\/)+index\.js)"/g;
const specifier = /(["'`])(\.\.?\/[^"'`]*)\1/g;

const coreInIndex: Extract<NonNullable<UserConfig["plugins"]>, unknown[]>[number] = {
  name: "core-in-index",
  async resolveId(source, importer, options) {
    if (!importer || !source.startsWith(".") || coreFiles.has(importer) || importer === sourceIndex)
      return null;

    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });

    return resolved && coreFiles.has(resolved.id) ? sourceIndex : null;
  },
  transform: {
    filter: { id: { include: [/\/src\/.*\.ts$/], exclude: [/\.d\.ts$/] } },
    handler(code, id) {
      if (id !== sourceIndex) {
        // NOTE: A namespace of a core module has no names to rename, `index.js` can't export it.
        for (const match of coreFiles.has(id) ? [] : code.matchAll(namespaceImport))
          if (coreFiles.has(posix.resolve(posix.dirname(id), match[1]!.replace(/\.js$/, ".ts"))))
            throw new Error(`${id} imports a namespace of ${match[1]}, import its names`);

        return null;
      }

      const source = code.replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      const names = new Set<string>();

      for (const [statement] of source.matchAll(/^export\b[^\n]*/gm)) {
        const declared =
          /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:class|const|let|var|function)\s+([\w$]+)/.exec(
            statement
          );

        // NOTE: Types aren't in `index.js`, and an `export {` is read below.
        if (declared) names.add(declared[1]!);
        else if (
          !/^export\s+(?:declare\s+)?(?:type|interface)\s|^export\s*(?:type\s*)?\{/.test(statement)
        )
          throw new Error(`src/index.ts has an export the build can't read: ${statement}`);
      }

      for (const [, list] of source.matchAll(/^export\s*\{([^}]*)\}/gm))
        for (const part of list!.split(",").map((item) => item.trim()))
          if (part && !/^type\s/.test(part)) names.add(part.split(/\s+as\s+/).at(-1)!);

      publicNames.clear();

      for (const name of names) publicNames.add(name);

      return {
        code: `${code}\n${coreModules.map((name) => `export * from "./${name}.js";`).join("\n")}`,
        map: null,
      };
    },
  },
  generateBundle(_, bundle) {
    const entry = bundle["index.js"];

    if (entry?.type !== "chunk") throw new Error("The build has no index.js chunk");

    // NOTE: A source map adds a `//# sourceMappingURL` comment after the list, kept as it is.
    const exported = /export\s*\{([^}]*)\}\s*;?(\s*\/\/# sourceMappingURL=[^\n]*)?\s*$/.exec(
      entry.code
    );

    if (publicNames.size === 0) throw new Error("The public names of src/index.ts weren't read");

    if (!exported)
      throw new Error(
        "index.js has no export list to rename (a namespace import of a core module, or a bundler that writes it another way)"
      );

    const names = new Map<string, string>();
    const rename = (name: string) => {
      if (publicNames.has(name)) return name;

      if (!names.has(name)) {
        if (names.size >= 52 * 52)
          throw new Error("index.js exports more names than can be renamed");

        names.set(name, `$${letters[names.size % 52]}${letters[Math.floor(names.size / 52)]}`);
      }

      return names.get(name)!;
    };
    const available = new Set<string>();

    entry.code = `${entry.code.slice(0, exported.index)}export{${exported[1]!
      .split(",")
      .map((part) => {
        const [local, name = local] = part.trim().split(/\s+as\s+/);
        const renamed = rename(name!);

        available.add(renamed);

        return renamed === local ? local : `${local} as ${renamed}`;
      })
      .join(",")}}${exported[2] ? `\n${exported[2].trim()}\n` : ""}`;

    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk" || chunk === entry) continue;

      // NOTE: Every path in the chunk that is `index.js` has to be in an import the rename reads.
      const directory = posix.dirname(chunk.fileName);
      const mentions = [...chunk.code.matchAll(specifier)].filter(
        (match) => posix.join(directory, match[2]!) === "index.js"
      ).length;
      let rewritten = 0;

      chunk.code = chunk.code.replaceAll(
        importOfIndex,
        (match, before: string, list: string, from: string) => {
          if (posix.join(directory, from) !== "index.js") return match;

          rewritten++;

          return `${before}import{${list
            .split(",")
            .map((part) => {
              const [name, local = name] = part.trim().split(/\s+as\s+/);

              if (!/^[\w$]+$/.test(name!) || !/^[\w$]+$/.test(local!))
                throw new Error(`${chunk.fileName}: can't read the import "${part}" of index.js`);

              if (!publicNames.has(name!) && !available.has(rename(name!)))
                throw new Error(`${chunk.fileName} imports ${name} that index.js doesn't export`);

              return `${rename(name!)} as ${local}`;
            })
            .join(",")}}from"${from}"`;
        }
      );

      if (rewritten !== mentions)
        throw new Error(
          `${chunk.fileName} refers to index.js ${mentions} times, ${rewritten} in an import of names: the rename can't read the rest`
        );
    }
  },
};

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/addons/index.ts",
    "src/addons/*/index.ts",
    "src/locale/*.ts",
    "src/locale/range/*.ts",
    "src/locale/words/*.ts",
    "src/locale/recurrence/*.ts",
    "src/locale/duration/*.ts",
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
  plugins: [coreInIndex],
  hooks: {
    // NOTE: A hook rather than `banner`, which adds an empty line to every other file.
    "build:done": async () => {
      const path = "dist/index.d.ts";

      await writeFile(path, `${declarations}\n${await readFile(path, "utf8")}`);

      // NOTE: Some addons use types another entry declares (`duration-format` adds to `yuga.Duration`,
      // `interval` takes `yuga.DurationInput`, `precise-diff` returns `yuga.Duration`, `periods` and
      // `relative-time` call `diff`, `advanced-format` and `recurrence` read zone names, six addons
      // call `startOf` and the comparisons of `bounds`, `format` and `locales` are what the addons that format or read
      // locales declare). `observable` declares
      // `yuga.Recurrence.observe` itself, which merges with the recurrence addon's interface when that
      // is imported too, and imports nothing of it, so `yuga.recurrence` isn't typed by importing it
      // alone. The import is only for types, so the bundler drops it from the declaration.
      await Promise.all(
        Object.entries({
          "advanced-format": ["zone-names", "format"],
          "buddhist-era": ["format"],
          "business-days": ["bounds", "locales"],
          calendar: ["format"],
          chronology: ["locales", "format"],
          "custom-chronology": ["chronology", "diff", "format"],
          "custom-parse-format": ["format"],
          duration: ["locales", "setters"],
          "duration-format": ["duration", "locales", "setters"],
          format: ["locales"],
          interval: ["duration", "diff", "bounds", "format", "setters"],
          "is-between": ["bounds"],
          "locale-data": ["format"],
          "localized-format": ["format"],
          observable: ["bounds"],
          "parse-format": ["locales"],
          "parse-zone": ["locales"],
          "pre-parse-post-format": ["locales"],
          "precise-diff": ["diff", "duration", "locales", "setters"],
          recurrence: ["zone-names", "bounds", "format", "setters"],
          "recurrence-conflicts": ["recurrence"],
          round: ["bounds", "setters"],
          periods: ["diff", "format", "setters"],
          "relative-time": ["diff"],
          inputs: ["setters"],
          weeks: ["format", "setters"],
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
