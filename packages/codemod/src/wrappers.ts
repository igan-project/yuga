import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import type { Expression, JSCodeshift, Node, Program } from "jscodeshift";
import { hasDate, shapeReader, type Shape } from "./dates.ts";
import { header } from "./module.ts";
import { foldersUp, packageImport, resolveImport } from "./resolve.ts";

/**
 * What a local module passes on of Day.js, by export name. `default` is the default export, `=` is
 * CommonJS's `module.exports`.
 */
export interface Exports {
  /**
   * The exports that are the factory itself.
   */
  factory: string[];
  /**
   * The exports that hold the factory in a way that can't be followed (an object, a function).
   */
  opaque: string[];
  /**
   * The exports that are Day.js's `Dayjs` type, under whatever name.
   */
  types?: string[];
  /**
   * The exported types that hold dates (`interface Row { at: Dayjs }`), by export name.
   */
  shapes?: Record<string, Shape>;
  /**
   * The factory comes from the configured module: an earlier run converted the module.
   */
  converted?: boolean;
}

/**
 * The modules of a run, by file.
 */
export type Wrappers = Record<string, Exports>;

const dayjsSource = /^dayjs(\/esm)?$/;

type Statement = Program["body"][number];

// NOTE: A structural view of the nodes, enough to walk any of them.
type Value = Loose | readonly Value[] | string | number | boolean | null | undefined;
interface Loose {
  type: string;
  [field: string]: Value;
}

const loose = (node: object): Loose => node as Loose;
const isList = (value: Value): value is readonly Value[] => Array.isArray(value);
const isNode = (value: Value): value is Loose =>
  typeof value === "object" && value !== null && !isList(value) && typeof value.type === "string";

const nameOf = (node: Value): string | undefined => {
  if (!isNode(node)) {
    return undefined;
  }
  const text = node.type === "Identifier" ? node["name"] : node["value"];
  return typeof text === "string" ? text : undefined;
};

/**
 * The expression under casts, parentheses and `!`.
 */
export const unwrap = (node: Expression | Node): Node => {
  let current = loose(node);
  while (
    /^(TSAsExpression|TSSatisfiesExpression|TSNonNullExpression|TSTypeAssertion|ParenthesizedExpression)$/.test(
      current.type
    )
  ) {
    current = current["expression"] as Loose;
  }
  return current as object as Node;
};

/**
 * The module name of `require("x")`.
 */
const required = (node: Loose): string | undefined =>
  node.type === "CallExpression" && nameOf(node["callee"]) === "require"
    ? nameOf((node["arguments"] as Value[])[0])
    : undefined;

/**
 * Whether `file` is the configured module: the one the run names, or one the codemod wrote.
 */
export const isModule = (file: string, module?: string): boolean => {
  if (file === module) {
    return true;
  }
  try {
    return readFileSync(file, "utf8").startsWith(header);
  } catch {
    return false;
  }
};

/**
 * What `file` passes on of Day.js, following its own local imports. `cache` holds the answers, a
 * cycle of modules answers with nothing. `yuga` counts yugajs's factory as Day.js's too: a
 * jscodeshift run converts the wrapper itself at any point.
 */
