import { appendFileSync } from "node:fs";
import type { API, Collection, ASTPath, FileInfo, JSCodeshift } from "jscodeshift";
import { links, plugins, types } from "./mapping.ts";

/**
 * The jscodeshift transform: Day.js to yugajs.
 *
 * It rewrites the imports (ESM and `require`), the `extend` calls and the type names, drops the
 * locale files, and leaves `// TODO(yuga): …` where the behavior may differ. A file that doesn't
 * import Day.js is returned untouched (`undefined`).
 */
export const parser = "tsx";

// NOTE: Babel's AST through jscodeshift's builders is loosely typed (the nodes of the tsx parser are
// not the ones `ast-types` declares), so nodes are `any` in this file.
/* oxlint-disable typescript/no-explicit-any */
type Node = any;
type Path = ASTPath<any>;

const TODO = "TODO(yuga):";
const dayjsSource = /^dayjs(\/esm)?$/;
const pluginSource = /^dayjs\/(?:esm\/)?plugin\/([A-Za-z]+)(?:\.js)?$/;
const jsdocImport = /import\((['"])dayjs(?:\/esm)?\1\)\.\w+/;
const localeSource = /^dayjs\/(?:esm\/)?locale\/[\w-]+(?:\.js)?$/;

const replacedBy = (plugin: string): string => {
  const mapping = plugins[plugin];
  return mapping && mapping.kind === "addon"
    ? `import { ${mapping.name} } from "yugajs/addons/${mapping.path}" and install it with yuga.with()`
    : "yuga has it in core";
};

const importType = (name: string): string | undefined => {
  const type = types[name];
  return (
    type && (type.top ? `import("yugajs").${type.name}` : `import("yugajs").yuga.${type.name}`)
  );
};

const diffs = links.differences;

const isDayjsSource = (value: string): boolean =>
  dayjsSource.test(value) || pluginSource.test(value) || localeSource.test(value);

const replaceWith = (source: string): string => {
  const plugin = pluginSource.exec(source)?.[1];
  return plugin ? replacedBy(plugin) : 'use `import { yuga } from "yugajs"`, the API is the same';
};

interface Wanted {
  module: string;
  name: string;
  nodes: Node[];
}

export default function transform(
  file: FileInfo,
  api: API,
  options: { log?: string } = {}
): string | undefined {
  // NOTE: Cheap exit, most files in a codebase have nothing to do with Day.js.
  if (!file.source.includes("dayjs")) {
    return undefined;
  }

  // NOTE: `.ts` has legacy `<Foo>x` assertions, which `tsx` reads as JSX, so only `.tsx` and `.js` use it.
  const j: JSCodeshift = /\.[cm]?ts$/.test(file.path)
    ? api.jscodeshift.withParser("ts")
    : api.jscodeshift.withParser("tsx");
  const root = j(file.source);
  let changed = false;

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
  const statementOf = (path: Path): Path => {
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
    const comments: Node[] = target.comments ?? (target.comments = []);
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

  const flag = (path: Path, code: string, message: string, link?: string): void => {
    const statement = statementOf(path).node;
    flagAt(statement, path.node.loc?.start.line ?? statement.loc?.start.line, code, message, link);
  };

  /**
   * Removes a statement, its comments move to the next one (a license header stays).
   */
  const removeStatement = (path: Path): void => {
    const siblings: Node[] = path.parentPath.value;
    const next = siblings[path.name + 1];
    if (path.node.comments?.length && next) {
      next.comments = [...path.node.comments, ...(next.comments ?? [])];
    }
    path.prune();
    changed = true;
  };

  /**
   * `require("x")`, or `require("x").default`: the module's name.
   */
  const isRequire = (expression: Node): string | undefined => {
    const node =
      expression?.type === "MemberExpression" &&
      !expression.computed &&
      expression.property.name === "default"
        ? expression.object
        : expression;
    return requireCall(node);
  };
  const requireCall = (node: Node): string | undefined =>
    node?.type === "CallExpression" &&
    node.callee.type === "Identifier" &&
    node.callee.name === "require" &&
    node.arguments.length === 1 &&
    (node.arguments[0].type === "StringLiteral" || node.arguments[0].type === "Literal") &&
    typeof node.arguments[0].value === "string"
      ? node.arguments[0].value
      : undefined;

  const isDayjsExport = (path: Path): boolean =>
    path.node.source != null && isDayjsSource(String(path.node.source.value));
  const dynamicImports = (): Collection<Node> =>
    root
      .find(j.Node)
      .filter(
        (path) =>
          ((path.node as Node).type === "ImportExpression" ||
            ((path.node as Node).type === "CallExpression" &&
              (path.node as Node).callee.type === "Import")) &&
          typeof ((path.node as Node).source ?? (path.node as Node).arguments?.[0])?.value ===
            "string" &&
          isDayjsSource(((path.node as Node).source ?? (path.node as Node).arguments[0]).value)
      ) as Collection<Node>;
  const isDayjsImportType = (path: Path): boolean => {
    const argument = path.node.argument;
    const value = argument?.value ?? argument?.literal?.value;
    return typeof value === "string" && dayjsSource.test(value);
  };
  const isDayjsModule = (path: Path): boolean =>
    path.node.id.type !== "Identifier" && dayjsSource.test(String(path.node.id.value));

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
  let anchor: { path: Path; commonjs: boolean } | undefined;
  const pluginBindings = new Map<string, string>(); // local name -> plugin
  const namedTypes = new Map<string, string>(); // local name -> Day.js type name
  let dayjsImports: Path[] = [];
  let dayjsRequires: Path[] = [];
  let pluginImports: Path[] = [];
  let localeImports: Path[] = [];
  /**
   * `const dayjs = require("dayjs")` inside a function, rewritten where it is.
   */
  let nestedRequires: Path[] = [];
  const inFunction = (path: Path): boolean => {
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
    !jsdocImport.test(file.source)
  ) {
    return undefined;
  }

  const lineOf = (path: Path): number => path.node.loc?.start.line ?? 0;
  for (const path of dayjsImports) {
    for (const specifier of path.node.specifiers ?? []) {
      if (
        specifier.type === "ImportDefaultSpecifier" ||
        specifier.type === "ImportNamespaceSpecifier"
      ) {
        dayjsLocal ??= specifier.local.name;
        dayjsLocals.add(specifier.local.name);
      } else if (specifier.type === "ImportSpecifier") {
        namedTypes.set(specifier.local.name, specifier.imported.name);
      }
    }
  }
  for (const path of dayjsRequires) {
    dayjsLocal ??= path.node.id.name;
    dayjsLocals.add(path.node.id.name);
  }
  const findAnchor = (): { path: Path; commonjs: boolean } | undefined => {
    const first = [...dayjsImports, ...dayjsRequires].toSorted((a, b) => lineOf(a) - lineOf(b))[0];
    return first && { path: first, commonjs: dayjsRequires.includes(first) };
  };

  // --- 2. Names -------------------------------------------------------------------------------

  const existingYuga = root
    .find(j.ImportDeclaration, { source: { value: "yugajs" } })
    .find(j.ImportSpecifier)
    .filter((path) => path.node.imported.name === "yuga");
  const yugaTaken = root.find(j.Identifier, { name: "yuga" }).size() > 0;
  // `ns` is the local name of yuga in this file, `alias` is set when the import needs `yuga as ns`.
  let ns = "yuga";
  let alias = false;
  if (existingYuga.size() > 0) {
    ns = (existingYuga.paths()[0]!.node as Node).local.name;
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
  // NOTE: `with` makes a new factory, `base` is the root one it's made from.
  let needBase = false;
  const baseName = root.find(j.Identifier, { name: "base" }).size() > 0 ? "yugaBase" : "base";
  const wanted = new Map<string, Wanted>();
  const own = new Set<Node>();
  const want = (module: string, name: string): Node => {
    const key = `${module}#${name}`;
    const entry = wanted.get(key) ?? { module, name, nodes: [] };
    wanted.set(key, entry);
    const node = j.identifier(name);
    entry.nodes.push(node);
    own.add(node);
    return node;
  };
  const yugaId = (): Node => {
    needYuga = true;
    return j.identifier(ns);
  };

  // --- 3. Types -------------------------------------------------------------------------------

  const typeNode = (name: string): Node | undefined => {
    const type = types[name];
    if (!type) {
      return undefined;
    }
    return type.top
      ? want("yugajs", type.name)
      : j.tsQualifiedName(yugaId(), j.identifier(type.name));
  };

  // `import type { Dayjs, ConfigType } from "dayjs"` and `import { Duration } from "dayjs/plugin/duration"`.
  const typeImports = new Map<string, string>(namedTypes);
  for (const path of pluginImports) {
    if (path.node.type !== "ImportDeclaration") {
      continue;
    }
    for (const specifier of path.node.specifiers ?? []) {
      if (specifier.type === "ImportSpecifier" && types[specifier.imported.name]) {
        typeImports.set(specifier.local.name, specifier.imported.name);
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
      const parent = path.parent.node as Node;
      const type = types[typeImports.get(path.node.name)!];
      if (!type) {
        return;
      }
      if (
        ["TSExpressionWithTypeArguments", "TSInterfaceHeritage", "TSClassImplements"].includes(
          parent.type
        ) &&
        parent.expression === path.node
      ) {
        parent.expression = type.top
          ? want("yugajs", type.name)
          : j.memberExpression(yugaId(), j.identifier(type.name));
      } else if (
        parent.type === "ExportSpecifier" &&
        parent.local === path.node &&
        type.top &&
        !path.parent.parent.node.source
      ) {
        path.parent.replace(
          j.exportSpecifier.from({
            local: want("yugajs", type.name),
            exported: j.identifier(parent.exported.name),
          })
        );
      } else {
        return;
      }
      replacedTypes.add(path.node.name);
      changed = true;
    });
  if (dayjsLocal !== undefined) {
    const qualified = (path: Path): void => {
      const { left, right } = path.node;
      if (left.type !== "Identifier" || !dayjsLocals.has(left.name)) {
        return;
      }
      const replacement = typeNode(right.name);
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
          `no yuga type for ${dayjsLocal}.${right.name}, see yuga.Yuga.`,
          links.differences
        );
      }
    };
    root.find(j.TSQualifiedName).forEach(qualified);
  }

  // --- 4. Rename `dayjs` to `yuga` ------------------------------------------------------------

  const esmOnly = "yugajs is ESM only: require() needs Node 22.12+, or use import.";
  const esmOnlyLink = "https://yuga.igan.dev/start/install/#requirements";
  const isReference = (path: Path): boolean => {
    const parent = path.parent.node;
    const node = path.node;
    switch (parent.type) {
      case "MemberExpression":
      case "OptionalMemberExpression":
        return parent.object === node || parent.computed;
      case "ObjectProperty":
      case "Property":
      case "ObjectMethod":
      case "ClassProperty":
      case "ClassMethod":
      case "ClassPrivateProperty":
      case "TSPropertySignature":
      case "TSMethodSignature":
        return parent.value === node || (parent.key === node && parent.computed === true);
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
  const unwrapDefault = (name: string, declaring: unknown): void => {
    root
      .find(j.MemberExpression, { object: { type: "Identifier", name }, computed: false } as Node)
      .filter(
        (path) =>
          (path.node as Node).property.name === "default" && path.scope.lookup(name) === declaring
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
    const local: string = path.node.id.name;
    const declaring = path.scope.lookup(local);
    const inner = yugaTaken ? local : "yuga";
    unwrapDefault(local, declaring);
    if (inner !== local) {
      root.find(j.Identifier, { name: local }).forEach((reference) => {
        if (isReference(reference) && reference.scope.lookup(local) === declaring) {
          const parent = reference.parent.node;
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
      j.callExpression(j.identifier("require"), [j.stringLiteral("yugajs")]),
      j.identifier("yuga")
    );
    flag(path, "esm-only", esmOnly, esmOnlyLink);
    changed = true;
  }

  // Type positions: `import("dayjs").Dayjs`, in TypeScript and in JSDoc, and `declare module "dayjs"`.
  root
    .find(j.TSImportType)
    .filter(isDayjsImportType)
    .forEach((path) => {
      const { qualifier, argument } = path.node as Node;
      const type = qualifier?.type === "Identifier" ? types[qualifier.name] : undefined;
      if (!type) {
        flag(path, "type", `no yuga type for this import("dayjs") type, see yuga.Yuga.`, diffs);
        return;
      }
      if (argument.type === "TSLiteralType") {
        argument.literal = j.stringLiteral("yugajs");
      } else {
        (path.node as Node).argument = j.stringLiteral("yugajs");
      }
      (path.node as Node).qualifier = type.top
        ? j.identifier(type.name)
        : j.tsQualifiedName(j.identifier("yuga"), j.identifier(type.name));
      changed = true;
    });
  // NOTE: Recast reprints a comment only when it is a new one.
  root.find(j.Node).forEach((path) => {
    const node = path.node as Node;
    if (!node.comments?.some((c: Node) => jsdocImport.test(c.value))) {
      return;
    }
    node.comments = node.comments.map((comment: Node) => {
      const value: string = comment.value.replaceAll(
        new RegExp(jsdocImport.source, "g"),
        (match: string) => importType(/\.(\w+)$/.exec(match)![1]!) ?? match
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
        'augment yuga instead: declare module "yugajs" { namespace yuga { interface Yuga { … } } }.',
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
      const parent = path.parent.node;
      if ((parent.type === "ObjectProperty" || parent.type === "Property") && parent.shorthand) {
        parent.shorthand = false;
      } else if (parent.type === "ExportSpecifier") {
        // NOTE: `export { dayjs }` keeps exporting `dayjs`: `export { yuga as dayjs }`.
        path.parent.replace(
          j.exportSpecifier.from({
            local: j.identifier(ns),
            exported: j.identifier(parent.exported.name),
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

  // The business-days plugins of Day.js (`dayjs-business-days2`) call it `prevBusinessDay`, yuga's
  // `previousBusinessDay` matches the recurrence plugin's `previous`.
  root
    .find(j.MemberExpression, { property: { name: "prevBusinessDay" }, computed: false } as Node)
    .forEach((path) => {
      path.node.property = j.identifier("previousBusinessDay");
      changed = true;
    });

  // `dayjs.isDayjs` is `yuga.isYuga`.
  if (root$ !== undefined) {
    root
      .find(j.MemberExpression, { property: { name: "isDayjs" }, computed: false } as Node)
      .forEach((path) => {
        if (path.node.object.type === "Identifier" && path.node.object.name === root$) {
          path.node.property = j.identifier("isYuga");
          changed = true;
        }
      });
  }

  // --- 5. Plugins -----------------------------------------------------------------------------

  const importName = (path: Path): string => String(path.node.source.value);
  for (const path of pluginImports) {
    if (path.node.type === "ImportDeclaration") {
      const plugin = pluginSource.exec(importName(path))?.[1];
      const local = path.node.specifiers?.find((s: Node) => s.type === "ImportDefaultSpecifier");
      if (plugin && local) {
        pluginBindings.set(local.local.name, plugin);
      }
    } else if (path.node.type === "VariableDeclarator") {
      const plugin = pluginSource.exec(isRequire(path.node.init)!)?.[1];
      if (plugin && path.node.id.type === "Identifier") {
        pluginBindings.set(path.node.id.name, plugin);
      }
    }
  }

  /**
   * `dayjs.extend(a).extend(b, options)` as `[[a], [b, options]]`, or `undefined` if it isn't one.
   */
  const extendChain = (expression: Node): Node[][] | undefined => {
    const calls: Node[][] = [];
    let current = expression;
    while (
      current?.type === "CallExpression" &&
      current.callee.type === "MemberExpression" &&
      !current.callee.computed &&
      current.callee.property.name === "extend"
    ) {
      calls.unshift(current.arguments);
      current = current.callee.object;
    }
    return current?.type === "Identifier" && current.name === root$ && calls.length > 0
      ? calls
      : undefined;
  };

  /**
   * `base.with(a, b).with(c, config)`: the addons in order, one `with` for each run of addons with
   * no config, and one for each with a config.
   */
  const chainOf = (addons: Node[][]): Node => {
    needYuga = true;
    needBase = true;
    let expression: Node = j.identifier(baseName);
    let run: Node[] = [];
    const flushRun = (): void => {
      if (run.length > 0) {
        expression = j.callExpression(j.memberExpression(expression, j.identifier("with")), run);
        run = [];
      }
    };
    for (const args of addons) {
      if (args.length > 1) {
        flushRun();
        run = args;
        flushRun();
      } else {
        run.push(...args);
      }
    }
    flushRun();
    return expression;
  };

  /**
   * Notes with no statement left to hold them: they go to the yugajs import.
   */
  const deferred: [number | undefined, string, string, string][] = [];
  const handleBody = (path: Path): void => {
    const body: Node[] = path.node.body;
    const out: Node[] = [];
    // NOTE: Every run of the body is one factory, declared where the first run was: `with` returns a
    // new factory, so the addons of a later run join it.
    let addons: Node[][] = [];
    let declaration: Node | undefined;
    let notes: [number | undefined, string, string, string][] = [];
    const seen = new Set<string>();
    let inRun = false;
    let carried: Node[] = [];
    // NOTE: What a removed run leaves for the statement after it: its comments (never directives,
    // they were about the removed line) and the notes of dropped configs.
    let orphans: [number | undefined, string, string, string][] = [];
    const pending: { index: number; orphans: typeof orphans }[] = [];
    const settle = (): void => {
      inRun = false;
      if (orphans.length > 0) {
        pending.push({ index: out.length, orphans });
        orphans = [];
      }
    };
    const declare = (line: number | undefined): void => {
      if (declaration) {
        return;
      }
      const program = path.node.type === "Program";
      const top = program && !findAnchor()?.commonjs;
      declaration = j.variableDeclaration("const", [
        j.variableDeclarator(j.identifier(ns), j.identifier(baseName)),
      ]);
      const statement: Node = top ? j.exportNamedDeclaration(declaration) : declaration;
      statement.comments = carried.length > 0 ? carried : undefined;
      carried = [];
      out.push(statement);
      if (!program) {
        flagAt(
          statement,
          line,
          "with-scope",
          "`with` makes a new factory, this one is local to the block: install the addons at the top of the module.",
          links.plugins
        );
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
      if (!inRun) {
        seen.clear();
        inRun = true;
      }
      changed = true;
      // NOTE: A statement's comments go with what it becomes, and are dropped with it when it's
      // removed (a core plugin). Directives included: they're about their own line.
      let mine: Node[] | undefined = (statement.comments ?? []).filter(
        (c: Node) => !c.value.includes(TODO)
      );
      const takeOwn = (): Node[] => {
        const taken = mine ?? [];
        mine = undefined;
        return taken;
      };
      const line: number | undefined = statement.loc?.start.line;
      for (const args of calls) {
        const [argument, config] = args;
        const inline = isRequire(argument);
        const binding =
          argument?.type === "Identifier"
            ? pluginBindings.get(argument.name)
            : inline === undefined
              ? undefined
              : pluginSource.exec(inline)?.[1];
        const mapping = binding ? plugins[binding] : undefined;
        if (mapping?.kind === "core") {
          if (config) {
            orphans.push([
              line,
              "plugin-config",
              `the config of ${binding} was dropped, it's in yuga's core: check it by hand.`,
              links.plugins,
            ]);
          }
          continue;
        }
        if (mapping && mapping.kind === "addon") {
          if (seen.has(mapping.path)) {
            continue;
          }
          seen.add(mapping.path);
          carried.push(...takeOwn());
          declare(line);
          addons.push([
            want(`yugajs/addons/${mapping.path}`, mapping.name),
            ...(config ? [config] : []),
          ]);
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
        // An unsupported or custom plugin: kept as is, in its place in the order.
        carried.push(...takeOwn());
        declare(line);
        addons.push(args);
        if (binding) {
          notes.push([
            line,
            "plugin-unsupported",
            `dayjs/plugin/${binding} has no yuga equivalent.`,
            links.plugins,
          ]);
        } else {
          notes.push([
            line,
            "extend-custom",
            "a custom Day.js plugin reaches into Day.js's internals ($d, $utils), port it to a yuga addon (`defineAddon`, see yuga.$).",
            links.internals,
          ]);
        }
      }
    }
    settle();
    if (declaration) {
      declaration.declarations[0].init = chainOf(addons);
      const statement: Node = out.find(
        (node) => node === declaration || node.declaration === declaration
      )!;
      if (carried.length > 0) {
        statement.comments = [...(statement.comments ?? []), ...carried];
      }
      for (const [line, code, message, link] of notes) {
        flagAt(statement, line, code, message, link);
      }
    }
    for (const { index, orphans: dropped } of pending) {
      // NOTE: In the program the statement before is likely an import that is removed too.
      const target: Node | undefined =
        out[index] ?? (path.node.type === "Program" ? undefined : out[index - 1]);
      for (const [line, code, message, link] of dropped) {
        if (target) {
          flagAt(target, line, code, message, link);
        } else {
          deferred.push([line, code, message, link]);
        }
      }
    }
    path.node.body = out;
  };

  if (root$ !== undefined) {
    const containers: Path[] = [];
    root.find(j.Program).forEach((path) => containers.push(path));
    root.find(j.BlockStatement).forEach((path) => containers.push(path));
    for (const path of containers) {
      if (
        (path.node.body as Node[]).some(
          (s) => s.type === "ExpressionStatement" && extendChain(s.expression)
        )
      ) {
        handleBody(path);
      }
    }
  }

  // --- 6. Remove what is done: plugin imports, locale files -------------------------------------

  collect();
  anchor = findAnchor();

  const references = (local: string, except: Node): number =>
    root
      .find(j.Identifier, { name: local })
      .filter((path) => {
        const parent = path.parent.node;
        return (
          !own.has(path.node) && parent !== except && path.node !== except.id && isReference(path)
        );
      })
      .size();

  const dropDeclarator = (path: Path): void => {
    const declaration = path.parent;
    if (declaration.node.declarations.length === 1) {
      removeStatement(declaration);
    } else {
      path.prune();
      changed = true;
    }
  };

  for (const path of pluginImports) {
    const isImport = path.node.type === "ImportDeclaration";
    const source = isImport ? importName(path) : isRequire(path.node.init)!;
    if (localeSource.test(source)) {
      const local: string | undefined = isImport
        ? path.node.specifiers?.[0]?.local.name
        : path.node.id.name;
      if (local && references(local, isImport ? path.node.specifiers[0] : path.node) > 0) {
        flag(
          path,
          "locale-object",
          "a locale object: register it with yuga.locale(name, object), locales from Intl need no file.",
          links.locale
        );
      } else if (isImport) {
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
    if (isImport) {
      const specifiers: Node[] = path.node.specifiers ?? [];
      const removable = specifiers.every((specifier) =>
        specifier.type === "ImportDefaultSpecifier"
          ? references(specifier.local.name, specifier) === 0
          : specifier.type === "ImportSpecifier" &&
            types[specifier.imported.name] !== undefined &&
            typeRefsLeft(specifier.local.name, specifier) === 0
      );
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
    } else if (references(path.node.id.name, path.node) === 0) {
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

  for (const path of localeImports) {
    const specifiers: Node[] = path.node.specifiers ?? [];
    if (specifiers.length === 0) {
      removeStatement(path);
    } else if (references(specifiers[0].local.name, specifiers[0]) === 0) {
      removeStatement(path);
    } else {
      flag(
        path,
        "locale-object",
        "a locale object: register it with yuga.locale(name, object), locales from Intl need no file.",
        links.locale
      );
    }
  }

  root.find(j.ExpressionStatement).forEach((path) => {
    const source = isRequire(path.node.expression);
    if (source !== undefined && localeSource.test(source)) {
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
      const specifiers: Node[] = path.node.specifiers ?? [];
      if (
        dayjsSource.test(source) &&
        specifiers.length > 0 &&
        specifiers.every((s) => s.type === "ExportSpecifier" && s.local.name === "default")
      ) {
        path.node.source = j.stringLiteral("yugajs");
        path.node.specifiers = specifiers.map((s) =>
          j.exportSpecifier.from({
            local: j.identifier("yuga"),
            exported: j.identifier(s.exported.name),
          })
        );
        changed = true;
      } else {
        flag(path, "reexport", `${source} is re-exported, ${replaceWith(source)}.`, links.plugins);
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
    const node = path.node as Node;
    const source: string = (node.source ?? node.arguments[0]).value;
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
  const fromYuga = (node: Node): boolean => {
    let current = node;
    for (;;) {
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
        return current.type === "Identifier" && current.name === root$;
      }
    }
  };
  /**
   * Whether `.name` is somewhere in the chain.
   */
  const chainHas = (node: Node, ...names: string[]): boolean => {
    let current = node;
    while (current) {
      if (current.type === "MemberExpression" && names.includes(current.property.name)) {
        return true;
      }
      current = current.callee ?? current.object;
    }
    return false;
  };
  const isString = (node: Node | undefined): boolean =>
    node?.type === "StringLiteral" || (node?.type === "Literal" && typeof node.value === "string");

  if (root$ !== undefined) {
    root.find(j.CallExpression).forEach((path) => {
      const { callee, arguments: args } = path.node as Node;
      const isMember = callee.type === "MemberExpression" && !callee.computed;
      const method: string | undefined = isMember ? callee.property.name : undefined;
      const rooted = isMember && fromYuga(callee.object);
      const on = (code: string, message: string, link = diffs): void =>
        flag(path, code, message, link);

      if (callee.type === "Identifier" && callee.name === root$) {
        if (args.length > 1 && (isString(args[1]) || args[1].type === "ArrayExpression")) {
          on(
            "parse-format",
            "a parsing format's literal text must match the input, Day.js skips separators."
          );
        }
        if (args[0]?.type === "BigIntLiteral") {
          on(
            "bigint",
            "a BigInt needs yugajs/addons/big-int-support, without it the date is invalid (Day.js throws)."
          );
        }
      }
      if (isMember && callee.object.type === "Identifier" && callee.object.name === root$) {
        if (method === "duration" && isString(args[0]) && String(args[0].value).startsWith("-")) {
          on("duration-sign", 'duration("-P1D") is negative in yuga, Day.js ignores the sign.');
        }
        if (method === "updateLocale") {
          on(
            "update-locale",
            "updateLocale replaces the locale object instead of mutating it, names are lowercase."
          );
        }
      }
      if (
        isMember &&
        method === "setDefault" &&
        callee.object.type === "MemberExpression" &&
        callee.object.property.name === "tz" &&
        fromYuga(callee.object)
      ) {
        on(
          "tz-default",
          "tz.setDefault(zone) is the zone of every new instance, not only of yuga.tz."
        );
      }
      if (method === "offsetName") {
        on(
          "offset-name",
          "offsetName() is the name in the instance's zone ('UTC' for UTC) and throws a RangeError when invalid."
        );
      }
      if (method === "weeks" || method === "isoWeeks") {
        on(
          "weeks-plural",
          "weeks() and isoWeeks() (plural-get-set) are the ISO week, Day.js's weeks() is the locale's."
        );
      }
      if (method === "longDateFormat") {
        on(
          "long-date-format",
          "longDateFormat of a non-localized token is undefined, Day.js throws."
        );
      }
      if (!rooted) {
        return;
      }
      if ((method === "add" || method === "subtract") && args[0]?.type === "CallExpression") {
        const inner = args[0].callee;
        if (
          (inner.type === "MemberExpression" && inner.property.name === "duration") ||
          (inner.type === "Identifier" && inner.name === "duration")
        ) {
          on(
            "add-duration",
            "add(duration) adds weeks and each part once, Day.js ignores weeks and adds the milliseconds again."
          );
        }
      }
      if (method === "toString" && args.length === 0) {
        on(
          "to-string",
          "toString() is the local string in the instance's zone, Day.js's is toUTCString()."
        );
      }
      if (method === "toISOString" && args.length > 0) {
        on(
          "iso-string",
          "toISOString(true) keeps the instance's offset, Day.js ignores the argument."
        );
      }
      if (method === "format" && args.length > 0) {
        if (chainHas(callee.object, "duration")) {
          on(
            "duration-format",
            "duration.format() prints 0 for a missing part, Day.js prints undefined."
          );
        } else if (
          isString(args[0]) &&
          /q/.test(String(args[0].value).replaceAll(/\[[^\]]*\]/g, ""))
        ) {
          on("format-q", "lowercase q in a format is the quarter, in Day.js it's milliseconds.");
        }
      }
      if (
        (method === "isToday" || method === "isTomorrow" || method === "isYesterday") &&
        chainHas(callee.object, "tz", "utc", "utcOffset")
      ) {
        on(
          "is-today-zone",
          "isToday() and its siblings compare with today in the instance's zone, not the system's."
        );
      }
    });

    root.find(j.MemberExpression).forEach((path) => {
      const { property, computed } = path.node as Node;
      if (!computed && /^\$(?:[A-Za-z]|utils|set|g)$/.test(property.name)) {
        flag(
          path,
          "internals",
          `${property.name} is a Day.js internal, yuga's fields are $e, $z, $l and $T.`,
          links.internals
        );
      }
    });
  }

  // --- 8. The yugajs imports ------------------------------------------------------------------

  const fallback = pluginImports[0]
    ? { path: pluginImports[0], commonjs: pluginImports[0].node.type !== "ImportDeclaration" }
    : undefined;
  const style = anchor ?? fallback;
  const commonjs = style?.commonjs ?? false;

  // Names the file already has, a wanted import that collides is aliased.
  const used = new Set(
    root
      .find(j.Identifier)
      .filter((path) => !own.has(path.node) && isReference(path))
      .nodes()
      .map((node: Node) => node.name)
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

  const specifier = (imported: string, local: string, type = false): Node => {
    const node: Node = j.importSpecifier(j.identifier(imported), j.identifier(local));
    if (type) {
      node.importKind = "type";
    }
    return node;
  };
  const created: Node[] = [];
  const value = needYuga && existingYuga.size() === 0;
  if (needBase && existingYuga.size() > 0) {
    // NOTE: The `yuga` the file imports already is the root factory the new `yuga` is made from.
    existingYuga.forEach((path) => {
      path.node.local = j.identifier(baseName);
    });
  }
  const topTypes = [...wanted.values()].filter((entry) => entry.module === "yugajs");
  const addEsm = (): void => {
    const specifiers: Node[] = [];
    if (value) {
      specifiers.push(specifier("yuga", needBase ? baseName : ns));
    }
    for (const entry of topTypes) {
      specifiers.push(specifier(entry.name, aliases.get(`yugajs#${entry.name}`)!, value));
    }
    if (specifiers.length > 0) {
      const declaration = j.importDeclaration(specifiers, j.stringLiteral("yugajs"));
      if (!value) {
        declaration.importKind = "type";
      }
      created.push(declaration);
    }
  };
  const requireOf = (module: string, name: string, local: string, kind = "const"): Node =>
    j.variableDeclaration(kind as "const", [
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
        "yugajs",
        "yuga",
        needBase ? baseName : ns,
        (anchor?.path.parent.node as Node | undefined)?.kind ?? "const"
      );
      created.push(declaration);
      flagAt(declaration, anchor?.path.node.loc?.start.line, "esm-only", esmOnly, esmOnlyLink);
    }
    if (topTypes.length > 0) {
      created.push(
        j.importDeclaration(
          topTypes.map((entry) => specifier(entry.name, aliases.get(`yugajs#${entry.name}`)!)),
          j.stringLiteral("yugajs"),
          "type"
        )
      );
    }
  } else {
    addEsm();
  }
  for (const [key, entry] of wanted) {
    if (entry.module === "yugajs") {
      continue;
    }
    const local = aliases.get(key)!;
    created.push(
      commonjs
        ? requireOf(entry.module, entry.name, local)
        : j.importDeclaration([specifier(entry.name, local)], j.stringLiteral(entry.module))
    );
  }

  // The Day.js imports: the type names with no yuga equivalent stay.
  const dayjsDeclarations: Path[] = [];
  for (const path of dayjsImports) {
    const residual = (path.node.specifiers ?? []).filter(
      (s: Node) =>
        s.type === "ImportSpecifier" &&
        (types[s.imported.name]
          ? typeRefsLeft(s.local.name, s) > 0
          : !replacedTypes.has(s.local.name))
    );
    // NOTE: A binding that is still referenced (a use that wasn't renamed) is never dropped.
    for (const spec of path.node.specifiers ?? []) {
      if (
        (spec.type === "ImportDefaultSpecifier" || spec.type === "ImportNamespaceSpecifier") &&
        spec.local.name !== ns &&
        root
          .find(j.Identifier, { name: spec.local.name })
          .filter(
            (id) =>
              !own.has(id.node) &&
              id.parent.node !== spec &&
              isReference(id) &&
              id.scope.lookup(spec.local.name) === programScope
          )
          .size() > 0
      ) {
        residual.push(spec);
        flag(
          path,
          "unresolved",
          `${spec.local.name} is still used and was not migrated, check it by hand.`,
          diffs
        );
      }
    }
    if (residual.length > 0) {
      path.node.specifiers = residual;
      for (const s of residual) {
        if (types[s.imported.name]) {
          flag(
            path,
            "unresolved",
            `${s.local.name} is still used and was not migrated, check it by hand.`,
            diffs
          );
        } else {
          flag(path, "type", `no yuga type for ${s.imported.name}, see yuga.Yuga.`, diffs);
        }
      }
    } else {
      dayjsDeclarations.push(path);
    }
  }

  const places: Path[] = [...dayjsDeclarations, ...dayjsRequires];
  if (created.length > 0 || places.length > 0) {
    changed = true;
    const first = anchor?.path;
    if (first) {
      const statement = first.node.type === "VariableDeclarator" ? first.parent : first;
      const comments = statement.node.comments;
      if (created.length > 0) {
        created[0].comments = [...(comments ?? []), ...(created[0].comments ?? [])];
        statement.node.comments = undefined;
        statement.insertBefore(...created);
      }
    } else if (created.length > 0) {
      const program = root.find(j.Program).paths()[0]!;
      const body: Node[] = program.node.body;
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
    const program = root.find(j.Program).paths()[0]!.node as Node;
    const target: Node | undefined = created[0] ?? program.body[0];
    for (const [line, code, message, link] of deferred) {
      if (target) {
        flagAt(target, line, code, message, link);
      }
    }
  }

  return changed ? root.toSource({ quote: "double" }) : undefined;
}
