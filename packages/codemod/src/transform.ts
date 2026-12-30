import { appendFileSync, readFileSync } from "node:fs";
import type {
  API,
  AssignmentExpression,
  ASTPath,
  BlockStatement,
  CallExpression,
  ExportAllDeclaration,
  ExportNamedDeclaration,
  FunctionDeclaration,
  ExportSpecifier,
  FileInfo,
  Identifier,
  ImportDeclaration,
  ImportExpression,
  ImportSpecifier,
  JSCodeshift,
  JSXAttribute,
  MemberExpression,
  Node,
  ObjectMethod,
  ObjectProperty,
  Program,
  Property,
  SpreadElement,
  StaticBlock,
  SwitchCase,
  TSExpressionWithTypeArguments,
  TSImportType,
  TSLiteralType,
  TSModuleBlock,
  TSModuleDeclaration,
  TSQualifiedName,
  TSTypeReference,
  VariableDeclaration,
  VariableDeclarator,
} from "jscodeshift";
import { links, plugins, types } from "./mapping.ts";
import { isAbsoluteSpecifier, specifierOf, type Install } from "./module.ts";
import { annotatedDates } from "./dates.ts";
import { rewriteFields } from "./fields.ts";
import { rewriteText } from "./text.ts";
import { importStyle, packageOf, resolveImport } from "./resolve.ts";
import { exportsOf, isModule, suspectedWrapper, unwrap, type Wrappers } from "./wrappers.ts";

/**
 * The jscodeshift transform: Day.js to yugajs.
 *
 * It rewrites the imports (ESM and `require`), the `extend` calls and the type names, drops the
 * locale files, and leaves `// TODO(yuga): …` where the behavior may differ. A local module that
 * passes Day.js on counts as Day.js where it is imported. A file that imports neither is returned
 * untouched (`undefined`).
 */
export const parser = "tsx";

// NOTE: The tree is Babel's, described by the types of `ast-types` (jscodeshift's builders): a node is
// told apart by its `type`.
type Expression = CallExpression["callee"];
type Statement = Program["body"][number];
type Argument = CallExpression["arguments"][number];
type Specifier = NonNullable<ImportDeclaration["specifiers"]>[number];
type Comments = NonNullable<Node["comments"]>;
type Container = Program | BlockStatement | StaticBlock | TSModuleBlock | SwitchCase;
// The nodes the file reads a field of.
type AstNode =
  | Container
  | Statement
  | Expression
  | Specifier
  | SpreadElement
  | VariableDeclarator
  | VariableDeclarator["id"]
  | ExportSpecifier
  | ObjectProperty
  | ObjectMethod
  | Property
  | JSXAttribute
  | TSQualifiedName
  | TSLiteralType
  | TSTypeReference
  | TSExpressionWithTypeArguments;

/**
 * The name of an identifier, `undefined` for any other node.
 */
const idName = (node: AstNode | null | undefined): string | undefined =>
  node?.type === "Identifier" ? node.name : undefined;
/**
 * The text of a string literal, `undefined` for any other node.
 */
const stringOf = (node: AstNode | undefined): string | undefined => {
  if (node?.type === "StringLiteral") {
    return node.value;
  }
  return node?.type === "Literal" && typeof node.value === "string" ? node.value : undefined;
};
const isImportExpression = (node: Node): node is ImportExpression =>
  node.type === "ImportExpression";
const isCall = (node: Node): node is CallExpression => node.type === "CallExpression";
const isVariableDeclaration = (node: Node): node is VariableDeclaration =>
  node.type === "VariableDeclaration";
/**
 * What `import("…")` types import: a string, in a literal type with some parsers.
 */
const importArgument = (node: TSImportType): TSImportType["argument"] | TSLiteralType =>
  node.argument;

const TODO = "TODO(yuga):";
/**
 * The code of a log line that is no TODO: a file with dates calls `JSON.stringify`.
 */