export const exportsOf = (
  j: JSCodeshift,
  file: string,
  cache: Wrappers,
  yuga = false,
  module?: string
): Exports => {
  const known = cache[file];
  if (known) {
    return known;
  }
  const result: Exports = { factory: [], opaque: [] };
  cache[file] = result;
  let body: Statement[];
  try {
    const source = readFileSync(file, "utf8");
    if (!/\b(import|require|export)\b/.test(source)) {
      return result;
    }
    const parser = j.withParser(/\.[cm]?ts$/.test(file) ? "ts" : "tsx");
    body = parser(source).find(parser.Program).paths()[0]!.node.body;
  } catch {
    return result;
  }
  const statements = body.map(loose);

  const factories = new Set<string>();
  const opaque = new Set<string>();
  const namespaces = new Map<string, Exports>();
  const factory = new Set<string>();
  const hidden = new Set<string>();

  /**
   * The exports of the module `specifier` names: Day.js's (and yugajs's) own, or a local one's.
   */
  const from = (specifier: string): Exports | undefined => {
    if (dayjsSource.test(specifier)) {
      return { factory: ["default", "="], opaque: [], types: ["Dayjs"] };
    }
    if (yuga && specifier === "yugajs") {
      return { factory: ["yuga"], opaque: [] };
    }
    const target = resolveImport(file, specifier);
    if (target === undefined) {
      return undefined;
    }
    const converted = isModule(target, module);
    const exports = converted
      ? { factory: ["yuga"], opaque: [] }
      : exportsOf(j, target, cache, yuga, module);
    if (converted || exports.converted) {
      result.converted = true;
    }
    return exports;
  };

  const bind = (local: string, imported: string, exports: Exports): void => {
    if (exports.factory.includes(imported)) {
      factories.add(local);
    } else if (exports.opaque.includes(imported)) {
      opaque.add(local);
    }
  };

  /**
   * What an expression is: the factory, something that holds it, or neither.
   */
  const kind = (value: Value): "factory" | "opaque" | undefined => {
    if (!isNode(value)) {
      return undefined;
    }
    const node = loose(unwrap(value as object as Node));
    if (node.type === "Identifier") {
      const name = nameOf(node)!;
      return factories.has(name) ? "factory" : opaque.has(name) ? "opaque" : undefined;
    }
    const imported = required(node);
    if (imported !== undefined) {
      const exports = from(imported);
      return exports?.factory.includes("=")
        ? "factory"
        : exports && exports.factory.length + exports.opaque.length > 0
          ? "opaque"
          : undefined;
    }
    if (node.type === "MemberExpression" && isNode(node["object"])) {
      const inline = required(node["object"]);
      const exports =
        inline === undefined ? namespaces.get(nameOf(node["object"]) ?? "") : from(inline);
      return exports?.factory.includes(nameOf(node["property"]) ?? "") ? "factory" : undefined;
    }
    // `dayjs.extend(plugin)` returns `dayjs`.
    if (node.type === "CallExpression") {
      const callee = node["callee"] as Loose;
      if (callee.type === "MemberExpression" && nameOf(callee["property"]) === "extend") {
        return kind(callee["object"]);
      }
    }
    return holds(node) ? "opaque" : undefined;
  };

  /**
   * Whether the factory is kept in `node`: any use of it that isn't a call of it or of its methods.
   */
  const holds = (value: Value): boolean => {
    if (isList(value)) {
      return value.some(holds);
    }
    if (!isNode(value)) {
      return false;
    }
    if (value.type === "Identifier") {
      return factories.has(nameOf(value)!) || opaque.has(nameOf(value)!);
    }
    if (value.type.startsWith("TS") && !("expression" in value)) {
      return false;
    }
    if (value.type === "CallExpression" || value.type === "NewExpression") {
      return holds(value["arguments"]);
    }
    // NOTE: A member of it, and a comparison with it (`x instanceof dayjs`), keep nothing.
    if (value.type === "MemberExpression" || value.type === "BinaryExpression") {
      return false;
    }
    if (value.type === "ObjectProperty" || value.type === "Property") {
      return holds(value["value"]);
    }
    return Object.entries(value).some(
      ([field, child]) =>
        !["comments", "loc", "params", "id", "key", "typeAnnotation", "returnType"].includes(
          field
        ) && holds(child)
    );
  };

  // NOTE: The names of `Dayjs` here, and those the module exports.
  const typeNames = new Set<string>();
  const types = new Set<string>();
  const alias = (statement: Loose, exported: boolean): void => {
    const type = statement["typeAnnotation"] as Loose;
    if (type.type !== "TSTypeReference") {
      return;
    }
    const reference = type["typeName"] as Loose;
    const qualified =
      reference.type === "TSQualifiedName" &&
      factories.has(nameOf(reference["left"]) ?? "") &&
      nameOf(reference["right"]) === "Dayjs";
    if (qualified || typeNames.has(nameOf(reference) ?? "")) {
      const name = nameOf(statement["id"])!;
      typeNames.add(name);
      if (exported) {
        types.add(name);
      }
    }
  };

  // NOTE: The types of the module, those it declares and those it imports, for what holds dates.
  const declared = new Map<string, object>();
  const taken = new Map<string, Shape>();
  const shapes = new Map<string, Shape>();
  const shapeOf = shapeReader(
    declared,
    (reference) => {
      const name = (reference as object as Loose)["typeName"] as Loose;
      return name.type === "TSQualifiedName"
        ? factories.has(nameOf(name["left"]) ?? "") && nameOf(name["right"]) === "Dayjs"
        : typeNames.has(nameOf(name) ?? "");
    },
    (name) => taken.get(name)
  );
  /**
   * The shape of the module's type `name`, when it holds a date.
   */
  const holding = (name: string): Shape | undefined => {
    const shape =
      taken.get(name) ??
      shapeOf({ type: "TSTypeReference", typeName: { type: "Identifier", name } });
    return hasDate(shape) && !typeNames.has(name) ? shape : undefined;
  };
  const share = (name: string, shape: Shape | undefined): void => {
    if (shape !== undefined) {
      shapes.set(name, shape);
    }
  };

  const pass = (name: string, what: "factory" | "opaque" | undefined): void => {
    if (what !== undefined) {
      (what === "factory" ? factory : hidden).add(name);
    }
  };

  const declare = (statement: Loose, exported: boolean): void => {
    if (statement.type === "TSTypeAliasDeclaration") {
      alias(statement, exported);
    } else if (statement.type === "VariableDeclaration") {
      for (const declarator of statement["declarations"] as Loose[]) {
        const id = declarator["id"] as Loose;
        const init = declarator["init"];
        if (!isNode(init)) {
          continue;
        }
        const moduleName = required(loose(unwrap(init as object as Node)));
        if (id.type === "ObjectPattern") {
          const exports = moduleName === undefined ? undefined : from(moduleName);
          for (const property of id["properties"] as Loose[]) {
            const local = nameOf(property["value"]);
            const key = nameOf(property["key"]);
            if (exports && local !== undefined && key !== undefined) {
              bind(local, key, exports);
              if (exported) {
                pass(local, kind(property["value"]));
              }
            }
          }
          continue;
        }
        const name = nameOf(id);
        if (name === undefined) {
          continue;
        }
        const exports = module === undefined ? undefined : from(module);
        if (exports) {
          namespaces.set(name, exports);
        }
        const what = kind(init) === "factory" && reassigned.has(name) ? "opaque" : kind(init);
        if (what !== undefined) {
          (what === "factory" ? factories : opaque).add(name);
          if (exported) {
            pass(name, what);
          }
        }
      }
    } else if (statement.type === "FunctionDeclaration" || statement.type === "ClassDeclaration") {
      const name = nameOf(statement["id"]);
      if (name !== undefined && holds(statement["body"])) {
        opaque.add(name);
        if (exported) {
          hidden.add(name);
        }
      }
    } else if (statement.type === "TSImportEqualsDeclaration") {
      const reference = statement["moduleReference"] as Loose;
      const moduleName = nameOf(reference["expression"]);
      const name = nameOf(statement["id"]);
      if (
        moduleName !== undefined &&
        name !== undefined &&
        from(moduleName)?.factory.includes("=")
      ) {
        factories.add(name);
      }
    }
  };

  /**
   * The names assigned again after they are declared.
   */
  const reassigned = new Set<string>();
  const assignments = (value: Value): void => {
    if (isList(value)) {
      value.forEach(assignments);
    } else if (isNode(value)) {
      if (value.type === "AssignmentExpression") {
        reassigned.add(nameOf(value["left"]) ?? "");
      }
      for (const [field, child] of Object.entries(value)) {
        if (field !== "comments" && field !== "loc") {
          assignments(child);
        }
      }
    }
  };
  assignments(statements);

  for (const statement of statements) {
    const node = statement.type === "ExportNamedDeclaration" ? statement["declaration"] : statement;
    if (isNode(node) && /^TS(Interface|TypeAlias)Declaration$/.test(node.type)) {
      declared.set(nameOf(node["id"])!, node);
    }
  }

  // The bindings first: imports are hoisted, and an export may name what is declared after it.
  for (const statement of statements) {
    if (statement.type === "ImportDeclaration") {
      const exports = from(nameOf(statement["source"])!);
      if (!exports) {
        continue;
      }
      for (const specifier of (statement["specifiers"] ?? []) as Loose[]) {
        const imported = nameOf(specifier["imported"]) ?? "";
        if (exports.types?.includes(imported)) {
          typeNames.add(nameOf(specifier["local"])!);
        }
        const shape = exports.shapes?.[imported];
        if (shape) {
          taken.set(nameOf(specifier["local"])!, shape);
        }
      }
      if (statement["importKind"] === "type") {
        continue;
      }
      for (const specifier of (statement["specifiers"] ?? []) as Loose[]) {
        const local = nameOf(specifier["local"])!;
        if (specifier.type === "ImportNamespaceSpecifier") {
          namespaces.set(local, exports);
          bind(local, "=", exports);
        } else if (specifier.type === "ImportDefaultSpecifier") {
          bind(local, "default", exports);
          bind(local, "=", exports);
        } else {
          bind(local, nameOf(specifier["imported"])!, exports);
        }
      }
    } else if (statement.type === "ExportNamedDeclaration") {
      if (isNode(statement["declaration"])) {
        declare(statement["declaration"], true);
      }
    } else {
      declare(statement, false);
    }
  }

  for (const statement of statements) {
    const node = statement.type === "ExportNamedDeclaration" ? statement["declaration"] : undefined;
    if (isNode(node) && /^TS(Interface|TypeAlias)Declaration$/.test(node.type)) {
      const name = nameOf(node["id"])!;
      share(name, holding(name));
    }
  }

  for (const statement of statements) {
    if (statement.type === "ExportNamedDeclaration") {
      const source = nameOf(statement["source"]);
      const exports = source === undefined ? undefined : from(source);
      for (const specifier of (statement["specifiers"] ?? []) as Loose[]) {
        const local = nameOf(specifier["local"]);
        const exported = nameOf(specifier["exported"])!;
        if (
          source === undefined ? typeNames.has(local ?? "") : exports?.types?.includes(local ?? "")
        ) {
          types.add(exported);
        }
        share(
          exported,
          source === undefined ? holding(local ?? "") : exports?.shapes?.[local ?? ""]
        );
        if (specifier.type === "ExportNamespaceSpecifier") {
          pass(exported, exports && exports.factory.length > 0 ? "opaque" : undefined);
        } else if (source === undefined) {
          pass(exported, kind(specifier["local"]));
        } else if (exports && local !== undefined) {
          pass(
            exported,
            exports.factory.includes(local)
              ? "factory"
              : exports.opaque.includes(local)
                ? "opaque"
                : undefined
          );
        }
      }
    } else if (statement.type === "ExportAllDeclaration") {
      const exports = from(nameOf(statement["source"])!);
      const exported = nameOf(statement["exported"]);
      if (exported === undefined && !dayjsSource.test(nameOf(statement["source"])!)) {
        exports?.types?.forEach((each) => types.add(each));
        Object.entries(exports?.shapes ?? {}).forEach(([name, shape]) => share(name, shape));
      }
      if (!exports || dayjsSource.test(nameOf(statement["source"])!)) {
        continue;
      }
      if (exported !== undefined) {
        pass(exported, exports.factory.length > 0 ? "opaque" : undefined);
        continue;
      }
      // NOTE: `export *` passes on everything but the default export.
      for (const name of exports.factory) {
        if (name !== "default" && name !== "=") {
          factory.add(name);
        }
      }
      for (const name of exports.opaque) {
        if (name !== "default" && name !== "=") {
          hidden.add(name);
        }
      }
    } else if (statement.type === "ExportDefaultDeclaration") {
      const declaration = statement["declaration"] as Loose;
      pass(
        "default",
        declaration.type.endsWith("Declaration")
          ? holds(declaration["body"])
            ? "opaque"
            : undefined
          : kind(declaration)
      );
    } else if (statement.type === "TSExportAssignment") {
      pass("=", kind(statement["expression"]));
    } else if (statement.type === "ExpressionStatement") {
      // `module.exports = x`, `module.exports.name = x` and `exports.name = x`.
      const expression = statement["expression"] as Loose;
      if (expression.type !== "AssignmentExpression") {
        continue;
      }
      const left = expression["left"] as Loose;
      const right = expression["right"] as Loose;
      if (left.type !== "MemberExpression") {
        continue;
      }
      const object = left["object"] as Loose;
      const name = nameOf(left["property"])!;
      const moduleExports =
        object.type === "MemberExpression" &&
        nameOf(object["object"]) === "module" &&
        nameOf(object["property"]) === "exports";
      if (nameOf(object) === "module" && name === "exports") {
        const value = loose(unwrap(right as object as Node));
        const moduleName = required(value);
        const exports = moduleName === undefined ? undefined : from(moduleName);
        if (exports) {
          exports.factory.forEach((each) => factory.add(each));
          exports.opaque.forEach((each) => hidden.add(each));
        } else if (value.type === "ObjectExpression") {
          for (const property of value["properties"] as Loose[]) {
            const key = nameOf(property["key"]);
            if (key !== undefined) {
              pass(key, kind(property["value"]));
            }
          }
          pass("=", holds(value) ? "opaque" : undefined);
        } else {
          pass("=", kind(value));
        }
      } else if (nameOf(object) === "exports" || moduleExports) {
        pass(name, kind(right));
      }
    }
  }
  result.factory.push(...factory);
  result.opaque.push(...hidden);
  if (types.size > 0) {
    result.types = [...types];
  }
  if (shapes.size > 0) {
    result.shapes = Object.fromEntries(shapes);
  }
  return result;
};

