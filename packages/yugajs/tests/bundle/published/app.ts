/**
 * An app with the packed package installed, and the compilers the checks in this folder run on it.
 * `YUGA_PACKAGE=<tarball>` checks a published version instead of this build, which is how each
 * check is seen to fail on a version that had its mistake.
 */
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import ts from "typescript-6.0";
import { fromRoot, root } from "../helpers.js";

export const installApp = () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "yuga-published-")));
  const modules = join(folder, "node_modules");
  const installed = join(modules, "yugajs");
  let tarball = process.env["YUGA_PACKAGE"] && resolve(process.env["YUGA_PACKAGE"]);

  if (!tarball) {
    const options = { cwd: root, encoding: <const>"utf8" };
    const name = execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--silent", "--pack-destination", folder],
      options
    );

    tarball = join(folder, name.trim().split("\n").at(-1)!);
  }

  mkdirSync(installed, { recursive: true });
  execFileSync("tar", ["xzf", tarball, "-C", installed, "--strip-components=1"]);
  // NOTE: What an app installs beside yugajs: the Temporal types of TypeScript 5, and Day.js for the
  // README's comparisons.
  for (const name of ["temporal-polyfill", "dayjs"])
    symlinkSync(realpathSync(fromRoot(`node_modules/${name}`)), join(modules, name));

  writeFileSync(join(folder, "package.json"), `{ "type": "module" }\n`);

  return {
    folder,
    /**
     * The installed package.
     */
    installed,
    write: (file: string, code: string) => {
      const path = join(folder, file);

      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, code);

      return path;
    },
    remove: () => rmSync(folder, { recursive: true, force: true }),
  };
};

export type App = ReturnType<typeof installApp>;

export const strict: ts.CompilerOptions = {
  lib: ["lib.es2022.d.ts"],
  types: [],
  module: ts.ModuleKind.NodeNext,
  target: ts.ScriptTarget.ES2022,
  strict: true,
  noEmit: true,
  // NOTE: TypeScript's own libraries aren't ours to check, and every program would check them.
  skipDefaultLibCheck: true,
};

const hosts = new Map<string, ts.CompilerHost>();

/**
 * A program of the oldest supported TypeScript. Programs of the same options share the files they
 * have read, so a hundred of them parse the libraries and the package once.
 */
export const program = (files: string[], options: ts.CompilerOptions = strict) => {
  const key = JSON.stringify(options);
  let host = hosts.get(key);

  if (!host) {
    const created = ts.createCompilerHost(options);
    const read = created.getSourceFile.bind(created);
    const cache = new Map<string, ts.SourceFile | undefined>();

    created.getSourceFile = (file, ...rest) => {
      if (!cache.has(file)) cache.set(file, read(file, ...rest));

      return cache.get(file);
    };
    hosts.set(key, (host = created));
  }

  return ts.createProgram(files, options, host);
};

/**
 * What a program's compiler says, one line each.
 */
export const errorsOf = (compiled: ts.Program, app: App) =>
  ts.getPreEmitDiagnostics(compiled).map((diagnostic) => {
    const file = diagnostic.file?.fileName.replace(`${app.folder}/`, "") ?? "";
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, " ");

    return `${file} TS${diagnostic.code}: ${message.replaceAll(app.folder, "").slice(0, 200)}`;
  });

export interface Addon {
  /**
   * The entry, `yugajs/addons/day-of-year`.
   */
  specifier: string;
  /**
   * The exported name, `dayOfYear`.
   */
  name: string;
}

/**
 * Every addon of the package, read from its declarations, so a new one is checked without anyone
 * listing it. An addon entry without one fails.
 */
export const addonsOf = (app: App): Addon[] => {
  const folders = readdirSync(join(app.installed, "dist/addons"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .toSorted();
  const probe = app.write(
    "addons-of.ts",
    folders.map((name, i) => `import * as m${i} from "yugajs/addons/${name}";\n`).join("")
  );
  const compiled = program([probe]);
  const checker = compiled.getTypeChecker();
  const source = compiled.getSourceFile(probe)!;

  return source.statements.flatMap((statement, i) => {
    const binding = (<ts.ImportDeclaration>statement).importClause!.namedBindings!;
    const module = checker.getAliasedSymbol(
      checker.getSymbolAtLocation((<ts.NamespaceImport>binding).name)!
    );
    const specifier = `yugajs/addons/${folders[i]!}`;
    const names = checker
      .getExportsOfModule(module)
      .filter((symbol) => {
        const type = checker.getTypeOfSymbolAtLocation(symbol, source);

        return type.aliasSymbol?.name === "Addon";
      })
      .map((symbol) => symbol.name);

    if (!names.length) throw new Error(`${specifier} exports no addon`);

    return names.map((name) => ({ specifier, name }));
  });
};

/**
 * A module that imports every addon and makes `yuga`, a factory with all of them.
 */
export const allAddons = (addons: Addon[]) =>
  [
    `import { yuga as core } from "yugajs";`,
    ...addons.map(({ specifier, name }) => `import { ${name} } from "${specifier}";`),
    `export const yuga = core.with(${addons.map(({ name }) => name).join(", ")});`,
  ].join("\n");
