import { createRequire } from "node:module";
import type {
  CallExpression,
  Expression,
  File,
  ImportDeclaration,
  Node,
  Statement,
  V8IntrinsicIdentifier,
} from "@babel/types";
import { header, validType } from "./module.ts";

// What a node or one of its fields holds.
type Ast = Node | readonly Ast[] | string | number | boolean | null | undefined;

const parse = (source: string): Statement[] => {
  const jscodeshift: typeof import("jscodeshift") = createRequire(import.meta.url)("jscodeshift");
  // NOTE: The tsx parser is Babel's, so the tree is `@babel/types`'.
  const file: File = jscodeshift.withParser("tsx")(source).get().node;
  return file.program.body;
};

/**
 * How a module names the addons: `locals` maps a local name to the addon it imports, `spaces` are
 * the namespace imports (`import * as A`), `values` maps an addon to its local name when it is a
 * value import (`import type` and `{ type x }` don't count).
 */
const importsOf = (body: Statement[]) => {
  const locals = new Map<string, string>();
  const spaces = new Set<string>();
  const values = new Map<string, string>();
  let target: ImportDeclaration | undefined;
  for (const statement of body) {
    if (statement.type !== "ImportDeclaration" || statement.source.value !== "yugajs/addons") {
      continue;
    }
    const typed = statement.importKind === "type";
    for (const specifier of statement.specifiers) {
      const local = specifier.local.name;
      if (specifier.type === "ImportNamespaceSpecifier") {
        spaces.add(local);
      } else if (specifier.type === "ImportSpecifier") {
        const imported =
          specifier.imported.type === "Identifier"
            ? specifier.imported.name
            : specifier.imported.value;
        locals.set(local, imported);
        if (!typed && specifier.importKind !== "type") {
          values.set(imported, local);
        }
      }
    }
    if (
      !typed &&
      target === undefined &&
      statement.specifiers.some((one) => one.type === "ImportSpecifier")
    ) {
      target = statement;
    }
  }
  return { locals, spaces, values, target };
};

/**
 * The addon an argument of `with(...)` names: an identifier that is a value import of the addon
 * from "yugajs/addons" (by its imported name), `A.name` of a namespace import, either bare or as
 * the first item of a `[addon, config]` tuple. `null` when the argument makes the addon set unknown
 * (a spread, a computed member); `undefined` when it names no addon.
 */
const nameOf = (
  entry: CallExpression["arguments"][number],
  { locals, spaces, values }: ReturnType<typeof importsOf>
): string | null | undefined => {
  const item = entry.type === "ArrayExpression" ? entry.elements[0] : entry;
  if (entry.type === "SpreadElement" || item?.type === "SpreadElement") {
    return null;
  }
  if (item?.type === "Identifier") {
    const imported = locals.get(item.name);
    return imported !== undefined && values.get(imported) === item.name ? imported : undefined;
  }
  if (item?.type === "MemberExpression") {
    if (item.computed) {
      return null;
    }
    if (
      item.object.type === "Identifier" &&
      spaces.has(item.object.name) &&
      item.property.type === "Identifier"
    ) {
      return item.property.name;
    }
  }
  return undefined;
};

/**
 * Every name a module binds at its top level.
 */
const boundBy = (body: Statement[]): Set<string> => {
  const names = new Set<string>();
  const pattern = (node: Node | null | undefined): void => {
    if (node === null || node === undefined) {
      return;
    }
    if (node.type === "Identifier") {
      names.add(node.name);
    } else if (node.type === "ObjectPattern") {
      for (const one of node.properties) {
        pattern(one.type === "RestElement" ? one.argument : one.value);
      }
    } else if (node.type === "ArrayPattern") {
      node.elements.forEach(pattern);
    } else if (node.type === "AssignmentPattern") {
      pattern(node.left);
    } else if (node.type === "RestElement") {
      pattern(node.argument);
    }
  };
  const declaration = (node: Node | null | undefined): void => {
    if (node === null || node === undefined) {
      return;
    }
    if (node.type === "VariableDeclaration") {
      for (const one of node.declarations) {
        pattern(one.id);
      }
    } else if ("id" in node) {
      pattern(node.id);
    }
  };
  for (const statement of body) {
    if (statement.type === "ImportDeclaration") {
      for (const specifier of statement.specifiers) {
        names.add(specifier.local.name);
      }
    } else if (
      statement.type === "ExportNamedDeclaration" ||
      statement.type === "ExportDefaultDeclaration"
    ) {
      declaration(statement.declaration);
    } else {
      declaration(statement);
    }
  }
  return names;
};

const withCalls = (node: Ast, found: CallExpression[] = []): CallExpression[] => {
  if (Array.isArray(node)) {
    node.forEach((one) => withCalls(one, found));
  } else if (node !== null && typeof node === "object" && "type" in node) {
    if (
      node.type === "CallExpression" &&
      node.callee.type === "MemberExpression" &&
      node.callee.property.type === "Identifier" &&
      node.callee.property.name === "with"
    ) {
      found.push(node);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "loc" && key !== "comments" && key !== "tokens") {
        withCalls(value, found);
      }
    }
  }
  return found;
};

// NOTE: The type line earlier versions wrote, exactly: one the user changed is theirs.
const oldTypes = [
  /^((?:export )?type Yuga = )ReturnType<typeof yuga>(;)$/m,
  /^(\/\*\* @typedef \{)ReturnType<typeof yuga>(\} Yuga \*\/)$/m,
];

