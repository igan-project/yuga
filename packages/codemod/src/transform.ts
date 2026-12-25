import { appendFileSync } from "node:fs";
import type { API, Collection, ASTPath, FileInfo, JSCodeshift } from "jscodeshift";
import { links, plugins, types } from "./mapping.ts";
import { isAbsoluteSpecifier, specifierOf, type Install } from "./module.ts";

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

interface Wanted {
  module: string;
  name: string;
  nodes: Node[];
}

export default function transform(
  file: FileInfo,
  api: API,
  options: { log?: string; module?: string; collect?: Install[] } = {}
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
  // NOTE: Where the file imports `yuga` from: the configured module, or yugajs when there is none.
  const yugaSource =
    options.module === undefined ? "yugajs" : specifierOf(file.path, options.module);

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

  // NOTE: The namespace of the types (`yuga.Parsable`): the factory with no module, where it is also
  // the type namespace, else yugajs's, a configured module's `yuga` is a value only.
  const namespaceId = (): Node => (yugaSource === "yugajs" ? yugaId() : want("yugajs", "yuga"));

  // --- 3. Types -------------------------------------------------------------------------------

  const typeNode = (name: string): Node | undefined => {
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
          : j.memberExpression(namespaceId(), j.identifier(type.name));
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
  const unwrapDefault = (name: string, declaring: typeof programScope): void => {
    root
      .find(j.MemberExpression, {
        object: { type: "Identifier", name },
        computed: false,
      } as Node)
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
      j.callExpression(j.identifier("require"), [j.stringLiteral(yugaSource)]),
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
      const source = type.top ? yugaSource : "yugajs";
      if (argument.type === "TSLiteralType") {
        argument.literal = j.stringLiteral(source);
      } else {
        (path.node as Node).argument = j.stringLiteral(source);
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
    .find(j.MemberExpression, {
      property: { name: "prevBusinessDay" },
      computed: false,
    } as Node)
    .forEach((path) => {
      path.node.property = j.identifier("previousBusinessDay");
      changed = true;
    });

  // `dayjs.isDayjs` is `yuga.isYuga`.
  if (root$ !== undefined) {
    root
      .find(j.MemberExpression, {
        property: { name: "isDayjs" },
        computed: false,
      } as Node)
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
   * Notes with no statement left to hold them: they go to the yugajs import.
   */
  type Note = [number | undefined, string, string, string];
  const deferred: Note[] = [];
  const printed = (node: Node): string => j(node).toSource({ quote: "double" });
  const squeezed = (node: Node): string => printed(node).replaceAll(/\s+/g, " ");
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
   * Moves what an `extend` chain installs to the module (`options.collect`), the notes about it are
   * pushed to `notes`.
   */
  const consume = (calls: Node[][], line: number, conditional: boolean, notes: Note[]): void => {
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
      const given = config ? ` with the config \`${squeezed(config).slice(0, 60)}\`` : "";
      if (binding) {
        install({ skipped: `dayjs/plugin/${binding}${given}` });
        notes.push([
          line,
          "plugin-unsupported",
          `dayjs/plugin/${binding} has no yuga equivalent.`,
          links.plugins,
        ]);
      } else {
        install({
          skipped: `the plugin \`${squeezed(argument).slice(0, 60)}\`${given}`,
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

  const handleBody = (path: Path): void => {
    const key = path.node.type === "SwitchCase" ? "consequent" : "body";
    const body: Node[] = path.node[key];
    const out: Node[] = [];
    const conditional = path.node.type !== "Program";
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
      consume(calls, statement.loc.start.line, conditional, orphans);
    }
    settle();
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
    path.node[key] = out;
  };

  if (root$ !== undefined) {
    const containers: Path[] = [];
    for (const type of [
      j.Program,
      j.BlockStatement,
      j.StaticBlock,
      j.TSModuleBlock,
      j.SwitchCase,
    ]) {
      root.find(type as typeof j.BlockStatement).forEach((path) => containers.push(path));
    }
    for (const path of containers) {
      const list: Node[] = path.node.type === "SwitchCase" ? path.node.consequent : path.node.body;
      if (list.some((s) => s.type === "ExpressionStatement" && extendChain(s.expression))) {
        handleBody(path);
      }
    }
    // NOTE: `if (x) dayjs.extend(p);` (no block): the statement becomes an empty block, with the notes.
    root
      .find(j.ExpressionStatement)
      .filter((path) => !bodies.has(path.parent.node.type) && !!extendChain(path.node.expression))
      .forEach((path) => {
        const statement = path.node as Node;
        const notes: Note[] = [];
        consume(extendChain(statement.expression)!, statement.loc.start.line, true, notes);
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
      need("locales", path.node.loc?.start.line ?? 0);
      const local: string | undefined = isImport
        ? path.node.specifiers?.[0]?.local.name
        : path.node.id.name;
      if (local && references(local, isImport ? path.node.specifiers[0] : path.node) > 0) {
        flag(
          path,
          "locale-object",
          "a locale object: register it with yuga.define({ locales: { name: object } }), locales from Intl need no file.",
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
    need("locales", path.node.loc?.start.line ?? 0);
    const specifiers: Node[] = path.node.specifiers ?? [];
    if (specifiers.length === 0) {
      removeStatement(path);
    } else if (references(specifiers[0].local.name, specifiers[0]) === 0) {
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
    const first: Node | undefined = (path.node.specifiers ?? [])[0];
    if (first?.type === "ImportDefaultSpecifier" && first.local?.name) {
      localeObjects.add(first.local.name);
    }
  }
  root.find(j.VariableDeclarator).forEach((path) => {
    const source = isRequire(path.node.init);
    if (source !== undefined && localeSource.test(source) && path.node.id.type === "Identifier") {
      localeObjects.add(path.node.id.name);
    }
  });
  const isObject = (node: Node): boolean =>
    node.type === "ObjectExpression" ||
    (node.type === "Identifier" && localeObjects.has(node.name));

  // The setters of Day.js's global state are factory methods in yuga: they return a new factory
  // (`yuga.locale("fr")`, `yuga.tz.default(zone)`), and a statement that drops it does nothing.
  // The registration of a locale object is `yuga.define`.
  if (root$ !== undefined) {
    const names = new Set<string>(
      root
        .find(j.Identifier)
        .nodes()
        .map((node: Node) => node.name)
    );
    const fresh = (base: string): string => {
      let name = base;
      for (let at = 2; names.has(name); at++) name = `${base}${at}`;
      names.add(name);
      return name;
    };
    const isStr = (node: Node): boolean => node.type === "StringLiteral";
    // The text of a tag written as a string, `undefined` for anything else (or a text that is not
    // a tag, it can't be a module path).
    const literalTag = (node: Node | undefined): string | undefined => {
      const text: unknown =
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
      const body: Node[] = root.find(j.Program).paths()[0]!.node.body;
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
    const rootCall = (callee: Node, ...path: string[]): boolean => {
      let current = callee;
      for (let at = path.length - 1; at >= 0; at--) {
        if (
          current.type !== "MemberExpression" ||
          current.computed ||
          current.property.name !== path[at]
        ) {
          return false;
        }
        current = current.object;
      }
      return current.type === "Identifier" && current.name === root$;
    };
    const member = (...parts: string[]): Node =>
      parts.reduce<Node>(
        (object, name) =>
          object ? j.memberExpression(object, j.identifier(name)) : j.identifier(name),
        undefined
      );
    const define = (key: Node, value: Node, computed: boolean): Node =>
      j.expressionStatement(
        j.callExpression(member(root$, "define"), [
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
      const call: Node = path.node;
      const args: Node[] = call.arguments;
      const stmt: Node | undefined = path.parent?.node;
      const statement =
        stmt?.type === "ExpressionStatement" &&
        stmt.expression === call &&
        Array.isArray(path.parent.parentPath?.value);
      const line = call.loc?.start.line;
      const spread = args.some((arg) => arg.type === "SpreadElement");
      let next: Node | undefined;
      let replaced: Path | undefined;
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
          const list: Node[] | undefined = holder?.parentPath?.value;
          const held: Node | undefined = holder?.node;
          const at = Array.isArray(list) && held ? list.indexOf(held) : -1;
          const id = packId(tag);
          call.callee = member(root$, "locale");
          call.arguments = [j.identifier(id)];
          const following: Node | undefined = at >= 0 ? list![at + 1] : undefined;
          const setter: Node | undefined =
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
        } else if (args.length === 2 || isObject(args[0])) {
          const [name, object] = args.length === 2 ? args : [undefined, args[0]];
          code = "locale-define";
          message =
            "locale registration is yuga.define({ locales }), it doesn't set a locale: use the factory yuga.locale(name) returns.";
          if (statement) {
            next = name
              ? define(name, object, !isStr(name))
              : define(j.memberExpression(object, j.identifier("name")), object, true);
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
      } else if (rootCall(call.callee, "tz", "setDefault")) {
        call.callee.property = j.identifier("default");
        if (
          args.length === 0 ||
          (args.length === 1 && args[0].type === "Identifier" && args[0].name === "undefined")
        ) {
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
      const specifiers: Node[] = path.node.specifiers ?? [];
      if (
        dayjsSource.test(source) &&
        specifiers.length > 0 &&
        specifiers.every((s) => s.type === "ExportSpecifier" && s.local.name === "default")
      ) {
        path.node.source = j.stringLiteral(yugaSource);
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

      if (method === "diff") {
        need("diff", path.node.loc?.start.line ?? 0);
      }
      // NOTE: A locale switched by a tag (a string, or a template) needs the locales built from Intl.
      if (
        method === "locale" &&
        (rooted || (callee.object.type === "Identifier" && callee.object.name === root$)) &&
        (isString(args[0]) || args[0]?.type === "TemplateLiteral")
      ) {
        need("locales", path.node.loc?.start.line ?? 0);
      }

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
            "a BigInt needs the inputs addon (yugajs/addons), without it the date is invalid (Day.js throws)."
          );
        }
      }
      if (isMember && callee.object.type === "Identifier" && callee.object.name === root$) {
        if (method === "duration" && isString(args[0]) && String(args[0].value).startsWith("-")) {
          on("duration-sign", 'duration("-P1D") is negative in yuga, Day.js ignores the sign.');
        }
        if (method === "duration" && isString(args[0]) && !/^[-+]?P/i.test(String(args[0].value))) {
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
      const sole = args.length === 1 && isObject(args[0]);
      if (
        method === "locale" &&
        (sole || (args.length === 2 && !args[1].type.endsWith("Literal"))) &&
        !(callee.object.type === "Identifier" && callee.object.name === root$)
      ) {
        const holder = statementOf(path);
        const list: Node[] | undefined = holder.parentPath?.value;
        const object: Node = sole ? args[0] : args[1];
        const message = sole
          ? "date.locale(object) is gone: register the locale with yuga.define({ locales: { name: object } }), then use date.locale(name)."
          : "date.locale(name, object) is gone: register the locale with yuga.define({ locales: { name: object } }), then use date.locale(name).";
        // NOTE: The name an object is registered under, a string literal of the inline object.
        const named: Node | undefined =
          object.type === "ObjectExpression"
            ? object.properties.find(
                (property: Node) =>
                  property.type !== "SpreadElement" &&
                  property.type !== "SpreadProperty" &&
                  property.type !== "ObjectMethod" &&
                  !property.computed &&
                  (property.key?.name ?? property.key?.value) === "name" &&
                  isString(property.value)
              )?.value
            : undefined;
        // NOTE: The definition goes before the statement, at the module level: it may not read what
        // the statement declares or a function around the call binds.
        const used = new Set<string>(
          j(j.arrayExpression(args as Node[]))
            .find(j.Identifier)
            .nodes()
            .map((node: Node) => node.name)
        );
        const declared: string[] = (holder.node.declarations ?? []).flatMap((d: Node) =>
          j(j.variableDeclarator(d.id, null))
            .find(j.Identifier)
            .nodes()
            .map((node: Node) => node.name)
        );
        let nested = false;
        for (let up: Path | null = path.parent; up && up !== holder; up = up.parent) {
          if (/Function|Method/.test(up.node?.type ?? "")) nested = true;
        }
        if (
          rooted &&
          !nested &&
          !declared.some((name) => used.has(name)) &&
          holder.parentPath?.parentPath?.node?.type === "Program" &&
          Array.isArray(list) &&
          (object.type === "ObjectExpression" || object.type === "Identifier") &&
          (!sole || object.type === "Identifier" || named !== undefined) &&
          /^(ExpressionStatement|VariableDeclaration|ReturnStatement)$/.test(holder.node.type)
        ) {
          // NOTE: The key is the given name, the literal of the object's, or `object.name`.
          const key: Node = sole
            ? named
              ? j.stringLiteral(named.value)
              : j.memberExpression(j.identifier(object.name), j.identifier("name"))
            : args[0];
          const definition = j.expressionStatement(
            j.callExpression(j.memberExpression(j.identifier(root$), j.identifier("define")), [
              j.objectExpression([
                j.property(
                  "init",
                  j.identifier("locales"),
                  j.objectExpression([
                    Object.assign(j.property("init", key, object), {
                      computed: !isString(key),
                    }),
                  ])
                ),
              ]),
            ])
          );
          const held: Node[] = holder.node.comments ?? [];
          definition.comments = held.filter((comment) => comment.leading);
          holder.node.comments = held.filter((comment) => !comment.leading);
          list.splice(list.indexOf(holder.node), 0, definition);
          if (sole) {
            args[0] = named
              ? j.stringLiteral(named.value)
              : j.memberExpression(j.identifier(object.name), j.identifier("name"));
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
      if (method === "weeks" || method === "isoWeeks") {
        on(
          "weeks-plural",
          "weeks() and isoWeeks() are plural getters, yuga has none: use week() and isoWeek()."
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
      if (method === "tz" && args.length === 0 && callee.object.type === "CallExpression") {
        on(
          "tz-name",
          "tz() without a zone reads the zone's name, Day.js converts to the default zone: pass the zone."
        );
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
  const imported = (entries: { name: string }[], inline: boolean): Node[] =>
    entries.map((entry) => specifier(entry.name, aliases.get(`yugajs#${entry.name}`)!, inline));
  const addEsm = (): void => {
    const fromYugajs = topTypes.filter((entry) => !isModuleType(entry));
    const specifiers: Node[] = [];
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
  const requireOf = (module: string, name: string, local: string, kind: string): Node =>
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
        yugaSource,
        "yuga",
        ns,
        // NOTE: A CommonJS style is a `require` declarator, its parent declaration has a kind.
        (style!.path.parent.node as Node).kind
      );
      created.push(declaration);
      flagAt(declaration, anchor?.path.node.loc?.start.line, "esm-only", esmOnly, esmOnlyLink);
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

  if (value && created[0] && isAbsoluteSpecifier(yugaSource)) {
    flagAt(
      created[0],
      anchor?.path.node.loc?.start.line,
      "module-path",
      `${yugaSource} is the module's absolute path, there is no relative one across drives: check it by hand.`
    );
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
