import nodePath, { dirname, relative, resolve, win32 } from "node:path";

/**
 * One plugin that a `dayjs.extend(...)` call installs, found by the transform.
 */
export interface Install {
  /**
   * The file with the `extend` call.
   */
  file: string;
  line: number;
  /**
   * The call is in a block (a condition, a function): it runs unconditionally in the module.
   */
  conditional: boolean;
  /**
   * The name of the yugajs addon that replaces the plugin, or that the code needs (`locales` for a
   * locale switched by tag, `zoneNames` for `offsetName` and the `timezone` plugin).
   */
  addon?: string;
  /**
   * Not an `extend` call: an addon the code needs (a locale import, `.diff`, `offsetName`). It
   * doesn't decide where the module goes.
   */
  needed?: boolean;
  /**
   * The source of the config passed to `extend`.
   */
  config?: string;
  /**
   * A plugin with no addon: what it is, for a TODO in the module.
   */
  skipped?: string;
}

const driveOf = /^[A-Za-z]:[\\/]/;
const tsFile = /\.[cm]?tsx?$/;

/**
 * Where the configured module goes by default: next to the first `extend` call (else the shallowest
 * file that uses Day.js), named `yuga.ts`
 * (`yuga.js` when that file is JavaScript).
 */
export const defaultModule = (file: string): string =>
  resolve(dirname(file), tsFile.test(file) ? "yuga.ts" : "yuga.js");

/**
 * The import path of `module` from `from`: relative, with no extension for TypeScript (a `.js`
 * module keeps its extension, Node.js ESM needs it). A `.mts` module is `.mjs` and a `.cts` one
 * `.cjs`, and a JavaScript importer of a `.ts` module uses `.js` (TypeScript's `node16` style).
 * Across Windows drives there is no relative path: the result is the absolute path, which
 * `isAbsoluteSpecifier` tells. Windows paths (`C:\p\a.ts`) are read as such on any platform.
 */
export const specifierOf = (from: string, module: string): string => {
  const path = driveOf.test(from) || driveOf.test(module) ? win32 : nodePath;
  const relation = path.relative(path.dirname(path.resolve(from)), path.resolve(module));
  const slashed = relation.replaceAll("\\", "/");
  const extension = /\.(?<kind>[cm]?)tsx?$/.exec(slashed)?.groups?.["kind"];
  const javascript = /\.[cm]?jsx?$/.test(from);
  const specifier =
    extension === undefined
      ? slashed
      : slashed.replace(tsFile, extension === "" && !javascript ? "" : `.${extension}js`);
  return isAbsoluteSpecifier(specifier) || specifier.startsWith(".") ? specifier : `./${specifier}`;
};

/**
 * Whether a specifier of `specifierOf` is an absolute path (`/p/yuga`, `D:/p/yuga`), not relative.
 */
export const isAbsoluteSpecifier = (specifier: string): boolean =>
  /^(?:[A-Za-z]:|\/)/.test(specifier);

/**
 * The type of the module's factory, what files that had the `Dayjs` type import: TypeScript's own
 * `export type`, a JSDoc `@typedef` in a JavaScript module.
 */
const typeOf = (module: string): string =>
  tsFile.test(module)
    ? "export type Yuga = ReturnType<typeof yuga>;"
    : "/** @typedef {ReturnType<typeof yuga>} Yuga */";

const oneLine = (text: string): string => text.replaceAll(/\s+/g, " ");

/**
 * What Day.js has in core and yugajs has as addons, always installed first (`format` installs
 * `locales`).
 */
const dayjsCore = [
  "diff",
  "bounds",
  "format",
  "get",
  "isoString",
  "lenientParse",
  "rfc2822",
  "setters",
  "zoneNames",
] as const;

/**
 * The source of the module and what it couldn't carry over: `export const yuga = base.with(diff, a,
 * b).with(c, config)`, the addons in the order they were installed, each once, one `with` for a run
 * of addons and one for each config.
 *
 * `diff` and the rest of Day.js's core (`dayjsCore`) are always installed, first: they are Day.js
 * core methods that are addons in yugajs.
 *
 * An addon installed twice keeps its first config. A later one with another config is dropped with
 * a `// TODO(yuga):` line in the module and a finding (the same source text is no conflict).
 *
 * @param module - The module file, the paths in the TODOs are relative to it.
 */
export const buildModule = (
  installs: readonly Install[],
  module: string
): { source: string; findings: string[] } => {
  const kept = new Map<string, string | undefined>(dayjsCore.map((name) => [name, undefined]));
  const calls: string[][] = [];
  let run: string[] = [...dayjsCore];
  const todos: string[] = [];
  const findings: string[] = [];
  const todo = (text: string): void => {
    todos.push(`// TODO(yuga): ${text}`);
    findings.push(text);
  };
  for (const { addon, config, skipped, file, line } of installs) {
    const place = `${relative(dirname(resolve(module)), resolve(file)).replaceAll("\\", "/")}:${line}`;
    if (addon === undefined) {
      todos.push(`// TODO(yuga): ${skipped!} (${place}) has no addon here, port it.`);
      continue;
    }
    if (kept.has(addon)) {
      if (config !== undefined && oneLine(config) !== oneLine(kept.get(addon) ?? "")) {
        todo(
          `the config of ${addon} at ${place} was dropped, the module keeps the first one: \`${oneLine(config)}\``
        );
      }
      continue;
    }
    if (addon === "locales" && config === undefined) {
      // `format` installs it.
      continue;
    }
    kept.set(addon, config);
    if (config === undefined) {
      run.push(addon);
    } else {
      calls.push(run, [addon, config]);
      run = [];
    }
  }
  calls.push(run);
  const chain = calls
    .filter((args) => args.length > 0)
    .map((args) => `.with(${args.join(", ")})`)
    .join("");
  const imports = [`import { yuga as base } from "yugajs";`];
  if (kept.size > 0) {
    imports.push(`import { ${[...kept.keys()].toSorted().join(", ")} } from "yugajs/addons";`);
  }
  return {
    source: `${imports.join("\n")}\n\n${todos.map((line) => `${line}\n`).join("")}export const yuga = base${chain};\n${typeOf(module)}\n`,
    findings,
  };
};