/**
 * The addons a hand-written module passes to a `with(...)` call: imported from "yugajs/addons" (by
 * their imported name) and named in the call. `undefined` when `source` can't be parsed or the
 * call's addons are unknown (a spread, a computed member).
 */
export const addonsOf = (source: string): Set<string> | undefined => {
  try {
    const body = parse(source.replace(/^\uFEFF/, "").replaceAll("\r\n", "\n"));
    const imports = importsOf(body);
    const names = new Set<string>();
    for (const call of withCalls(body)) {
      for (const entry of call.arguments) {
        const name = nameOf(entry, imports);
        if (name === null) {
          return undefined;
        }
        if (name !== undefined) {
          names.add(name);
        }
      }
    }
    return names;
  } catch {
    return undefined;
  }
};

/**
 * Adds the addons `wanted` that the `with(...)` call of a module the codemod wrote (it has the
 * `header`) lacks: appended to the first `with` call, after its entries (kept as they are, in their
 * order, with their `[addon, config]` tuples), with an import from "yugajs/addons" for each.
 * Nothing is added twice. `undefined` when `existing` isn't such a module, can't be parsed, has
 * mixed line endings, lists its addons in a way that can't be read (a spread, a computed member) or
 * binds the name of a missing addon to something else. A BOM and CRLF line endings are kept.
 *
 * @returns The new source (`existing` itself when nothing is missing) and the addons added.
 */
export const mergeModule = (
  existing: string,
  wanted: ReadonlyMap<string, string | undefined>
): { source: string; added: string[] } | undefined => {
  const bom = existing.startsWith("\uFEFF") ? "\uFEFF" : "";
  const crlf = existing.includes("\r\n");
  // NOTE: Mixed line endings can't be restored: such a module is left alone.
  if (crlf && /[\r\n]/.test(existing.replaceAll("\r\n", ""))) {
    return undefined;
  }
  const text = (crlf ? existing.replaceAll("\r\n", "\n") : existing).slice(bom.length);
  if (!text.startsWith(header)) {
    return undefined;
  }
  const current = oldTypes.reduce(
    (source, line) => source.replace(line, (_, start, end) => `${start}${validType}${end}`),
    text
  );
  const restored = (source: string): string =>
    bom + (crlf ? source.replaceAll("\n", "\r\n") : source);
  try {
    const body = parse(current);
    let init: Expression | null | undefined;
    for (const statement of body) {
      if (
        statement.type === "ExportNamedDeclaration" &&
        statement.declaration?.type === "VariableDeclaration"
      ) {
        const found = statement.declaration.declarations.find(
          (entry) => entry.id.type === "Identifier" && entry.id.name === "yuga"
        );
        init ??= found?.init;
      }
    }
    const calls: CallExpression[] = [];
    let call: Expression | V8IntrinsicIdentifier | null | undefined = init;
    while (call?.type === "CallExpression") {
      const callee: CallExpression["callee"] = call.callee;
      if (
        callee.type !== "MemberExpression" ||
        callee.property.type !== "Identifier" ||
        callee.property.name !== "with"
      ) {
        return undefined;
      }
      calls.unshift(call);
      call = callee.object;
    }
    if (call?.type !== "Identifier" || calls.length === 0) {
      return undefined;
    }
    const imports = importsOf(body);
    const present = new Set<string>();
    for (const entry of calls.flatMap((one) => one.arguments)) {
      const name = nameOf(entry, imports);
      if (name === null) {
        return undefined;
      }
      if (name !== undefined) {
        present.add(name);
      }
    }
    const missing = [...wanted].filter(([name]) => !present.has(name));
    // NOTE: A name taken by anything but a value import of that addon would be shadowed or clash.
    const bound = boundBy(body);
    if (missing.some(([name]) => bound.has(name) && imports.values.get(name) !== name)) {
      return undefined;
    }
    if (missing.length === 0) {
      return { source: current === text ? existing : restored(current), added: [] };
    }
    const unimported = missing.map(([name]) => name).filter((name) => !imports.values.has(name));
    const edits: [at: number, text: string][] = [];
    const target = calls.find((one) => one.arguments.length > 0) ?? calls[0]!;
    const items = missing.map(([name, config]) => {
      const local = imports.values.get(name) ?? name;
      return config === undefined ? local : `[${local}, ${config}]`;
    });
    // NOTE: Babel gives every node it parses its `end`.
    const args = target.arguments;
    edits.push(
      args.length > 0
        ? [args.at(-1)!.end!, `, ${items.join(", ")}`]
        : [target.end! - 1, items.join(", ")]
    );
    if (unimported.length > 0) {
      const specifiers = imports.target?.specifiers ?? [];
      if (imports.target !== undefined && specifiers.length > 0) {
        edits.push([specifiers.at(-1)!.end!, `, ${unimported.join(", ")}`]);
      } else {
        const base = body.find(
          (statement) =>
            statement.type === "ImportDeclaration" && statement.source.value === "yugajs"
        );
        edits.push([
          base?.end ?? header.length,
          `${base ? "\n" : "\n\n"}import { ${unimported.join(", ")} } from "yugajs/addons";`,
        ]);
      }
    }
    let source = current;
    for (const [at, insert] of edits.toSorted((a, b) => b[0] - a[0])) {
      source = source.slice(0, at) + insert + source.slice(at);
    }
    return {
      source: restored(source),
      added: missing.map(([name]) => name),
    };
  } catch {
    return undefined;
  }
};
