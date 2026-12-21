import { createRequire } from "node:module";
import { header } from "./module.ts";

type Node = {
  type: string;
  start: number;
  end: number;
  [key: string]: any; // oxlint-disable-line typescript/no-explicit-any
};

const parse = (source: string): Node[] => {
  const jscodeshift = createRequire(import.meta.url)("jscodeshift") as typeof import("jscodeshift");
  return (jscodeshift.withParser("tsx")(source).get().node as Node)["program"]["body"] as Node[];
};

/**
 * How a module names the addons: `locals` maps a local name to the addon it imports, `spaces` are
 * the namespace imports (`import * as A`), `values` maps an addon to its local name when it is a
 * value import (`import type` and `{ type x }` don't count).
 */
const importsOf = (body: Node[]) => {
  const locals = new Map<string, string>();
  const spaces = new Set<string>();
  const values = new Map<string, string>();
  let target: Node | undefined;
  for (const statement of body) {
    if (statement.type !== "ImportDeclaration" || statement["source"].value !== "yugajs/addons") {
      continue;
    }
    const typed = statement["importKind"] === "type";
    for (const specifier of statement["specifiers"] as Node[]) {
      const local = specifier["local"].name as string;
      if (specifier.type === "ImportNamespaceSpecifier") {
        spaces.add(local);
      } else if (specifier.type === "ImportSpecifier") {
        const imported = (specifier["imported"].name ?? specifier["imported"].value) as string;
        locals.set(local, imported);
        if (!typed && specifier["importKind"] !== "type") {
          values.set(imported, local);
        }
      }
    }
    if (
      !typed &&
      target === undefined &&
      (statement["specifiers"] as Node[]).some((one) => one.type === "ImportSpecifier")
    ) {
      target = statement;
    }
  }
  return { locals, spaces, values, target };
};

/**
 * The addon an argument of `with(...)` names: an identifier (by its imported name), `A.name` of a
 * namespace import, either bare or as the first item of a `[addon, config]` tuple.
 */
const nameOf = (
  entry: Node,
  { locals, spaces, values }: ReturnType<typeof importsOf>,
  strict = false
): string | undefined => {
  const item = entry.type === "ArrayExpression" ? (entry["elements"][0] as Node | null) : entry;
  if (item?.type === "Identifier") {
    const imported = locals.get(item["name"] as string);
    // NOTE: Strict: only a value import of the addon counts, not a local of the same name.
    return strict
      ? imported !== undefined && values.get(imported) === item["name"]
        ? imported
        : undefined
      : (imported ?? (item["name"] as string));
  }
  if (
    item?.type === "MemberExpression" &&
    !item["computed"] &&
    item["object"]?.type === "Identifier" &&
    spaces.has(item["object"].name as string) &&
    item["property"]?.type === "Identifier"
  ) {
    return item["property"].name as string;
  }
  return undefined;
};

const withCalls = (node: unknown, found: Node[] = []): Node[] => {
  if (Array.isArray(node)) {
    node.forEach((one) => withCalls(one, found));
  } else if (node !== null && typeof node === "object") {
    const one = node as Node;
    if (
      one.type === "CallExpression" &&
      one["callee"]?.type === "MemberExpression" &&
      one["callee"]["property"]?.name === "with"
    ) {
      found.push(one);
    }
    for (const [key, value] of Object.entries(one)) {
      if (key !== "loc" && key !== "comments" && key !== "tokens") {
        withCalls(value, found);
      }
    }
  }
  return found;
};

/**
 * The addons a hand-written module passes to a `with(...)` call: imported from "yugajs/addons" (by
 * their imported name) and named in the call. `undefined` when `source` can't be parsed.
 */
export const addonsOf = (source: string): Set<string> | undefined => {
  try {
    const body = parse(source.replaceAll("\r\n", "\n"));
    const imports = importsOf(body);
    const names = new Set<string>();
    for (const call of withCalls(body)) {
      for (const entry of call["arguments"] as Node[]) {
        const name = nameOf(entry, imports, true);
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
 * Nothing is added twice. `undefined` when `existing` isn't such a module or can't be parsed. CRLF
 * line endings are kept.
 *
 * @returns The new source (`existing` itself when nothing is missing) and the addons added.
 */
export const mergeModule = (
  existing: string,
  wanted: ReadonlyMap<string, string | undefined>
): { source: string; added: string[] } | undefined => {
  const crlf = existing.includes("\r\n");
  const text = crlf ? existing.replaceAll("\r\n", "\n") : existing;
  if (!text.startsWith(header)) {
    return undefined;
  }
  try {
    const body = parse(text);
    let declaration: Node | undefined;
    for (const statement of body) {
      const found =
        statement.type === "ExportNamedDeclaration"
          ? (statement["declaration"] as Node | null)?.["declarations"]?.find(
              (entry: Node) => entry["id"]?.name === "yuga"
            )
          : undefined;
      declaration ??= found;
    }
    const calls: Node[] = [];
    let call = declaration?.["init"] as Node | undefined;
    while (call?.type === "CallExpression") {
      const callee = call["callee"] as Node;
      if (callee.type !== "MemberExpression" || callee["property"]?.name !== "with") {
        return undefined;
      }
      calls.unshift(call);
      call = callee["object"];
    }
    if (call?.type !== "Identifier" || calls.length === 0) {
      return undefined;
    }
    const imports = importsOf(body);
    const present = new Set<string>();
    for (const entry of calls.flatMap((one) => one["arguments"] as Node[])) {
      const name = nameOf(entry, imports);
      if (name !== undefined) {
        present.add(name);
      }
    }
    const missing = [...wanted].filter(([name]) => !present.has(name));
    if (missing.length === 0) {
      return { source: existing, added: [] };
    }
    const unimported = missing.map(([name]) => name).filter((name) => !imports.values.has(name));
    const edits: [at: number, text: string][] = [];
    const target = calls.find((one) => one["arguments"].length > 0) ?? calls[0]!;
    const items = missing.map(([name, config]) => {
      const local = imports.values.get(name) ?? name;
      return config === undefined ? local : `[${local}, ${config}]`;
    });
    const args = target["arguments"] as Node[];
    edits.push(
      args.length > 0
        ? [args.at(-1)!.end, `, ${items.join(", ")}`]
        : [target.end - 1, items.join(", ")]
    );
    if (unimported.length > 0) {
      const specifiers = (imports.target?.["specifiers"] ?? []) as Node[];
      if (imports.target !== undefined && specifiers.length > 0) {
        edits.push([specifiers.at(-1)!.end, `, ${unimported.join(", ")}`]);
      } else {
        const base = body.find(
          (statement) =>
            statement.type === "ImportDeclaration" && statement["source"].value === "yugajs"
        );
        edits.push([
          base?.end ?? header.length,
          `${base ? "\n" : "\n\n"}import { ${unimported.join(", ")} } from "yugajs/addons";`,
        ]);
      }
    }
    let source = text;
    for (const [at, insert] of edits.toSorted((a, b) => b[0] - a[0])) {
      source = source.slice(0, at) + insert + source.slice(at);
    }
    return {
      source: crlf ? source.replaceAll("\n", "\r\n") : source,
      added: missing.map(([name]) => name),
    };
  } catch {
    return undefined;
  }
};