export const jsonStringify = "json-stringify";
const dayjsSource = /^dayjs(\/esm)?$/;
const pluginSource = /^dayjs\/(?:esm\/)?plugin\/([A-Za-z]+)(?:\.js)?$/;
const jsdocImport = /import\((['"])dayjs(?:\/esm)?\1\)\.\w+/;
const localeSource = /^dayjs\/(?:esm\/)?locale\/[\w-]+(?:\.js)?$/;

/**
 * What the sources of a run use of Day.js that changes how a format prints.
 */
export interface Usage {
  advancedFormat: boolean;
  otherLocales: boolean;
  /**
   * Day.js reads objects or arrays as dates.
   */
  objectInput: boolean;
}

export const usageOf = (sources: string[]): Usage => ({
  objectInput: sources.some((source) =>
    /plugin\/(?:objectSupport|arraySupport)\b|\{[^}]*\binputs\b[^}]*\} from ["']yugajs/.test(source)
  ),
  // NOTE: The plugin, or its addon in a module an earlier run wrote. A comment naming it isn't one.
  advancedFormat: sources.some((source) =>
    /plugin\/advancedFormat\b|\{[^}]*\badvancedFormat\b[^}]*\} from ["']yugajs/.test(source)
  ),
  // NOTE: A locale file of Day.js, or a locale switched to by name, other than English.
  otherLocales: sources.some((source) =>
    /dayjs\/(?:esm\/)?locale\/(?!en\b)[\w-]+|\.locale\(\s*["'`](?!en\b)[a-z]{2,3}\b/.test(source)
  ),
});

const replacedBy = (plugin: string): string => {
  const mapping = plugins[plugin];
  return mapping && mapping.kind === "addon"
    ? `import { ${mapping.name} } from "yugajs/addons" and install it in the configured module with base.with()`
    : "yuga has it in core";
};

/**
 * `Yuga` comes from the configured module (the type of its factory, with the methods of the addons
 * it installs), the other types from yugajs.
 */
const isModuleType = (entry: { name: string }): boolean => entry.name === "Yuga";

/**
 * The `import("…")` type of a Day.js type: `Yuga` from the configured module (`source`, it has the
 * addons' methods), the others from yugajs.
 */
const importType = (name: string, source: string): string | undefined => {
  const type = types[name];
  return (
    type && (type.top ? `import("${source}").${type.name}` : `import("yugajs").yuga.${type.name}`)
  );
};

const diffs = links.differences;

const isDayjsSource = (value: string): boolean =>
  dayjsSource.test(value) || pluginSource.test(value) || localeSource.test(value);

const replaceWith = (source: string): string => {
  const plugin = pluginSource.exec(source)?.[1];
  return plugin ? replacedBy(plugin) : 'use `import { yuga } from "yugajs"`, the API is the same';
};

const requireCall = (node: AstNode | null | undefined): string | undefined => {
  if (
    node?.type !== "CallExpression" ||
    idName(node.callee) !== "require" ||
    node.arguments.length !== 1
  ) {
    return undefined;
  }
  return stringOf(node.arguments[0]);
};
/**
 * `require("x")`, or `require("x").default`: the module's name.
 */
const isRequire = (expression: AstNode | null | undefined): string | undefined => {
  const node =
    expression?.type === "MemberExpression" &&
    !expression.computed &&
    idName(expression.property) === "default"
      ? expression.object
      : expression;
  return requireCall(node);
};
const isDayjsExport = (path: ASTPath<ExportNamedDeclaration | ExportAllDeclaration>): boolean =>
  path.node.source != null && isDayjsSource(String(path.node.source.value));
const dynamicSource = (node: Node): string | undefined => {
  if (isImportExpression(node)) {
    return stringOf(node.source);
  }
  return isCall(node) && node.callee.type === "Import" ? stringOf(node.arguments[0]) : undefined;
};
const isDayjsImportType = (path: ASTPath<TSImportType>): boolean => {
  const argument = importArgument(path.node);
  const literal = argument?.type === "TSLiteralType" ? argument.literal : argument;
  const value = literal && "value" in literal ? literal.value : undefined;
  return typeof value === "string" && dayjsSource.test(value);
};
const isDayjsModule = (path: ASTPath<TSModuleDeclaration>): boolean => {
  const { id } = path.node;
  return id.type !== "Identifier" && "value" in id && dayjsSource.test(id.value);
};
const lineOf = (path: ASTPath<Node>): number => path.node.loc?.start.line ?? 0;
/**
 * Whether `.name` is somewhere in the chain.
 */
const chainHas = (node: AstNode, ...names: string[]): boolean => {
  let current: AstNode | undefined = node;
  while (current) {
    if (current.type === "MemberExpression" && names.includes(idName(current.property) ?? "")) {
      return true;
    }
    current =
      "callee" in current ? current.callee : "object" in current ? current.object : undefined;
  }
  return false;
};

/**
 * The fields of an expression that say whether it is a date.
 */
interface DateExpression {
  type: string;
  name?: string;
  expression?: DateExpression;
  object?: DateExpression;
  callee?: DateExpression;
  property?: DateExpression;
}

/**
 * The binding of `name` at `path`. The scopes know no blocks: a `const` of a block is looked for in
 * the blocks around the path first.
 */
const bindingOf = (path: ASTPath<Node>, name: string) => {
  for (let current = path; current; current = current.parent) {
    const { type } = current.node;
    if (/Function|Method/.test(type)) {
      // NOTE: A parameter of this name shadows the blocks further out.
      const { params } = current.node as FunctionDeclaration;
      if (params?.some((parameter) => idName(parameter) === name)) {
        break;
      }
    }
    if (type === "BlockStatement" || type === "Program") {
      const { body } = current.node as BlockStatement;
      for (const [index, statement] of body.entries()) {
        if (statement.type !== "VariableDeclaration") {
          continue;
        }
        const at = statement.declarations.findIndex(
          (one) => one.type === "VariableDeclarator" && idName(one.id) === name
        );
        if (at !== -1) {
          const parent = current.get("body", index, "declarations", at);
          return { node: parent.node.id as object, parent: parent as ASTPath<Node> };
        }
      }
    }
  }
  return path.scope.lookup(name)?.getBindings()[name]?.[0];
};

const rootedAt = (node: DateExpression, name: string): boolean => {
  const next = node.callee ?? node.object;
  return next ? rootedAt(next, name) : node.name === name;
};

/**
 * The specifiers a source imports, re-exports or requires, without parsing it.
 */
export const specifiersOf = (source: string): string[] =>
  [...source.matchAll(/(?:\bfrom|\brequire\s*\(|\bimport\s*\(?)\s*["']([^"'\n]+)["']/g)].map(
    (match) => match[1]!
  );

interface Wanted {
  module: string;
  name: string;
  nodes: Identifier[];
}

export default function transform(
  file: FileInfo,
  api: API,
  options: {
    log?: string;
    module?: string;
    collect?: Install[];
    /**
     * What the run's modules pass on of Day.js, read before any file was changed, and the run's
     * files. Without them (a jscodeshift run) they are read from disk.
     */
    wrappers?: Wrappers;
    files?: string[];
    /**
     * In a run over several packages, the module of each by its folder: it replaces `module`.
     */
    modules?: Record<string, string>;
    /**
     * By package folder, the methods custom plugins of other packages add, where each is extended.
     */
    foreign?: Record<string, Record<string, string>>;
    /**
     * What the files of the run use, else what this file does.
     */
    usage?: Record<string, Usage>;
  } = {}
): string | undefined {
  const usage = options.usage?.[packageOf(file.path)] ?? usageOf([file.source]);
  const configured = options.modules ? options.modules[packageOf(file.path)] : options.module;
  const cache: Wrappers = options.wrappers ?? {};
  /**
   * The local modules the file imports that pass Day.js on, and the imports that may be of one but
   * couldn't be resolved, by specifier.
   */
  const locals = new Map<
    string,
    {
      target: string;
      factory: string[];
      opaque: string[];
      types?: string[];
      converted?: boolean;
      suspected: boolean;
      outside: boolean;
    }
  >();
  for (const specifier of specifiersOf(file.source)) {
    if (isDayjsSource(specifier)) {
      continue;
    }
    let target = resolveImport(file.path, specifier);
    const suspected = target === undefined;
    target ??= suspectedWrapper(file.path, specifier, cache);
    // NOTE: An import of the configured module itself is converted code.
    if (target === undefined || isModule(target, configured)) {
      continue;
    }
    const exports = exportsOf(
      api.jscodeshift,
      target,
      cache,
      options.wrappers === undefined,
      configured
    );
    if (exports.factory.length + exports.opaque.length + (exports.types?.length ?? 0) > 0) {
      const outside =
        !exports.converted && options.files !== undefined && !options.files.includes(target);
      locals.set(specifier, { target, ...exports, suspected, outside });
    }
  }
  const foreign = options.foreign?.[packageOf(file.path)] ?? {};
  // NOTE: A file with no import of Day.js may still be handed a date.
  const callsForeign = Object.keys(foreign).some((name) =>
    new RegExp(`\\.\\s*${name}\\s*\\(`).test(file.source)
  );
  // NOTE: Cheap exit, most files in a codebase have nothing to do with Day.js.
  if (!file.source.includes("dayjs") && locals.size === 0 && !callsForeign) {
    return undefined;
  }

  // NOTE: `.ts` has legacy `<Foo>x` assertions, which `tsx` reads as JSX, so only `.tsx` and `.js` use it.
  const j: JSCodeshift = /\.[cm]?ts$/.test(file.path)
    ? api.jscodeshift.withParser("ts")
    : api.jscodeshift.withParser("tsx");
  const root = j(file.source);
  let changed = false;
  // NOTE: Where the file imports `yuga` from: the configured module, or yugajs when there is none.
  const yugaSource =
    configured === undefined
      ? "yugajs"
      : specifierOf(
          file.path,
          configured,
          importStyle(file.path, specifiersOf(file.source), options.files ?? [], (path) =>
            specifiersOf(readFileSync(path, "utf8"))
          )
        );

  // --- Helpers ------------------------------------------------------------------------------

  const bodies = new Set([
    "Program",
    "BlockStatement",
    "TSModuleBlock",
    "StaticBlock",
    "SwitchCase",
  ]);
  /**
   * The statement (a child of a statement list) a node is in, an export with its declaration.
   */
  const statementOf = (path: ASTPath<Node>): ASTPath<Node> => {
    let current = path;
    while (current.parent && !bodies.has(current.parent.node.type)) {
      current = current.parent;
    }
    return current;
  };

  /**
   * Adds `// TODO(yuga): …` before `target` (once) and reports the line.
   */
  const flagAt = (
    target: Node,
    line: number | undefined,
    code: string,
    message: string,
    link?: string
  ): void => {
    const text = ` ${TODO} ${message}${link ? ` ${link}` : ""}`;
    const comments: Comments = target.comments ?? (target.comments = []);
    if (!comments.some((comment) => comment.value === text)) {
      comments.push(j.commentLine(text, true, false));
      changed = true;
      const at = line ?? target.loc?.start.line ?? 0;
      api.report(`line ${at}: ${message}`);
      // NOTE: jscodeshift only counts `api.stats` in a dry run, the CLI reads its summary from here.
      if (options.log) {
        appendFileSync(options.log, `${JSON.stringify({ file: file.path, line: at, code })}\n`);
      }
    }
  };

  const flag = (path: ASTPath<Node>, code: string, message: string, link?: string): void => {
    const statement = statementOf(path).node;
    flagAt(statement, path.node.loc?.start.line ?? statement.loc?.start.line, code, message, link);
  };

  /**
   * Removes a statement, its comments move to the next one (a license header stays).
   */
  const removeStatement = (path: ASTPath<Node>): void => {
    const siblings: Node[] = path.parentPath.value;
    const next = siblings[path.name + 1];
    if (path.node.comments?.length && next) {
      next.comments = [...path.node.comments, ...(next.comments ?? [])];
    }
    path.prune();
    changed = true;
  };

  const dynamicImports = () =>
    root.find(j.Node).filter((path) => {
      const source = dynamicSource(path.node);
      return source !== undefined && isDayjsSource(source);
    });

  // --- 1. What the file imports from Day.js ---------------------------------------------------

  let dayjsLocal: string | undefined;
  /**
   * Every Day.js binding of the file, `import a from "dayjs"` and `const b = require("dayjs")`
   * alike.
   */
  const dayjsLocals = new Set<string>();
  /**
   * The place of the first Day.js import: the yugajs import goes there.
   */
  let anchor:
    | { path: ASTPath<ImportDeclaration | VariableDeclarator>; commonjs: boolean }
    | undefined;
  const pluginBindings = new Map<string, string>(); // local name -> plugin
  const namedTypes = new Map<string, string>(); // local name -> Day.js type name
  let dayjsImports: ASTPath<ImportDeclaration>[] = [];
  let dayjsRequires: ASTPath<VariableDeclarator>[] = [];
  let pluginImports: ASTPath<ImportDeclaration | VariableDeclarator>[] = [];
  let localeImports: ASTPath<ImportDeclaration>[] = [];
  /**
   * `const dayjs = require("dayjs")` inside a function, rewritten where it is.
   */
  let nestedRequires: ASTPath<VariableDeclarator>[] = [];
  const inFunction = (path: ASTPath<Node>): boolean => {
    for (let current = path.parent; current; current = current.parent) {
      if (j.Function.check(current.node)) {
        return true;
      }
    }
    return false;
  };

  // NOTE: Paths go stale when a statement list is replaced (`handleBody`), so they're collected again.
  const collect = (): void => {
    dayjsImports = [];
    dayjsRequires = [];
    pluginImports = [];
    localeImports = [];
    nestedRequires = [];
    root.find(j.ImportDeclaration).forEach((path) => {
      const source = String(path.node.source.value);
      if (dayjsSource.test(source)) {
        dayjsImports.push(path);
      } else if (pluginSource.test(source)) {
        pluginImports.push(path);
      } else if (localeSource.test(source)) {
        localeImports.push(path);
      }
    });
    root.find(j.VariableDeclarator).forEach((path) => {
      const source = isRequire(path.node.init);
      if (source === undefined) {
        return;
      }
      if (dayjsSource.test(source) && path.node.id.type === "Identifier") {
        (inFunction(path) ? nestedRequires : dayjsRequires).push(path);
      } else if (pluginSource.test(source) || localeSource.test(source)) {
        pluginImports.push(path);
      }
    });
  };
  // NOTE: Read before any type is renamed.
  const annotated = annotatedDates(root.find(j.Program).nodes()[0]!, (specifier, name) => {
    const module = locals.get(specifier);
    return module !== undefined && !module.suspected && (module.types?.includes(name) ?? false);
  });
  collect();

  if (
    dayjsImports.length === 0 &&
    dayjsRequires.length === 0 &&
    pluginImports.length === 0 &&
    localeImports.length === 0 &&
    nestedRequires.length === 0 &&
    root.find(j.ExportNamedDeclaration).filter(isDayjsExport).size() === 0 &&
    root.find(j.ExportAllDeclaration).filter(isDayjsExport).size() === 0 &&
    dynamicImports().size() === 0 &&
    root.find(j.TSImportEqualsDeclaration).size() === 0 &&
    root.find(j.TSImportType).filter(isDayjsImportType).size() === 0 &&
    root.find(j.TSModuleDeclaration).filter(isDayjsModule).size() === 0 &&
    !jsdocImport.test(file.source) &&
    locals.size === 0 &&
    !callsForeign
  ) {
    return undefined;
  }

  for (const path of dayjsImports) {
    for (const specifier of path.node.specifiers ?? []) {
      const local = idName(specifier.local);
      if (local === undefined) {
        continue;
      }
      if (
        specifier.type === "ImportDefaultSpecifier" ||
        specifier.type === "ImportNamespaceSpecifier"
      ) {
        dayjsLocal ??= local;
        dayjsLocals.add(local);
      } else if (specifier.type === "ImportSpecifier") {
        namedTypes.set(local, idName(specifier.imported) ?? "");
      }
    }
  }
  for (const path of dayjsRequires) {
    const local = idName(path.node.id)!;
    dayjsLocal ??= local;
    dayjsLocals.add(local);
  }
  const findAnchor = (): typeof anchor => {
    const paths: ASTPath<ImportDeclaration | VariableDeclarator>[] = [
      ...dayjsImports,
      ...dayjsRequires,
    ];
    const first = paths.toSorted((a, b) => lineOf(a) - lineOf(b))[0];
    return first && { path: first, commonjs: first.node.type === "VariableDeclarator" };
  };

  // --- 2. Names -------------------------------------------------------------------------------

  const existingYuga = root
    .find(j.ImportDeclaration, { source: { value: "yugajs" } })
    .find(j.ImportSpecifier)
    .filter((path) => idName(path.node.imported) === "yuga");
  const yugaTaken = root.find(j.Identifier, { name: "yuga" }).size() > 0;
  // `ns` is the local name of yuga in this file, `alias` is set when the import needs `yuga as ns`.
  let ns = "yuga";
  let alias = false;
  if (existingYuga.size() > 0) {
    ns = idName(existingYuga.paths()[0]!.node.local)!;
  } else if (dayjsLocal !== undefined && yugaTaken && dayjsLocal !== "yuga") {
    ns = dayjsLocal;
    alias = true;
  } else if (yugaTaken && dayjsLocal !== "yuga") {
    ns = "yugaJs";
    alias = true;
  }
  // NOTE: Every reference of the Day.js binding is renamed to `ns`, unless `ns` is that name.
  const renameMode = dayjsLocal !== undefined && !alias && dayjsLocal !== ns;
  let needYuga = false;
  const wanted = new Map<string, Wanted>();
  const own = new Set<Node>();
  const want = (module: string, name: string): Identifier => {
    const key = `${module}#${name}`;
    const entry = wanted.get(key) ?? { module, name, nodes: [] };
    wanted.set(key, entry);
    const node = j.identifier(name);
    entry.nodes.push(node);
    own.add(node);
    return node;
  };
  const yugaId = (): Identifier => {
    needYuga = true;
    return j.identifier(ns);
  };

  // NOTE: The namespace of the types (`yuga.Parsable`): the factory with no module, where it is also
  // the type namespace, else yugajs's, a configured module's `yuga` is a value only.
  const namespaceId = (): Identifier =>
    yugaSource === "yugajs" ? yugaId() : want("yugajs", "yuga");

  // --- 3. Types -------------------------------------------------------------------------------

  const typeNode = (name: string): Identifier | TSQualifiedName | undefined => {
    const type = types[name];
    if (!type) {
      return undefined;
    }
    return type.top
      ? want("yugajs", type.name)
      : j.tsQualifiedName(namespaceId(), j.identifier(type.name));
  };

  // `import type { Dayjs, ConfigType } from "dayjs"` and `import { Duration } from "dayjs/plugin/duration"`.
  const typeImports = new Map<string, string>(namedTypes);
  for (const path of pluginImports) {
    if (path.node.type !== "ImportDeclaration") {
      continue;
    }
    for (const specifier of path.node.specifiers ?? []) {
      if (specifier.type !== "ImportSpecifier") {
        continue;
      }
      const local = idName(specifier.local);
      const imported = idName(specifier.imported);
      if (local !== undefined && imported !== undefined && types[imported]) {
        typeImports.set(local, imported);
      }
    }
  }
  const programScope = root.find(j.Program).paths()[0]!.scope;
  // The named specifiers that are replaced, by their local names.
  const replacedTypes = new Set<string>();
  root.find(j.TSTypeReference).forEach((path) => {
    const name = path.node.typeName;
    if (name.type === "Identifier" && typeImports.has(name.name)) {
      const replacement = typeNode(typeImports.get(name.name)!);
      if (replacement) {
        path.node.typeName = replacement;
        replacedTypes.add(name.name);
        changed = true;
      }
    }
  });
  // `interface E extends Dayjs`, `class C implements Dayjs`, `export type { Dayjs }`.
  root
    .find(j.Identifier)
    .filter(
      (path) =>
        typeImports.has(path.node.name) && path.scope.lookup(path.node.name) === programScope
    )
    .forEach((path) => {
      const parent: AstNode = path.parent.node;
      const type = types[typeImports.get(path.node.name)!];
      if (!type) {
        return;
      }
      if (
        ["TSExpressionWithTypeArguments", "TSInterfaceHeritage", "TSClassImplements"].includes(
          parent.type
        ) &&
        "expression" in parent &&
        parent.expression === path.node
      ) {
        path.parent
          .get("expression")
          .replace(
            type.top
              ? want("yugajs", type.name)
              : j.memberExpression(namespaceId(), j.identifier(type.name))
          );
      } else if (
        parent.type === "ExportSpecifier" &&
        parent.local === path.node &&
        type.top &&
        !path.parent.parent.node.source &&
        idName(parent.exported) !== undefined
      ) {
        path.parent.replace(
          j.exportSpecifier.from({
            local: want("yugajs", type.name),
            exported: j.identifier(idName(parent.exported)!),
          })
        );
      } else {
        return;
      }
      replacedTypes.add(path.node.name);
      changed = true;
    });
  if (dayjsLocal !== undefined) {
    const qualified = (path: ASTPath<TSQualifiedName>): void => {
      const { left, right } = path.node;
      if (left.type !== "Identifier" || !dayjsLocals.has(left.name)) {
        return;
      }
      const name = idName(right);
      const replacement = typeNode(name ?? "");
      if (replacement) {
        // NOTE: `typeNode` gives `yuga.Parsable` or `Yuga`, put in place of `dayjs.ConfigType`.
        if (replacement.type === "TSQualifiedName") {
          path.node.left = replacement.left;
          path.node.right = replacement.right;
        } else {
          path.replace(replacement);
        }
        changed = true;
      } else {
        flag(
          path,
          "type",
          `no yuga type for ${dayjsLocal}.${name}, see yuga.Yuga.`,
          links.differences
        );
      }
    };
    root.find(j.TSQualifiedName).forEach(qualified);
  }

  // The uses of a yuga that was there before the run: what hangs on them is yugajs's already.
  const ofYugajs = new Set<object>();
  {
    const passesYuga = (source: string | undefined): boolean =>
      source !== undefined &&
      (source === "yugajs" || source === yugaSource || locals.get(source)?.converted === true);
    const names = new Set<string>();
    root.find(j.ImportDeclaration).forEach(({ node }) => {
      if (passesYuga(String(node.source.value))) {
        for (const item of node.specifiers ?? []) {
          const local = idName(item.local);
          const imported = item.type === "ImportSpecifier" ? idName(item.imported) : "yuga";
          if (local !== undefined && imported === "yuga" && !dayjsLocals.has(local)) {
            names.add(local);
          }
        }
      }
    });
    root.find(j.Identifier).forEach(({ node }) => {
      if (names.has(node.name)) {
        ofYugajs.add(node);
      }
    });
  }

  // --- 4. Rename `dayjs` to `yuga` ------------------------------------------------------------

  const esmOnly = "yugajs is ESM only: require() needs Node 22.12+, or use import.";
  const esmOnlyLink = "https://yuga.igan.dev/start/install/#requirements";
  const needsBuild =
    configured !== undefined && /\.[cm]?tsx?$/.test(configured) && /\.[cm]?jsx?$/.test(file.path)
      ? " The configured module is TypeScript: this file needs it compiled."
      : "";
  const isReference = (path: ASTPath<Node>): boolean => {
    const parent: AstNode = path.parent.node;
    const node = path.node;
    switch (parent.type) {
      case "MemberExpression":
      case "OptionalMemberExpression":
        return parent.object === node || parent.computed === true;
      case "ObjectProperty":
      case "Property":
      case "ObjectMethod":
      case "ClassProperty":
      case "ClassMethod":
      case "ClassPrivateProperty":
      case "TSPropertySignature":
      case "TSMethodSignature":
        return (
          ("value" in parent && parent.value === node) ||
          (parent.key === node && "computed" in parent && parent.computed === true)
        );
      case "ImportSpecifier":
      case "ImportDefaultSpecifier":
      case "ImportNamespaceSpecifier":
      case "JSXAttribute":
      case "TSQualifiedName":
        return parent.type === "TSQualifiedName" ? parent.left === node : false;
      case "ExportSpecifier":
        return parent.local === node;
      case "VariableDeclarator":
        return parent.id !== node || !dayjsRequires.some((req) => req.node === parent);
      default:
        return true;
    }
  };

  /**
   * The references of a type import that no rewrite took: the specifier must stay for them.
   */
  const typeRefsLeft = (local: string, specifier: Node): number =>
    root
      .find(j.Identifier, { name: local })
      .filter(
        (id) =>
          !own.has(id.node) &&
          id.parent.node !== specifier &&
          isReference(id) &&
          id.scope.lookup(local) === programScope
      )
      .size();

  // `ns.default` of a namespace import or `require("dayjs").default` is the factory itself.
  const unwrapDefault = (name: string, declaring: typeof programScope): void => {
    root
      .find(j.MemberExpression, {
        object: { type: "Identifier", name },
        computed: false,
      })
      .filter(
        (path) => idName(path.node.property) === "default" && path.scope.lookup(name) === declaring
      )
      .forEach((path) => {
        path.replace(j.identifier(name));
        changed = true;
      });
  };
  if (dayjsLocal !== undefined) {
    for (const local of dayjsLocals) {
      unwrapDefault(local, programScope);
    }
  }

  // A `require("dayjs")` in a function is rewritten where it is, its uses are renamed in its scope.
  for (const path of nestedRequires) {
    const local = idName(path.node.id)!;
    const declaring = path.scope.lookup(local);
    const inner = yugaTaken ? local : "yuga";
    unwrapDefault(local, declaring);
    if (inner !== local) {
      root.find(j.Identifier, { name: local }).forEach((reference) => {
        if (isReference(reference) && reference.scope.lookup(local) === declaring) {
          const parent: AstNode = reference.parent.node;
          if (
            (parent.type === "ObjectProperty" || parent.type === "Property") &&
            parent.shorthand
          ) {
            parent.shorthand = false;
          }
          reference.node.name = inner;
        }
      });
    }
    path.node.init = j.memberExpression(
      j.callExpression(j.identifier("require"), [j.stringLiteral(yugaSource)]),
      j.identifier("yuga")
    );
    flag(path, "esm-only", `${esmOnly}${needsBuild}`, esmOnlyLink);
    changed = true;
  }

  // Type positions: `import("dayjs").Dayjs`, in TypeScript and in JSDoc, and `declare module "dayjs"`.
  root
    .find(j.TSImportType)
    .filter(isDayjsImportType)
    .forEach((path) => {
      const { qualifier } = path.node;
      const argument = importArgument(path.node);
      const type = qualifier?.type === "Identifier" ? types[qualifier.name] : undefined;
      if (!type) {
        flag(path, "type", `no yuga type for this import("dayjs") type, see yuga.Yuga.`, diffs);
        return;
      }
      const source = type.top ? yugaSource : "yugajs";
      if (argument.type === "TSLiteralType") {
        argument.literal = j.stringLiteral(source);
      } else {
        path.node.argument = j.stringLiteral(source);
      }
      path.node.qualifier = type.top
        ? j.identifier(type.name)
        : j.tsQualifiedName(j.identifier("yuga"), j.identifier(type.name));
      changed = true;
    });
  // NOTE: Recast reprints a comment only when it is a new one.
  root.find(j.Node).forEach((path) => {
    const { node } = path;
    if (!node.comments?.some((c) => jsdocImport.test(c.value))) {
      return;
    }
    node.comments = node.comments.map((comment) => {
      const value: string = comment.value.replaceAll(
        new RegExp(jsdocImport.source, "g"),
        (match: string) => importType(/\.(\w+)$/.exec(match)![1]!, yugaSource) ?? match
      );
      if (value === comment.value) {
        return comment;
      }
      changed = true;
      return comment.type === "CommentBlock" || comment.type === "Block"
        ? j.commentBlock(value, comment.leading, comment.trailing)
        : j.commentLine(value, comment.leading, comment.trailing);
    });
  });
  root
    .find(j.TSModuleDeclaration)
    .filter(isDayjsModule)
    .forEach((path) => {
      flag(
        path,
        "augmentation",
        'move it to an addon (`defineAddon<Config, "id">` with its types in `yuga.AddonKinds`, installed with `yuga.with`), or patch yuga with `yuga.augment` and type it: declare module "yugajs" { namespace yuga { interface YugaMembers<Ids extends string = never> { … } } }.',
        diffs
      );
    });

  // NOTE: Every Day.js binding is the one yuga binding: the first one is renamed unless `ns` is its
  // name (`alias`), the others always are.
  const renamed = [...dayjsLocals].filter(
    (local) => local !== ns && (local !== dayjsLocal || renameMode)
  );
  for (const local of renamed) {
    root.find(j.Identifier, { name: local }).forEach((path) => {
      if (!isReference(path) || path.scope.lookup(local) !== programScope) {
        return;
      }
      const parent: AstNode = path.parent.node;
      if ((parent.type === "ObjectProperty" || parent.type === "Property") && parent.shorthand) {
        parent.shorthand = false;
      } else if (parent.type === "ExportSpecifier" && idName(parent.exported) !== undefined) {
        // NOTE: `export { dayjs }` keeps exporting `dayjs`: `export { yuga as dayjs }`. A name
        // written as a string (`export { dayjs as "my dayjs" }`) stays as it is, only the local
        // is renamed.
        path.parent.replace(
          j.exportSpecifier.from({
            local: j.identifier(ns),
            exported: j.identifier(idName(parent.exported)!),
          })
        );
        needYuga = true;
        changed = true;
        return;
      }
      path.node.name = ns;
      needYuga = true;
      changed = true;
    });
  }
  if (renamed.length === 0 && dayjsLocal !== undefined) {
    needYuga = true;
  }
  // The name of the factory in calls and statements from here on.
  const root$ = dayjsLocal !== undefined ? ns : undefined;
  if (dayjsLocal !== undefined && alias) {
    ns = dayjsLocal;
  }

  // --- The factory imported from a local module ------------------------------------------------

  // The names bound to the factory through a local module: the import stays, the module passes
  // yuga on once it is converted.
  const wrapped = new Set<string>();
  const follow = (): void => {
    const notes: [ASTPath<Node>, string, string][] = [];
    /**
     * Binds `local` to what the module of `specifier` exports as `imported`, or flags it.
     */
    const bind = (path: ASTPath<Node>, specifier: string, imported: string[], local?: string) => {
      const module = locals.get(specifier)!;
      const is = imported.some((name) => module.factory.includes(name));
      const namespace = imported.includes("*");
      const holds =
        imported.some((name) => module.opaque.includes(name)) ||
        (namespace && !is && module.factory.length > 0);
      if (!is && !holds) {
        return;
      }
      if (module.suspected) {
        notes.push([
          path,
          "wrapper-unresolved",
          `"${specifier}" couldn't be resolved, it may be ${specifierOf(file.path, module.target)} which passes Day.js on: check how it is used here.`,
        ]);
      } else if (module.outside) {
        notes.push([
          path,
          "wrapper-outside",
          `${specifier} passes Day.js on and isn't in this run: add it, then run the codemod again.`,
        ]);
      } else if (is && local !== undefined) {
        wrapped.add(local);
      } else {
        notes.push([
          path,
          "wrapper-opaque",
          `${specifier} passes Day.js on in a way the codemod can't follow: check how it is used here.`,
        ]);
      }
    };
    root.find(j.ImportDeclaration).forEach((path) => {
      const specifier = String(path.node.source.value);
      if (!locals.has(specifier) || path.node.importKind === "type") {
        return;
      }
      for (const item of path.node.specifiers ?? []) {
        const local = idName(item.local);
        if (item.type === "ImportSpecifier") {
          bind(path, specifier, [idName(item.imported) ?? ""], local);
        } else if (item.type === "ImportDefaultSpecifier") {
          bind(path, specifier, ["default", "="], local);
        } else {
          bind(path, specifier, ["=", "*"], local);
        }
      }
    });
    root.find(j.CallExpression).forEach((path) => {
      const specifier = requireCall(path.node) ?? dynamicSource(path.node);
      const module = locals.get(specifier ?? "");
      if (specifier === undefined || !module) {
        return;
      }
      const parent: AstNode = path.parent.node;
      if (dynamicSource(path.node) !== undefined) {
        bind(path, specifier, ["*"]);
      } else if (parent.type === "MemberExpression" && parent.object === path.node) {
        const holder = path.parent.parent;
        const name = idName(parent.property) ?? "";
        const local =
          holder.node.type === "VariableDeclarator" ? idName(holder.node.id) : undefined;
        bind(path, specifier, [name], local);
      } else if (parent.type === "VariableDeclarator") {
        const { id } = parent;
        if (id.type === "ObjectPattern") {
          for (const property of id.properties) {
            if (property.type === "ObjectProperty" || property.type === "Property") {
              bind(path, specifier, [idName(property.key) ?? ""], idName(property.value));
            }
          }
        } else {
          bind(path, specifier, ["=", "*"], idName(id));
        }
      } else {
        bind(path, specifier, ["=", "*"]);
      }
    });
    root.find(j.TSImportEqualsDeclaration).forEach((path) => {
      const reference = path.node.moduleReference;
      if (reference.type === "TSExternalModuleReference") {
        const specifier = String(reference.expression.value);
        if (locals.has(specifier)) {
          bind(path, specifier, ["=", "*"], idName(path.node.id));
        }
      }
    });
    for (const [path, code, message] of notes) {
      flag(path, code, message, diffs);
    }
  };
  follow();

  /**
   * The names that are the factory: Day.js's binding, and those of local modules.
   */
  const factories = new Set(wrapped);
  /**
   * The scopes that bind each name of `factories` to the factory.
   */
  type Scope = typeof programScope;
  const bindings = new Map<string, Set<Scope>>();
  const bindIn = (name: string, scope: Scope): void => {
    factories.add(name);
    bindings.set(name, (bindings.get(name) ?? new Set<Scope>()).add(scope));
  };
  for (const name of wrapped) {
    bindIn(name, programScope);
    // NOTE: A `require` in a function binds there.
    root.find(j.VariableDeclarator, { id: { type: "Identifier", name } }).forEach((path) => {
      bindIn(name, path.scope.lookup(name));
    });
  }
  if (root$ !== undefined) {
    factories.add(root$);
  }
  /**
   * Whether `name`, read at `path`, is the factory.
   */
  const isFactory = (path: ASTPath<Node>, name: string): boolean =>
    factories.has(name) &&
    (name === root$ || (bindings.get(name)?.has(path.scope.lookup(name)) ?? false));

  // --- Aliases: `const d = dayjs`, `const { utc, isDayjs } = dayjs` ----------------------------

  const reassignments = root
    .find(j.AssignmentExpression)
    .paths()
    .flatMap((path) => {
      const name = idName(path.node.left);
      return name === undefined ? [] : [{ name, scope: path.scope.lookup(name) }];
    });
  // What a destructuring takes out of the factory, called without it.
  const methods = new Set<string>();
  const notFollowed =
    "yuga is passed on here in a way the codemod can't follow: check where it goes, Day.js's methods and `instanceof` differ.";
  const aliased = new Set<Node>();
  for (let grew = true; grew;) {
    grew = false;
    root.find(j.VariableDeclarator).forEach((path) => {
      const { id, init } = path.node;
      if (aliased.has(path.node) || !init) {
        return;
      }
      const value = unwrap(init) as AstNode;
      if (value.type !== "Identifier" || !isFactory(path, value.name)) {
        return;
      }
      aliased.add(path.node);
      grew = true;
      if (id.type === "Identifier") {
        const scope: Scope = path.scope.lookup(id.name);
        if (reassignments.some((each) => each.name === id.name && each.scope === scope)) {
          flag(path, "escape", notFollowed, diffs);
        } else {
          bindIn(id.name, scope);
        }
        return;
      }
      if (id.type !== "ObjectPattern") {
        flag(path, "escape", notFollowed, diffs);
        return;
      }
      for (const property of id.properties) {
        const key =
          (property.type === "ObjectProperty" || property.type === "Property") && !property.computed
            ? idName(property.key)
            : undefined;
        if (
          key === undefined ||
          /^(tz|locale|updateLocale|extend|Dayjs|prototype|Ls)$/.test(key) ||
          !("value" in property)
        ) {
          flag(path, "escape", notFollowed, diffs);
          continue;
        }
        const local = idName(property.value);
        if (key === "isDayjs") {
          property.key = j.identifier("isYuga");
          property.shorthand = false;
          changed = true;
        } else if (local !== undefined) {
          methods.add(local);
        }
      }
    });
  }

  // --- `instanceof` ---------------------------------------------------------------------------

  /**
   * The name the factory has in `node`, for `dayjs`, `dayjs.Dayjs` and `dayjs().constructor`.
   */
  const classOf = (path: ASTPath<Node>, node: Node): string | undefined => {
    const inner = unwrap(node) as AstNode;
    if (inner.type === "Identifier") {
      if (isFactory(path, inner.name)) {
        return inner.name;
      }
      // NOTE: `instanceof Dayjs`, with the type imported as a value.
      if (types[typeImports.get(inner.name) ?? ""]?.name === "Yuga") {
        replacedTypes.add(inner.name);
        yugaId();
        return ns;
      }
      return undefined;
    }
    if (inner.type !== "MemberExpression") {
      return undefined;
    }
    const name = idName(inner.property);
    if (name === "Dayjs") {
      return classOf(path, inner.object);
    }
    if (name === "constructor") {
      const object = unwrap(inner.object) as AstNode;
      if (object.type === "CallExpression" && object.callee.type === "Identifier") {
        return isFactory(path, object.callee.name) ? object.callee.name : undefined;
      }
    }
    return undefined;
  };
  root.find(j.BinaryExpression).forEach((path) => {
    const { operator, left, right } = path.node;
    if (operator === "instanceof") {
      const name = classOf(path, right);
      if (name !== undefined && left.type !== "PrivateName") {
        const call = j.callExpression(
          j.memberExpression(j.identifier(name), j.identifier("isYuga")),
          [left]
        );
        call.loc = path.node.loc;
        const parent: AstNode = path.parent.node;
        // NOTE: The whole `!(…)` is printed anew, without the parentheses the call doesn't need.
        if (parent.type === "UnaryExpression" && parent.operator === "!") {
          const negation = j.unaryExpression("!", call);
          negation.comments = parent.comments;
          path.parent.replace(negation);
        } else {
          path.replace(call);
        }
        changed = true;
      }
      return;
    }
    if (!/^[!=]==?$/.test(operator)) {
      return;
    }
    const sides = [left, right] as AstNode[];
    const constructorOf = sides.find(
      (side) => side.type === "MemberExpression" && idName(side.property) === "constructor"
    );
    if (
      constructorOf &&
      sides.some((side) => side !== constructorOf && classOf(path, side) !== undefined)
    ) {
      flag(
        path,
        "constructor",
        "a yuga date's constructor isn't the factory, this never matches: use yuga.isYuga(x).",
        links.internals
      );
    }
  });
  root.find(j.MemberExpression).forEach((path) => {
    const { object, property, computed } = path.node;
    const name = idName(property);
    if (
      !computed &&
      (name === "prototype" || name === "Ls") &&
      object.type === "Identifier" &&
      isFactory(path, object.name)
    ) {
      flag(
        path,
        "internals",
        `${object.name}.${name} is a Day.js internal, yuga has none.`,
        links.internals
      );
    }
  });

  // The business-days plugins of Day.js (`dayjs-business-days2`) call it `prevBusinessDay`, yuga's
  // `previousBusinessDay` matches the recurrence plugin's `previous`.
  root
    .find(j.MemberExpression, {
      property: { name: "prevBusinessDay" },
      computed: false,
    })
    .forEach((path) => {
      path.node.property = j.identifier("previousBusinessDay");
      changed = true;
    });

  // `dayjs.isDayjs` is `yuga.isYuga`.
  if (factories.size > 0) {
    root
      .find(j.MemberExpression, {
        property: { name: "isDayjs" },
        computed: false,
      })
      .forEach((path) => {
        if (path.node.object.type === "Identifier" && isFactory(path, path.node.object.name)) {
          path.node.property = j.identifier("isYuga");
          changed = true;
        }
      });
  }

  // --- 5. Plugins -----------------------------------------------------------------------------

  for (const { node } of pluginImports) {
    if (node.type === "ImportDeclaration") {
      const plugin = pluginSource.exec(String(node.source.value))?.[1];
      const local = node.specifiers?.find((s) => s.type === "ImportDefaultSpecifier");
      const name = idName(local?.local);
      if (plugin && name !== undefined) {
        pluginBindings.set(name, plugin);
      }
    } else {
      const plugin = pluginSource.exec(isRequire(node.init)!)?.[1];
      const name = idName(node.id);
      if (plugin && name !== undefined) {
        pluginBindings.set(name, plugin);
      }
    }
  }

  /**
   * `dayjs.extend(a).extend(b, options)` as `[[a], [b, options]]`, or `undefined` if it isn't one.
   */
  const extendChain = (expression: AstNode): Argument[][] | undefined => {
    const calls: Argument[][] = [];
    let current: AstNode = expression;
    while (
      current.type === "CallExpression" &&
      current.callee.type === "MemberExpression" &&
      !current.callee.computed &&
      idName(current.callee.property) === "extend"
    ) {
      calls.unshift(current.arguments);
      current = current.callee.object;
    }
    return current.type === "Identifier" && factories.has(current.name) && calls.length > 0
      ? calls
      : undefined;
  };

  /**
   * Notes with no statement left to hold them: they go to the yugajs import.
   */
  type Note = [number | undefined, string, string, string];
  const deferred: Note[] = [];
  const printed = (node: Argument): string => j(node).toSource({ quote: "double" });
  const squeezed = (node: Argument): string => printed(node).replaceAll(/\s+/g, " ");
  const start = options.collect?.length ?? 0;

  /**
   * An addon the code needs without a plugin for it: what Day.js has in its core and yugajs doesn't
   * (`diff`, locales of any tag, zone names).
   */
  const need = (addon: string, line: number): void => {
    options.collect?.push({
      file: file.path,
      line,
      conditional: false,
      addon,
      needed: true,
    });
  };

  /**
   * What a name of the file is imported or required from.
   */
  const sourceOf = (name: string | undefined): string | undefined => {
    if (name === undefined) {
      return undefined;
    }
    const imported = root
      .find(j.ImportDeclaration)
      .paths()
      .find(({ node }) => node.specifiers?.some((item) => idName(item.local) === name));
    const required = root
      .find(j.VariableDeclarator, { id: { type: "Identifier", name } })
      .paths()[0];
    return imported ? String(imported.node.source.value) : isRequire(required?.node.init);
  };

  /**
   * Moves what an `extend` chain installs to the module (`options.collect`), the notes about it are
   * pushed to `notes`.
   */
  const consume = (
    calls: Argument[][],
    line: number,
    conditional: boolean,
    notes: Note[]
  ): void => {
    const install = (rest: Partial<Install>): void => {
      options.collect?.push({
        file: file.path,
        line,
        conditional,
        ...rest,
      });
    };
    for (const args of calls) {
      const [argument, config] = args;
      if (argument === undefined) {
        continue;
      }
      const inline = isRequire(argument);
      const binding =
        argument?.type === "Identifier"
          ? pluginBindings.get(argument.name)
          : inline === undefined
            ? undefined
            : pluginSource.exec(inline)?.[1];
      const mapping = binding ? plugins[binding] : undefined;
      // NOTE: Day.js's `timezone` plugin names the zones (`offsetName`, the `z` token), in yugajs they are
      // the `zoneNames` addon's.
      if (binding === "timezone") {
        install({ addon: "zoneNames" });
      }
      if (mapping?.kind === "core") {
        if (config) {
          notes.push([
            line,
            "plugin-config",
            `the config of ${binding} was dropped, it's in yuga's core: check it by hand.`,
            links.plugins,
          ]);
        }
        continue;
      }
      if (mapping && mapping.kind === "addon") {
        install({ addon: mapping.name, config: config && printed(config) });
        if (config) {
          notes.push([
            line,
            "plugin-config",
            `check the config of ${mapping.name}, yuga's may differ from Day.js's option.`,
            links.plugins,
          ]);
        }
        continue;
      }
      // An unsupported or custom plugin: it has no addon, the module gets a TODO.
      const value = unwrap(argument) as AstNode;
      const local = idName(value);
      const custom = {
        name: local ?? binding ?? squeezed(argument).slice(0, 60),
        from: binding ? `dayjs/plugin/${binding}` : (inline ?? sourceOf(local)),
      };
      const given = config ? ` with the config \`${squeezed(config).slice(0, 60)}\`` : "";
      if (binding) {
        install({ skipped: `dayjs/plugin/${binding}${given}`, custom });
        notes.push([
          line,
          "plugin-unsupported",
          `dayjs/plugin/${binding} has no yuga equivalent.`,
          links.plugins,
        ]);
      } else {
        install({
          skipped: `the plugin \`${squeezed(argument).slice(0, 60)}\`${given}`,
          custom,
        });
        notes.push([
          line,
          "extend-custom",
          "a custom Day.js plugin reaches into Day.js's internals ($d, $utils), port it to a yuga addon (`defineAddon`, see yuga.$).",
          links.internals,
        ]);
      }
    }
    if (conditional) {
      notes.push([
        line,
        "extend-conditional",
        "this extend was in a block and is now unconditional, in the configured module: check it by hand.",
        links.plugins,
      ]);
    }
  };

  const handleBody = (path: ASTPath<Container>): void => {
    const { node } = path;
    const body = node.type === "SwitchCase" ? node.consequent : node.body;
    const out: Statement[] = [];
    const conditional = node.type !== "Program";
    // NOTE: What a removed `extend` leaves for the statement after it: the notes about it.
    let orphans: Note[] = [];
    const pending: { index: number; orphans: Note[] }[] = [];
    const settle = (): void => {
      if (orphans.length > 0) {
        pending.push({ index: out.length, orphans });
        orphans = [];
      }
    };
    for (const statement of body) {
      const calls =
        statement.type === "ExpressionStatement" ? extendChain(statement.expression) : undefined;
      if (!calls) {
        settle();
        out.push(statement);
        continue;
      }
      changed = true;
      consume(calls, statement.loc!.start.line, conditional, orphans);
    }
    settle();
    for (const { index, orphans: dropped } of pending) {
      // NOTE: In the program the statement before is likely an import that is removed too.
      const target: Statement | undefined =
        out[index] ?? (node.type === "Program" ? undefined : out[index - 1]);
      for (const [line, code, message, link] of dropped) {
        if (target) {
          flagAt(target, line, code, message, link);
        } else {
          deferred.push([line, code, message, link]);
        }
      }
    }
    if (node.type === "SwitchCase") {
      node.consequent = out;
    } else {
      node.body = out;
    }
  };

  if (factories.size > 0) {
    const containers: ASTPath<Container>[] = [];
    const add = (path: ASTPath<Container>): void => {
      containers.push(path);
    };
    root.find(j.Program).forEach(add);
    root.find(j.BlockStatement).forEach(add);
    root.find(j.StaticBlock).forEach(add);
    root.find(j.TSModuleBlock).forEach(add);
    root.find(j.SwitchCase).forEach(add);
    for (const path of containers) {
      const { node } = path;
      const list = node.type === "SwitchCase" ? node.consequent : node.body;
      if (list.some((s) => s.type === "ExpressionStatement" && extendChain(s.expression))) {
        handleBody(path);
      }
    }
    // NOTE: `if (x) dayjs.extend(p);` (no block): the statement becomes an empty block, with the notes.
    root
      .find(j.ExpressionStatement)
      .filter((path) => !bodies.has(path.parent.node.type) && !!extendChain(path.node.expression))
      .forEach((path) => {
        const statement = path.node;
        const notes: Note[] = [];
        consume(extendChain(statement.expression)!, statement.loc!.start.line, true, notes);
        const block = j.blockStatement([]);
        block.comments = statement.comments;
        path.replace(block);
        changed = true;
        for (const [line, code, message, link] of notes) {
          flagAt(block, line, code, message, link);
        }
      });
    // NOTE: An `extend` in an expression (`a && dayjs.extend(p)`, an arrow function body) can't be
    // removed, its value is used: it stays, and yuga has no `extend`.
    root
      .find(j.CallExpression)
      .filter((path) => !!extendChain(path.node))
      .forEach((path) => {
        flag(
          path,
          "extend-expression",
          "yuga has no extend, this call stays as it was: move its addons to the configured module (base.with) by hand.",
          links.plugins
        );
      });
    // NOTE: The module lists them as they are in the file, whatever pass found them.
    if (options.collect) {
      const mine = options.collect.splice(start).toSorted((a, b) => a.line - b.line);
      options.collect.push(...mine);
    }
  }

  // --- 6. Remove what is done: plugin imports, locale files -------------------------------------

  collect();
  anchor = findAnchor();

  const references = (local: string, except: Specifier | VariableDeclarator): number =>
    root
      .find(j.Identifier, { name: local })
      .filter((path) => {
        const parent = path.parent.node;
        return (
          !own.has(path.node) &&
          parent !== except &&
          path.node !== ("id" in except ? except.id : undefined) &&
          isReference(path)
        );
      })
      .size();

  const dropDeclarator = (path: ASTPath<Node>): void => {
    const declaration = path.parent;
    if (declaration.node.declarations.length === 1) {
      removeStatement(declaration);
    } else {
      path.prune();
      changed = true;
    }
  };

  for (const path of pluginImports) {
    const { node } = path;
    const source =
      node.type === "ImportDeclaration" ? String(node.source.value) : isRequire(node.init)!;
    if (localeSource.test(source)) {
      need("locales", node.loc?.start.line ?? 0);
      const specifier = node.type === "ImportDeclaration" ? node.specifiers?.[0] : undefined;
      const local = idName(node.type === "ImportDeclaration" ? specifier?.local : node.id);
      const except = node.type === "ImportDeclaration" ? specifier : node;
      if (local && except && references(local, except) > 0) {
        flag(
          path,
          "locale-object",
          "a locale object: register it with yuga.define({ locales: { name: object } }), locales from Intl need no file.",
          links.locale
        );
      } else if (node.type === "ImportDeclaration") {
        removeStatement(path);
      } else {
        dropDeclarator(path);
      }
      continue;
    }
    const plugin = pluginSource.exec(source)![1]!;
    const mapping = plugins[plugin];
    if (!mapping || mapping.kind === "unsupported") {
      flag(
        path,
        mapping ? "plugin-unsupported" : "plugin-unknown",
        mapping
          ? `${mapping.reason}.`
          : `dayjs/plugin/${plugin} is not an official Day.js plugin, there's no yuga one.`,
        links.plugins
      );
      continue;
    }
    if (node.type === "ImportDeclaration") {
      const specifiers = node.specifiers ?? [];
      const removable = specifiers.every((specifier) => {
        const local = idName(specifier.local)!;
        if (specifier.type === "ImportDefaultSpecifier") {
          return references(local, specifier) === 0;
        }
        return (
          specifier.type === "ImportSpecifier" &&
          types[idName(specifier.imported) ?? ""] !== undefined &&
          typeRefsLeft(local, specifier) === 0
        );
      });
      if (removable && (specifiers.length > 0 ? true : mapping.kind === "core")) {
        removeStatement(path);
      } else if (removable) {
        flag(
          path,
          "plugin-used",
          `${source} is a side-effect import, ${replacedBy(plugin)}.`,
          links.plugins
        );
      } else {
        flag(
          path,
          "plugin-used",
          `dayjs/plugin/${plugin} is used outside dayjs.extend(), ${replacedBy(plugin)}.`,
          links.plugins
        );
      }
    } else {
      const local = idName(node.id);
      if (local === undefined || references(local, node) === 0) {
        dropDeclarator(path);
      } else {
        flag(
          path,
          "plugin-used",
          `dayjs/plugin/${plugin} is used outside dayjs.extend(), ${replacedBy(plugin)}.`,
          links.plugins
        );
      }
    }
  }

  for (const path of localeImports) {
    need("locales", path.node.loc?.start.line ?? 0);
    const specifier = path.node.specifiers?.[0];
    if (specifier === undefined) {
      removeStatement(path);
    } else if (references(idName(specifier.local)!, specifier) === 0) {
      removeStatement(path);
    } else {
      flag(
        path,
        "locale-object",
        "a locale object: register it with yuga.define({ locales: { name: object } }), locales from Intl need no file.",
        links.locale
      );
    }
  }

  // NOTE: Only these are locale OBJECTS (a default import/require of dayjs/locale/*), any other
  // single argument is a locale name (`dayjs.locale(lang)`, `dayjs.locale(navigator.language)`).
  const localeObjects = new Set<string>();
  for (const path of localeImports) {
    const first = path.node.specifiers?.[0];
    const local = idName(first?.local);
    if (first?.type === "ImportDefaultSpecifier" && local) {
      localeObjects.add(local);
    }
  }
  root.find(j.VariableDeclarator).forEach((path) => {
    const source = isRequire(path.node.init);
    if (source !== undefined && localeSource.test(source) && path.node.id.type === "Identifier") {
      localeObjects.add(path.node.id.name);
    }
  });
  const isObject = (node: Argument): boolean =>
    node.type === "ObjectExpression" ||
    (node.type === "Identifier" && localeObjects.has(node.name));

  // The setters of Day.js's global state are factory methods in yuga: they return a new factory
  // (`yuga.locale("fr")`, `yuga.tz.default(zone)`), and a statement that drops it does nothing.
  // The registration of a locale object is `yuga.define`.
  if (factories.size > 0) {
    const names = new Set<string>(
      root
        .find(j.Identifier)
        .nodes()
        .map((node) => node.name)
    );
    const fresh = (base: string): string => {
      let name = base;
      for (let at = 2; names.has(name); at++) name = `${base}${at}`;
      names.add(name);
      return name;
    };
    const isStr = (node: Argument): boolean => node.type === "StringLiteral";
    // The text of a tag written as a string, `undefined` for anything else (or a text that is not
    // a tag, it can't be a module path).
    const literalTag = (node: Argument | undefined): string | undefined => {
      const text =
        node?.type === "StringLiteral"
          ? node.value
          : node?.type === "TemplateLiteral" && node.expressions.length === 0
            ? node.quasis[0]?.value.cooked // cspell:disable-line
            : undefined;
      if (typeof text !== "string" || !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(text)) {
        return undefined;
      }
      // NOTE: The pack's module is named by the canonical casing (`en-GB`, `zh-Hant`), a text that
      // is not a valid tag never throws, the call stays.
      try {
        const [tag] = Intl.getCanonicalLocales(text);

        // NOTE: A calendar or private use (`he-u-ca-hebrew`) has no pack module of its own.
        return tag && !/-[ux]-/.test(tag) ? tag : undefined;
      } catch {
        return undefined;
      }
    };
    // The default import of a tag's pack (`en-GB` is `enGB`), one per tag and file.
    const packs = new Map<string, string>();
    const packId = (tag: string): string => {
      const known = packs.get(tag);
      if (known !== undefined) return known;
      const base = tag
        .split("-")
        .map((part, at) => (at === 0 ? part : part[0]!.toUpperCase() + part.slice(1)))
        .join("");
      const id = fresh(
        !/^(?:do|if|in)$/.test(base) ? base : `locale${base[0]!.toUpperCase()}${base.slice(1)}`
      );
      packs.set(tag, id);
      const body = root.find(j.Program).paths()[0]!.node.body;
      let last = -1;
      body.forEach((statement, at) => {
        if (statement.type === "ImportDeclaration") last = at;
      });
      body.splice(
        last + 1,
        0,
        j.importDeclaration(
          [j.importDefaultSpecifier(j.identifier(id))],
          j.stringLiteral(`yugajs/locale/${tag}`)
        )
      );
      return id;
    };
    /**
     * The identifier a chain of members starts at.
     */
    const baseName = (callee: Expression): string => {
      let current: AstNode = callee;
      while (current.type === "MemberExpression" || current.type === "CallExpression") {
        current = current.type === "MemberExpression" ? current.object : current.callee;
      }
      return idName(current) ?? root$ ?? ns;
    };
    const rootCall = (callee: Expression, ...path: string[]): boolean => {
      let current: AstNode = callee;
      for (let at = path.length - 1; at >= 0; at--) {
        if (
          current.type !== "MemberExpression" ||
          current.computed ||
          idName(current.property) !== path[at]
        ) {
          return false;
        }
        current = current.object;
      }
      return current.type === "Identifier" && factories.has(current.name);
    };
    const member = (first: string, ...rest: string[]): Identifier | MemberExpression =>
      rest.reduce<Identifier | MemberExpression>(
        (object, name) => j.memberExpression(object, j.identifier(name)),
        j.identifier(first)
      );
    const define = (
      factory: string,
      key: Expression,
      value: Expression,
      computed: boolean
    ): Statement =>
      j.expressionStatement(
        j.callExpression(member(factory, "define"), [
          j.objectExpression([
            j.property(
              "init",
              j.identifier("locales"),
              j.objectExpression([Object.assign(j.property("init", key, value), { computed })])
            ),
          ]),
        ])
      );

    const done = new Set<Node>();
    const tzMessage =
      "tz.default(zone) returns a new factory (factories are immutable) with that default zone, the global default is gone: use the factory it returns.";

    root.find(j.CallExpression).forEach((path) => {
      const call = path.node;
      const args = call.arguments;
      const stmt: AstNode | undefined = path.parent?.node;
      const statement =
        stmt?.type === "ExpressionStatement" &&
        stmt.expression === call &&
        Array.isArray(path.parent.parentPath?.value);
      const line = call.loc?.start.line;
      const spread = args.some((arg) => arg.type === "SpreadElement");
      let next: Statement | undefined;
      let replaced: ASTPath<Node> | undefined;
      let code = "";
      let message = "";
      if (done.has(call)) return;
      if (rootCall(call.callee, "locale", "load")) {
        // NOTE: `yuga.locale.load(tag)` is gone: the app imports the pack and `yuga.locale(pack)`
        // is synchronous. A literal tag gets `import id from "yugajs/locale/<tag>"` and the call
        // becomes `yuga.locale(id)`, a load followed by the setter of the same tag is one
        // statement. Never throws on another shape, the call stays with a TODO.
        const tag = literalTag(args[0]);
        code = "locale-load";
        message =
          'yuga.locale.load(tag) is gone: import the pack from "yugajs/locale/<tag>" and call yuga.locale(pack).';
        if (args.length === 1 && tag !== undefined) {
          const awaited = path.parent?.node.type === "AwaitExpression";
          const holder = awaited ? path.parent.parent : path.parent;
          const list: Statement[] | undefined = holder?.parentPath?.value;
          const held: Statement | undefined = holder?.node;
          const at = Array.isArray(list) && held ? list.indexOf(held) : -1;
          const id = packId(tag);
          call.callee = member(baseName(call.callee), "locale");
          call.arguments = [j.identifier(id)];
          const following: Statement | undefined = list && at >= 0 ? list[at + 1] : undefined;
          const setter: AstNode | undefined =
            following?.type === "ExpressionStatement" ? following.expression : undefined;
          if (held?.type === "ExpressionStatement" && at >= 0) {
            if (
              setter?.type === "CallExpression" &&
              rootCall(setter.callee, "locale") &&
              setter.arguments.length === 1 &&
              literalTag(setter.arguments[0]) === tag
            ) {
              done.add(setter);
              list!.splice(at + 1, 1);
            }
            // NOTE: A statement drops the factory, it is kept to be used.
            code = "locale-global";
            message =
              "yuga.locale(pack) returns a new factory (factories are immutable), the global locale is gone: use the factory it returns.";
            next = j.variableDeclaration("const", [
              j.variableDeclarator(j.identifier(fresh("yugaLocale")), call),
            ]);
            replaced = awaited ? path.parent : path;
          } else {
            (awaited ? path.parent : path).replace(call);
            changed = true;
          }
        } else {
          flag(path, code, message, diffs);
        }
      } else if (rootCall(call.callee, "locale") && args.length > 0) {
        if (spread || args.length > 2) {
          flag(
            path,
            "locale-args",
            "yuga.locale(name) takes a name, a locale object is registered with yuga.define({ locales: { name: object } }): rewrite this call.",
            diffs
          );
        } else if (args.length === 2 || isObject(args[0]!)) {
          const name = args.length === 2 ? args[0]! : undefined;
          const object = args.at(-1)!;
          code = "locale-define";
          message =
            "locale registration is yuga.define({ locales }), it doesn't set a locale: use the factory yuga.locale(name) returns.";
          // NOTE: No spread gets here (`spread`), the checks tell the types.
          if (statement && object.type !== "SpreadElement" && name?.type !== "SpreadElement") {
            next = name
              ? define(baseName(call.callee), name, object, !isStr(name))
              : define(
                  baseName(call.callee),
                  j.memberExpression(object, j.identifier("name")),
                  object,
                  true
                );
          } else {
            flag(path, code, message, diffs);
          }
        } else {
          code = "locale-global";
          message =
            "yuga.locale(name) returns a new factory (factories are immutable), the global locale is gone: use the factory it returns.";
          if (statement) {
            next = j.variableDeclaration("const", [
              j.variableDeclarator(j.identifier(fresh("yugaLocale")), call),
            ]);
          } else {
            flag(path, code, message, diffs);
          }
        }
      } else if (
        call.callee.type === "MemberExpression" &&
        rootCall(call.callee, "tz", "setDefault")
      ) {
        call.callee.property = j.identifier("default");
        if (args.length === 0 || (args.length === 1 && idName(args[0]) === "undefined")) {
          args.splice(0, args.length, j.nullLiteral());
        }
        code = "tz-default";
        message = tzMessage;
        if (statement) {
          next = j.variableDeclaration("const", [
            j.variableDeclarator(j.identifier(fresh("yugaTz")), call),
          ]);
        } else {
          changed = true;
          flag(path, code, message, diffs);
        }
      }
      if (next) {
        const original = (replaced ?? path).parent;
        next.comments = original.node.comments;
        original.replace(next);
        changed = true;
        flagAt(next, line, code, message, diffs);
      }
    });
  }

  root.find(j.ExpressionStatement).forEach((path) => {
    const source = isRequire(path.node.expression);
    if (source !== undefined && localeSource.test(source)) {
      need("locales", path.node.loc?.start.line ?? 0);
      removeStatement(path);
    } else if (source !== undefined && pluginSource.test(source)) {
      const mapping = plugins[pluginSource.exec(source)![1]!];
      if (mapping?.kind === "core") {
        removeStatement(path);
      } else {
        flag(
          path,
          "plugin-used",
          `${source} is a side-effect import, install its yuga equivalent with extend/plug.`,
          links.plugins
        );
      }
    }
  });

  // Re-exports and dynamic imports: the default re-export is rewritten, the rest is flagged.
  root
    .find(j.ExportNamedDeclaration)
    .filter(isDayjsExport)
    .forEach((path) => {
      const source = String(path.node.source!.value);
      const specifiers = path.node.specifiers ?? [];
      // NOTE: The default export is the factory, and `Dayjs` is `Yuga`, under the same names.
      const factory: ExportSpecifier[] = [];
      const factoryTypes: ExportSpecifier[] = [];
      const rest: typeof specifiers = [];
      for (const s of specifiers) {
        const local = s.type === "ExportSpecifier" ? idName(s.local) : undefined;
        const exported = s.type === "ExportSpecifier" ? idName(s.exported) : undefined;
        const type = types[local ?? ""]?.name === "Yuga";
        if (!dayjsSource.test(source) || exported === undefined || (local !== "default" && !type)) {
          rest.push(s);
          continue;
        }
        (type ? factoryTypes : factory).push(
          j.exportSpecifier.from({
            local: j.identifier(type ? "Yuga" : "yuga"),
            exported: j.identifier(exported),
          })
        );
      }
      const rewritten = [
        ["value", factory],
        ["type", factoryTypes],
      ] as const;
      const declarations = rewritten
        .filter(([, list]) => list.length > 0)
        .map(([exportKind, list]) =>
          Object.assign(
            j.exportNamedDeclaration(null, list, j.stringLiteral(yugaSource)),
            exportKind === "type" ? { exportKind } : {}
          )
        );
      if (declarations.length > 0) {
        changed = true;
      }
      const remains = rest.length > 0 || declarations.length === 0;
      if (remains) {
        path.node.specifiers = rest;
        // NOTE: The types yuga has under other names can't be re-exported under Day.js's.
        const equivalents = rest.flatMap((s) => {
          const local = s.type === "ExportSpecifier" ? idName(s.local) : undefined;
          const type = types[local ?? ""];
          return dayjsSource.test(source) && type ? [`${local} is yuga.${type.name}`] : [];
        });
        flag(
          path,
          "reexport",
          equivalents.length > 0
            ? `${source} is re-exported, use yuga's types instead: ${equivalents.join(", ")} (import type { yuga } from "yugajs").`
            : `${source} is re-exported, ${replaceWith(source)}.`,
          links.plugins
        );
        path.insertBefore(...declarations);
      } else {
        declarations[0]!.comments = path.node.comments;
        path.replace(...declarations);
      }
    });
  root
    .find(j.ExportAllDeclaration)
    .filter(isDayjsExport)
    .forEach((path) => {
      const source = String(path.node.source.value);
      flag(path, "reexport", `${source} is re-exported, ${replaceWith(source)}.`, links.plugins);
    });
  dynamicImports().forEach((path) => {
    const source = dynamicSource(path.node)!;
    flag(
      path,
      "dynamic-import",
      `${source} is imported dynamically, ${replaceWith(source)}.`,
      links.plugins
    );
  });

  root.find(j.TSImportEqualsDeclaration).forEach((path) => {
    const reference = path.node.moduleReference;
    if (
      reference.type === "TSExternalModuleReference" &&
      dayjsSource.test(String(reference.expression.value))
    ) {
      flag(
        path,
        "import-equals",
        `import = require is not rewritten, use import { yuga } from "yugajs".`
      );
    }
  });

  // --- 7. Call sites that behave differently ---------------------------------------------------

  /**
   * Whether `node` is a chain that starts at the factory: `yuga(…)`, `yuga.utc(…).add(…)`.
   */
  // NOTE: What each variable is set to after its declaration, by its binding.
  const reassigned = new Map<object, ASTPath<AssignmentExpression>[]>();
  root.find(j.AssignmentExpression, { operator: "=" }).forEach((path) => {
    const name = idName(path.node.left);
    const binding = name === undefined ? undefined : bindingOf(path, name);
    if (binding !== undefined) {
      reassigned.set(binding.node, [...(reassigned.get(binding.node) ?? []), path]);
    }
  });

  /**
   * Whether `node` is known to be a date: a chain from the factory, or from what the file's types
   * or one of its functions say is one. `calls` is off inside such a function.
   */
  const isDate = (
    path: ASTPath<Node>,
    node: DateExpression,
    calls = true,
    seen = new Set<object>()
  ): boolean => {
    // NOTE: A duration is made by the factory too.
    if (
      node.type === "CallExpression" &&
      idName(node.callee!.property as AstNode | undefined) === "duration"
    ) {
      return false;
    }
    if (annotated.values.has(node) || fromYuga(path, node as AstNode)) {
      return true;
    }
    switch (node.type) {
      case "TSNonNullExpression":
      case "ParenthesizedExpression":
      case "TSAsExpression":
        return isDate(path, node.expression!, calls, seen);
      case "MemberExpression":
      case "OptionalMemberExpression":
        return isDate(path, node.object!, calls, seen);
      case "CallExpression":
      case "OptionalCallExpression":
        return node.callee!.type === "Identifier"
          ? calls && returnsDate(path, node.callee!.name!)
          : isDate(path, node.callee!, calls, seen);
      case "Identifier": {
        const binding = bindingOf(path, node.name!);
        if (binding === undefined || seen.has(binding.node)) {
          return false;
        }
        seen.add(binding.node);
        if (annotated.values.has(binding.node)) {
          return true;
        }
        const declarator = binding.parent?.node;
        return (
          declarator?.type === "VariableDeclarator" &&
          declarator.id === binding.node &&
          declarator.init != null &&
          isDate(binding.parent, declarator.init as DateExpression, calls, seen) &&
          // NOTE: Not one that is set to something else later.
          (reassigned.get(binding.node) ?? []).every(
            (assigned) =>
              isDate(assigned, assigned.node.right as DateExpression, calls, new Set(seen)) ||
              rootedAt(assigned.node.right as DateExpression, node.name!)
          )
        );
      }
      default:
        return false;
    }
  };

  /**
   * Whether the function of the file named `name` returns a date: by its type, else by every
   * return.
   */
  const returnsDate = (path: ASTPath<Node>, name: string): boolean => {
    const binding = path.scope.lookup(name)?.getBindings()[name]?.[0];
    if (binding === undefined) {
      return false;
    }
    if (annotated.functions.has(binding.node)) {
      return true;
    }
    const parent = binding.parent as ASTPath<VariableDeclarator> | ASTPath<Node> | undefined;
    const declarator = parent?.node as VariableDeclarator | undefined;
    const fn = (
      parent?.node.type === "FunctionDeclaration"
        ? parent
        : declarator?.type === "VariableDeclarator" &&
            /^(Arrow)?FunctionExpression$/.test(declarator.init?.type ?? "")
          ? parent!.get("init")
          : undefined
    ) as ASTPath<FunctionDeclaration> | undefined;
    if (fn === undefined || fn.node.async || fn.node.generator) {
      return false;
    }
    if (fn.node.body.type !== "BlockStatement") {
      return isDate(fn.get("body"), fn.node.body, false);
    }
    const returns = j(fn)
      .find(j.ReturnStatement)
      .paths()
      .filter((statement) => {
        let current: ASTPath<Node> = statement.parent;
        while (!/Function|Method/.test(current.node.type)) {
          current = current.parent;
        }
        return current.node === fn.node;
      });
    return (
      returns.length > 0 &&
      returns.every(
        (statement) =>
          statement.node.argument != null &&
          isDate(statement, statement.node.argument as DateExpression, false)
      )
    );
  };

  const fromYuga = (path: ASTPath<Node>, node: AstNode): boolean => {
    let current: AstNode = node;
    let called = false;
    for (;;) {
      called ||= current.type === "CallExpression";
      if (current.type === "CallExpression") {
        current = current.callee;
      } else if (
        current.type === "MemberExpression" ||
        current.type === "OptionalMemberExpression"
      ) {
        current = current.object;
      } else if (
        current.type === "TSNonNullExpression" ||
        current.type === "ParenthesizedExpression"
      ) {
        current = current.expression;
      } else {
        return (
          current.type === "Identifier" &&
          (isFactory(path, current.name) || (called && methods.has(current.name)))
        );
      }
    }
  };

  if (factories.size > 0) {
    root.find(j.CallExpression).forEach((path) => {
      const { callee, arguments: args } = path.node;
      const member = callee.type === "MemberExpression" && !callee.computed ? callee : undefined;
      const method = idName(member?.property);
      const rooted = member !== undefined && fromYuga(path, member.object);
      const onFactory = member?.object.type === "Identifier" && isFactory(path, member.object.name);
      const on = (code: string, message: string, link: string = diffs): void =>
        flag(path, code, message, link);

      if (method === "diff") {
        need("diff", path.node.loc?.start.line ?? 0);
      }
      // NOTE: A locale switched by a tag (a string, or a template) needs the locales built from Intl.
      if (
        method === "locale" &&
        (rooted || onFactory) &&
        (stringOf(args[0]) !== undefined || args[0]?.type === "TemplateLiteral")
      ) {
        need("locales", path.node.loc?.start.line ?? 0);
      }

      if (callee.type === "Identifier" && isFactory(path, callee.name)) {
        if (
          args.length > 1 &&
          (stringOf(args[1]) !== undefined || args[1]!.type === "ArrayExpression")
        ) {
          on(
            "parse-format",
            "a parsing format's literal text must match the input, Day.js skips separators."
          );
        }
        if (args[0]?.type === "BigIntLiteral") {
          on(
            "bigint",
            "a BigInt needs the inputs addon (yugajs/addons), without it the date is invalid (Day.js throws)."
          );
        }
      }
      if (onFactory) {
        const text = method === "duration" ? stringOf(args[0]) : undefined;
        if (text?.startsWith("-")) {
          on("duration-sign", 'duration("-P1D") is negative in yuga, Day.js ignores the sign.');
        }
        if (text !== undefined && !/^[-+]?P/i.test(text)) {
          on(
            "duration-invalid",
            'duration("text") that is not ISO 8601 is an invalid duration in yuga (isValid() is false, NaN), a zero duration in Day.js.'
          );
        }
        if (method === "updateLocale") {
          on(
            "update-locale",
            "updateLocale replaces the locale object instead of mutating it, names are lowercase."
          );
        }
      }
      // NOTE: `date.locale(name, object)` and `date.locale(object)` are gone, a locale of your own is
      // `yuga.define({ locales })` and its name. A chain from the factory is rewritten (the
      // definition goes before its statement), any other receiver may not be a date: it stays with a
      // TODO. The name of a single object is its `name`: a string in an inline object, `object.name`
      // for a `dayjs/locale/*` import (read as the runtime did), anything else can't be known.
      const sole = args.length === 1 && isObject(args[0]!);
      if (
        method === "locale" &&
        (sole || (args.length === 2 && !args[1]!.type.endsWith("Literal"))) &&
        !onFactory
      ) {
        const holder = statementOf(path);
        const list: Node[] | undefined = holder.parentPath?.value;
        const object = sole ? args[0]! : args[1]!;
        const message = sole
          ? "date.locale(object) is gone: register the locale with yuga.define({ locales: { name: object } }), then use date.locale(name)."
          : "date.locale(name, object) is gone: register the locale with yuga.define({ locales: { name: object } }), then use date.locale(name).";
        // NOTE: The name an object is registered under, a string literal of the inline object.
        let named: string | undefined;
        if (object.type === "ObjectExpression") {
          for (const property of object.properties) {
            if (
              (property.type === "Property" || property.type === "ObjectProperty") &&
              !property.computed &&
              (idName(property.key) ?? stringOf(property.key)) === "name"
            ) {
              named = stringOf(property.value);
              if (named !== undefined) {
                break;
              }
            }
          }
        }
        // NOTE: The definition goes before the statement, at the module level: it may not read what
        // the statement declares or a function around the call binds.
        const used = new Set<string>(
          j(j.arrayExpression(args))
            .find(j.Identifier)
            .nodes()
            .map((node) => node.name)
        );
        const declared = isVariableDeclaration(holder.node)
          ? holder.node.declarations.flatMap((d) =>
              d.type === "VariableDeclarator"
                ? j(j.variableDeclarator(d.id, null))
                    .find(j.Identifier)
                    .nodes()
                    .map((node) => node.name)
                : []
            )
          : [];
        let nested = false;
        for (let up: ASTPath<Node> | null = path.parent; up && up !== holder; up = up.parent) {
          if (/Function|Method/.test(up.node?.type ?? "")) nested = true;
        }
        const first = args[0]!;
        if (
          rooted &&
          !nested &&
          !declared.some((name) => used.has(name)) &&
          holder.parentPath?.parentPath?.node?.type === "Program" &&
          Array.isArray(list) &&
          (object.type === "ObjectExpression" || object.type === "Identifier") &&
          (!sole || object.type === "Identifier" || named !== undefined) &&
          first.type !== "SpreadElement" &&
          /^(ExpressionStatement|VariableDeclaration|ReturnStatement)$/.test(holder.node.type)
        ) {
          // NOTE: The key is the given name, the literal of the object's, or `object.name`.
          const nameOfObject = (): Expression =>
            named === undefined
              ? j.memberExpression(j.identifier(idName(object)!), j.identifier("name"))
              : j.stringLiteral(named);
          const key = sole ? nameOfObject() : first;
          let base: AstNode = member;
          while (base.type === "MemberExpression" || base.type === "CallExpression") {
            base = base.type === "MemberExpression" ? base.object : base.callee;
          }
          const definition = j.expressionStatement(
            j.callExpression(j.memberExpression(base, j.identifier("define")), [
              j.objectExpression([
                j.property(
                  "init",
                  j.identifier("locales"),
                  j.objectExpression([
                    Object.assign(j.property("init", key, object), {
                      computed: stringOf(key) === undefined,
                    }),
                  ])
                ),
              ]),
            ])
          );
          const held = holder.node.comments ?? [];
          definition.comments = held.filter((comment) => comment.leading);
          holder.node.comments = held.filter((comment) => !comment.leading);
          list.splice(list.indexOf(holder.node), 0, definition);
          if (sole) {
            args[0] = nameOfObject();
          } else {
            args.splice(1, 1);
          }
          need("locales", path.node.loc?.start.line ?? 0);
          changed = true;
          flagAt(definition, path.node.loc?.start.line, "locale-object", message, diffs);
        } else {
          on("locale-object", message);
        }
      }
      if (method === "offsetName") {
        need("zoneNames", path.node.loc?.start.line ?? 0);
        on(
          "offset-name",
          "offsetName() is the name in the instance's zone ('UTC' for UTC) and throws a RangeError when invalid."
        );
      }
      if (method === "longDateFormat") {
        on(
          "long-date-format",
          "longDateFormat of a non-localized token is undefined, Day.js throws."
        );
      }
      // NOTE: On a value known to be a date, so not `formData.add(name, "date")`.
      // NOTE: `d?.diff()` too, a date that may be missing is called that way.
      const dated =
        member ??
        (callee.type === "OptionalMemberExpression" && !callee.computed ? callee : undefined);
      const called = idName(dated?.property);
      if (dated !== undefined && isDate(path, dated.object as DateExpression)) {
        // NOTE: `add` and `subtract` count Day.js's unknown unit as milliseconds, `diff` too.
        const unit =
          called === "add" || called === "subtract" || called === "diff"
            ? stringOf(args[1])
            : undefined;
        if (unit !== undefined && /^(D|[Dd][Aa][Tt][Ee][Ss]?)$/.test(unit)) {
          on(
            "date-unit",
            `"${unit}" is ${unit === "D" ? "a day in" : "not a unit of"} ${called}()${unit === "D" ? "" : " in yugajs"}, Day.js counts it as milliseconds.`
          );
        }
        if (called === "format" && args.length > 0 && !chainHas(dated.object, "duration")) {
          const tokens = stringOf(args[0])?.replaceAll(/\[[^\]]*\]/g, "") ?? "";
          if (/Q/.test(tokens) && !usage.advancedFormat) {
            on(
              "format-quarter",
              "Q in a format is the quarter, Day.js without advancedFormat prints the letter Q."
            );
          }
          if (/Do/.test(tokens) && !usage.advancedFormat) {
            on(
              "format-ordinal",
              "Do is the ordinal day, Day.js without advancedFormat prints the day and the letter o."
            );
          } else if (/Do/.test(tokens) && usage.otherLocales) {
            on(
              "format-ordinal",
              "only English has ordinals: in other locales Do prints the day without one.",
              links.locale
            );
          }
        }
      }
      if (!rooted) {
        return;
      }
      if ((method === "add" || method === "subtract") && args[0]?.type === "CallExpression") {
        const inner = args[0].callee;
        if (
          (inner.type === "MemberExpression" && idName(inner.property) === "duration") ||
          (inner.type === "Identifier" && inner.name === "duration")
        ) {
          on(
            "add-duration",
            "add(duration) adds weeks and each part once, Day.js ignores weeks and adds the milliseconds again."
          );
        }
      }
      if (method === "tz" && args.length === 0 && member.object.type === "CallExpression") {
        on(
          "tz-name",
          "tz() without a zone is gone (timeZoneId is the zone's name), Day.js converts to the default zone: pass the zone."
        );
      }
      if (method === "toISOString" && args.length > 0) {
        on(
          "iso-string",
          "toISOString(true) keeps the instance's offset, Day.js ignores the argument."
        );
      }
      if (method === "format" && args.length > 0) {
        if (chainHas(member.object, "duration")) {
          on(
            "duration-format",
            "duration.format() prints 0 for a missing part, Day.js prints undefined."
          );
        } else {
          const tokens = stringOf(args[0])?.replaceAll(/\[[^\]]*\]/g, "") ?? "";
          if (/q/.test(tokens)) {
            on("format-q", "lowercase q in a format is the quarter, in Day.js it's milliseconds.");
          }
        }
      }
      if (
        (method === "isToday" || method === "isTomorrow" || method === "isYesterday") &&
        chainHas(member.object, "tz", "utc", "utcOffset")
      ) {
        on(
          "is-today-zone",
          "isToday() and its siblings compare with today in the instance's zone, not the system's."
        );
      }
    });

    root.find(j.MemberExpression).forEach((path) => {
      const { property, computed } = path.node;
      const name = idName(property);
      if (!computed && name !== undefined && /^\$(?:[A-Za-z]|utils|set|g)$/.test(name)) {
        flag(
          path,
          "internals",
          `${name} is a Day.js internal, yuga's fields are $e, $z, $l and $T.`,
          links.internals
        );
      }
    });
  }

  // Whether the file has Day.js's dates: from Day.js or through a local module.
  const hasDates = (): boolean =>
    dayjsLocal !== undefined || typeImports.size > 0 || wrapped.size > 0 || annotated.imported;

  // Fields are properties in yugajs. Not through a module an earlier run converted: its calls are
  // yugajs's already.
  if (hasDates()) {
    rewriteFields({
      j,
      root,
      isDate: (path, node) => isDate(path, node),
      isFactory,
      bindingOf,
      objectInput: usage.objectInput,
      ofYugajs,
      flag: (path, code, message) => flag(path, code, message, diffs),
      change: () => {
        changed = true;
      },
    });
  }

  // Dates written as text or JSON. Only where Day.js is imported: yugajs's own text stays.
  if (hasDates()) {
    // NOTE: A date may reach `JSON.stringify` through what can't be followed, the summary says so.
    const stringify = root
      .find(j.CallExpression, {
        callee: { object: { name: "JSON" }, property: { name: "stringify" } },
      })
      .paths()[0];
    if (stringify !== undefined && options.log) {
      const line = lineOf(stringify);
      appendFileSync(
        options.log,
        `${JSON.stringify({ file: file.path, line, code: jsonStringify })}\n`
      );
    }
    rewriteText({
      j,
      root,
      annotated,
      typescript: /\.[cm]?tsx?$/.test(file.path),
      isFactory,
      rooted: fromYuga,
      returnsDate,
      bindingOf,
      reassigned,
      flag: (path, code, message) => flag(path, code, message, diffs),
      zoneNames: (line) => need("zoneNames", line),
      change: () => {
        changed = true;
      },
    });
  }

  // NOTE: Whatever it is called on: a date is often a parameter, or cast.
  root.find(j.CallExpression).forEach((path) => {
    const { callee } = path.node;
    const name =
      callee.type === "MemberExpression" && !callee.computed ? idName(callee.property) : undefined;
    if (name !== undefined && Object.hasOwn(foreign, name)) {
      flag(
        path,
        "custom-plugin",
        `${name}() comes from a custom Day.js plugin another package extends (${foreign[name]}), yuga has no such method: port the plugin to an addon.`,
        links.plugins
      );
    }
  });

  // --- Where the factory escapes ---------------------------------------------------------------

  /**
   * `module.exports`, `module.exports.name` and `exports.name`.
   */
  const isCommonjsExport = (node: AstNode): boolean =>
    node.type === "MemberExpression" &&
    (idName(node.object) === "module"
      ? idName(node.property) === "exports"
      : idName(node.object) === "exports" || isCommonjsExport(node.object));
  /**
   * Whether the codemod follows the factory, or nothing is kept of it, where `path` reads it.
   */
  const isFollowed = (path: ASTPath<Node>): boolean => {
    let current = path;
    while (
      /^(TSAsExpression|TSSatisfiesExpression|TSNonNullExpression|TSTypeAssertion|ParenthesizedExpression)$/.test(
        current.parent.node.type
      )
    ) {
      current = current.parent;
    }
    const node: Node = current.node;
    const parent: AstNode = current.parent.node;
    switch (parent.type) {
      case "MemberExpression":
      case "OptionalMemberExpression":
      case "VariableDeclarator":
      case "BinaryExpression":
      case "UnaryExpression":
      case "ExpressionStatement":
      case "IfStatement":
        return true;
      case "CallExpression":
      case "OptionalCallExpression":
      case "NewExpression":
        return parent.callee === node;
      case "AssignmentExpression":
        return parent.left === node || isCommonjsExport(parent.left);
      case "ObjectProperty":
      case "Property": {
        const object = current.parent.parent;
        const holder: AstNode | undefined = object.parent?.node;
        return (
          object.node.type === "ObjectPattern" ||
          (holder?.type === "AssignmentExpression" && isCommonjsExport(holder.left))
        );
      }
      case "FunctionDeclaration":
      case "FunctionExpression":
      case "ArrowFunctionExpression":
        // NOTE: `() => dayjs` passes it on, a parameter of the name doesn't.
        return "body" in parent && parent.body !== node;
      case "AssignmentPattern":
        return parent.left === node;
      default:
        // NOTE: Exports are followed where they are imported, types keep nothing.
        return /^(Export|TS|Import|Class(Declaration|Expression)|RestElement)/.test(parent.type);
    }
  };
  for (const name of factories) {
    root
      .find(j.Identifier, { name })
      .filter((path) => {
        if (own.has(path.node) || !isReference(path)) {
          return false;
        }
        const scope = path.scope.lookup(name);
        // NOTE: The factory's new name isn't declared yet, a shadowing binding is.
        return name === root$
          ? !scope || scope === programScope
          : (bindings.get(name)?.has(scope) ?? false);
      })
      .forEach((path) => {
        if (!isFollowed(path)) {
          flag(path, "escape", notFollowed, diffs);
        }
      });
  }

  // --- 8. The yugajs imports ------------------------------------------------------------------

  const fallback = pluginImports[0]
    ? {
        path: pluginImports[0],
        commonjs: pluginImports[0].node.type !== "ImportDeclaration",
      }
    : undefined;
  const style = anchor ?? fallback;
  const commonjs = style?.commonjs ?? false;

  // Names the file already has, a wanted import that collides is aliased.
  const used = new Set(
    root
      .find(j.Identifier)
      .filter((path) => !own.has(path.node) && isReference(path))
      .nodes()
      .map((node) => node.name)
  );
  const aliases = new Map<string, string>();
  for (const [key, entry] of wanted) {
    let local = entry.name;
    while (used.has(local)) {
      local = `${local}Yuga`;
    }
    used.add(local);
    aliases.set(key, local);
    for (const node of entry.nodes) {
      node.name = local;
    }
  }

  const specifier = (imported: string, local: string, type = false): ImportSpecifier => {
    const node = j.importSpecifier(j.identifier(imported), j.identifier(local));
    return type ? Object.assign(node, { importKind: "type" }) : node;
  };
  const created: (ImportDeclaration | VariableDeclaration)[] = [];
  const topTypes = [...wanted.values()].filter((entry) => entry.module === "yugajs");
  // NOTE: A file that only keeps the type (the removed `dayjs.extend(…)` was its use of the factory)
  // imports the type only, an unused `yuga` trips `noUnusedLocals`.
  const value =
    needYuga &&
    existingYuga.size() === 0 &&
    (!topTypes.some(isModuleType) ||
      root
        .find(j.Identifier, { name: ns })
        .filter((path) => isReference(path))
        .size() > 0);
  const imported = (entries: { name: string }[], inline: boolean): ImportSpecifier[] =>
    entries.map((entry) => specifier(entry.name, aliases.get(`yugajs#${entry.name}`)!, inline));
  const addEsm = (): void => {
    const fromYugajs = topTypes.filter((entry) => !isModuleType(entry));
    const specifiers: ImportSpecifier[] = [];
    if (value) {
      specifiers.push(specifier("yuga", ns));
    }
    specifiers.push(...imported(topTypes.filter(isModuleType), value));
    if (specifiers.length > 0) {
      const declaration = j.importDeclaration(specifiers, j.stringLiteral(yugaSource));
      if (!value) {
        declaration.importKind = "type";
      }
      created.push(declaration);
    }
    if (fromYugajs.length > 0) {
      const declaration = j.importDeclaration(
        imported(fromYugajs, false),
        j.stringLiteral("yugajs")
      );
      declaration.importKind = "type";
      created.push(declaration);
    }
  };
  const requireOf = (
    module: string,
    name: string,
    local: string,
    kind: "var" | "let" | "const"
  ): VariableDeclaration =>
    j.variableDeclaration(kind, [
      j.variableDeclarator(
        j.identifier(local),
        j.memberExpression(
          j.callExpression(j.identifier("require"), [j.stringLiteral(module)]),
          j.identifier(name)
        )
      ),
    ]);
  if (commonjs) {
    if (value) {
      const declaration = requireOf(
        yugaSource,
        "yuga",
        ns,
        // NOTE: A CommonJS style is a `require` declarator, its parent declaration has a kind.
        style!.path.parent.node.kind
      );
      created.push(declaration);
      flagAt(
        declaration,
        anchor?.path.node.loc?.start.line,
        "esm-only",
        `${esmOnly}${needsBuild}`,
        esmOnlyLink
      );
    }
    for (const [source, list] of [
      [yugaSource, topTypes.filter(isModuleType)],
      ["yugajs", topTypes.filter((entry) => !isModuleType(entry))],
    ] as const) {
      if (list.length > 0) {
        created.push(
          j.importDeclaration(
            list.map((entry) => specifier(entry.name, aliases.get(`yugajs#${entry.name}`)!)),
            j.stringLiteral(source),
            "type"
          )
        );
      }
    }
  } else {
    addEsm();
  }
  // The Day.js imports: the type names with no yuga equivalent stay.
  const dayjsDeclarations: ASTPath<ImportDeclaration>[] = [];
  for (const path of dayjsImports) {
    const residual = (path.node.specifiers ?? []).filter((s) => {
      if (s.type !== "ImportSpecifier") {
        return false;
      }
      const local = idName(s.local)!;
      return types[idName(s.imported) ?? ""]
        ? typeRefsLeft(local, s) > 0
        : !replacedTypes.has(local);
    });
    // NOTE: A binding that is still referenced (a use that wasn't renamed) is never dropped.
    for (const spec of path.node.specifiers ?? []) {
      const local = idName(spec.local)!;
      if (
        (spec.type === "ImportDefaultSpecifier" || spec.type === "ImportNamespaceSpecifier") &&
        local !== ns &&
        root
          .find(j.Identifier, { name: local })
          .filter(
            (id) =>
              !own.has(id.node) &&
              id.parent.node !== spec &&
              isReference(id) &&
              id.scope.lookup(local) === programScope
          )
          .size() > 0
      ) {
        residual.push(spec);
        flag(
          path,
          "unresolved",
          `${local} is still used and was not migrated, check it by hand.`,
          diffs
        );
      }
    }
    if (residual.length > 0) {
      path.node.specifiers = residual;
      for (const s of residual) {
        // NOTE: A default or namespace binding was flagged above.
        if (s.type !== "ImportSpecifier") {
          continue;
        }
        const name = idName(s.imported);
        if (types[name ?? ""]) {
          flag(
            path,
            "unresolved",
            `${idName(s.local)} is still used and was not migrated, check it by hand.`,
            diffs
          );
        } else {
          flag(path, "type", `no yuga type for ${name}, see yuga.Yuga.`, diffs);
        }
      }
    } else {
      dayjsDeclarations.push(path);
    }
  }

  if (value && created[0] && isAbsoluteSpecifier(yugaSource)) {
    flagAt(
      created[0],
      anchor?.path.node.loc?.start.line,
      "module-path",
      `${yugaSource} is the module's absolute path, there is no relative one across drives: check it by hand.`
    );
  }
  const places: ASTPath<Node>[] = [...dayjsDeclarations, ...dayjsRequires];
  if (created.length > 0 || places.length > 0) {
    changed = true;
    const first = anchor?.path;
    if (first) {
      const statement = first.node.type === "VariableDeclarator" ? first.parent : first;
      // NOTE: A Day.js import that stays keeps its TODOs: a second run finds them there.
      const stays =
        first.node.type === "ImportDeclaration" && !dayjsDeclarations.includes(statement);
      const comments: Comments = statement.node.comments ?? [];
      const kept = stays ? comments.filter((comment) => comment.value.includes(TODO)) : [];
      if (created.length > 0) {
        created[0]!.comments = [
          ...comments.filter((comment) => !kept.includes(comment)),
          ...(created[0]!.comments ?? []),
        ];
        statement.node.comments = kept;
        statement.insertBefore(...created);
      }
    } else if (created.length > 0) {
      const program = root.find(j.Program).paths()[0]!;
      const body = program.node.body;
      const lastImport = body.findLastIndex((node) => node.type === "ImportDeclaration");
      body.splice(lastImport + 1, 0, ...created);
    }
  }
  for (const path of dayjsDeclarations) {
    removeStatement(path);
  }
  for (const path of dayjsRequires) {
    dropDeclarator(path);
  }

  if (deferred.length > 0) {
    const program = root.find(j.Program).paths()[0]!.node;
    const target: Node | undefined = created[0] ?? program.body[0];
    for (const [line, code, message, link] of deferred) {
      if (target) {
        flagAt(target, line, code, message, link);
      }
    }
  }

  return changed ? root.toSource({ quote: "double" }) : undefined;
}