const nameless = /^index\./;

/**
 * The name an import of the module likely ends with: its file name, or its folder's for an index.
 */
const stem = (file: string): string =>
  nameless.test(basename(file))
    ? basename(dirname(file))
    : basename(file).replace(/(\.d)?\.[^.]+$/, "");

/**
 * The wrapper an import that couldn't be resolved may be of: a specifier that isn't an installed
 * package and ends with the wrapper's name, or a workspace package with a wrapper in it.
 */
export const suspectedWrapper = (
  from: string,
  specifier: string,
  wrappers: Wrappers
): string | undefined => {
  if (specifier.startsWith(".") || specifier.startsWith("node:")) {
    return undefined;
  }
  const passes = (file: string): boolean => wrappers[file]!.factory.length > 0;
  // NOTE: A workspace package whose entry has no source to read: any wrapper in it may be it.
  const inPackage = packageImport(from, specifier);
  if (inPackage) {
    return Object.keys(wrappers).find(
      (file) => file.startsWith(`${inPackage.folder}${sep}`) && passes(file)
    );
  }
  const parts = specifier.split("/");
  const name = parts.at(-1)!.replace(/\.[cm]?[jt]sx?$/, "");
  const found =
    parts.length > 1
      ? Object.keys(wrappers).find((file) => stem(file) === name && passes(file))
      : undefined;
  if (found === undefined) {
    return undefined;
  }
  const installed = parts.slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
  return foldersUp(dirname(from)).some((folder) =>
    existsSync(join(folder, "node_modules", installed, "package.json"))
  )
    ? undefined
    : found;
};
