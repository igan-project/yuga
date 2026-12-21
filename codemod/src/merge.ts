import { createRequire } from "node:module";
import { header } from "./module.ts";

type Node = {
  type: string;
  start: number;
  end: number;
  [key: string]: any; // oxlint-disable-line typescript/no-explicit-any
};

/**
 * Adds the addons `wanted` that the `with(...)` call of a module the codemod wrote (it has the
 * `header`) lacks: appended to the first `with` call, after its entries (kept as they are, in their
 * order, with their `[addon, config]` tuples), with an import from "yugajs/addons" for each.
 * Nothing is added twice. `undefined` when `existing` isn't such a module or can't be parsed.
 *
 * @returns The new source (`existing` itself when nothing is missing) and the addons added.
 */
export const mergeModule = (
  existing: string,
  wanted: ReadonlyMap<string, string | undefined>
): { source: string; added: string[] } | undefined => {
  if (!existing.startsWith(header)) {
    return undefined;
  }
  try {
    const jscodeshift = createRequire(import.meta.url)(
      "jscodeshift"
    ) as typeof import("jscodeshift");
    const body = (jscodeshift.withParser("tsx")(existing).get().node as Node)["program"][
      "body"
    ] as Node[];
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
    const present = new Set<string>();
    for (const entry of calls.flatMap((one) => one["arguments"] as Node[])) {
      const name = entry.type === "ArrayExpression" ? entry["elements"][0] : entry;
      if (name?.type === "Identifier") {
        present.add(name["name"] as string);
      }
    }
    const missing = [...wanted].filter(([name]) => !present.has(name));
    if (missing.length === 0) {
      return { source: existing, added: [] };
    }
    const imported = new Set<string>();
    let addons: Node | undefined;
    for (const statement of body) {
      if (statement.type === "ImportDeclaration" && statement["source"].value === "yugajs/addons") {
        addons = statement;
        for (const specifier of statement["specifiers"] as Node[]) {
          imported.add(specifier["local"].name as string);
        }
      }
    }
    const unimported = missing.map(([name]) => name).filter((name) => !imported.has(name));
    const edits: [at: number, text: string][] = [];
    const target = calls.find((one) => one["arguments"].length > 0) ?? calls[0]!;
    const items = missing.map(([name, config]) =>
      config === undefined ? name : `[${name}, ${config}]`
    );
    const args = target["arguments"] as Node[];
    edits.push(
      args.length > 0
        ? [args.at(-1)!.end, `, ${items.join(", ")}`]
        : [target.end - 1, items.join(", ")]
    );
    const specifiers = (addons?.["specifiers"] ?? []) as Node[];
    if (unimported.length > 0) {
      if (specifiers.length > 0) {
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
    let source = existing;
    for (const [at, text] of edits.toSorted((a, b) => b[0] - a[0])) {
      source = source.slice(0, at) + text + source.slice(at);
    }
    return { source, added: missing.map(([name]) => name) };
  } catch {
    return undefined;
  }
};
