import { dirname, relative, resolve } from "node:path";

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
   * The name of the yugajs addon that replaces the plugin.
   */
  addon?: string;
  /**
   * The source of the config passed to `extend`.
   */
  config?: string;
  /**
   * A plugin with no addon: what it is, for a TODO in the module.
   */
  skipped?: string;
}

const tsFile = /\.[cm]?tsx?$/;

/**
 * Where the configured module goes by default: next to the first `extend` call, named `yuga.ts`
 * (`yuga.js` when that file is JavaScript).
 */
export const defaultModule = (file: string): string =>
  resolve(dirname(file), tsFile.test(file) ? "yuga.ts" : "yuga.js");

/**
 * The import path of `module` from `from`: relative, with no extension for TypeScript (a `.js`
 * module keeps its extension, Node.js ESM needs it).
 */
export const specifierOf = (from: string, module: string): string => {
  const path = relative(dirname(resolve(from)), resolve(module))
    .replaceAll("\\", "/")
    .replace(tsFile, "");
  return path.startsWith(".") ? path : `./${path}`;
};

/**
 * The source of the module: `export const yuga = base.with(a, b).with(c, config)`, the addons in
 * the order they were installed, each once, one `with` for a run of addons and one for each
 * config.
 */
export const buildModule = (installs: readonly Install[]): string => {
  const names = new Set<string>();
  const calls: string[][] = [];
  let run: string[] = [];
  const todos: string[] = [];
  for (const { addon, config, skipped, file, line } of installs) {
    if (addon === undefined) {
      todos.push(`// TODO(yuga): ${skipped!} (${file}:${line}) has no addon here, port it.`);
      continue;
    }
    if (names.has(addon)) {
      continue;
    }
    names.add(addon);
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
  if (names.size > 0) {
    imports.push(`import { ${[...names].toSorted().join(", ")} } from "yugajs/addons";`);
  }
  return `${imports.join("\n")}\n\n${todos.map((todo) => `${todo}\n`).join("")}export const yuga = base${chain};\n`;
};
