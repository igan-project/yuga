/**
 * TypeScript 5 has no `Temporal` of its own: with the types of `temporal-polyfill` and
 * `skipLibCheck`, the setup the README gives, the types compile, and no more of them resolve to
 * `any` than the listed ones, which name what that TypeScript doesn't have.
 */
import { globSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript-6.0";
import { addonsOf, allAddons, installApp } from "./app.js";

const app = installApp();
const addons = addonsOf(app);

afterAll(app.remove);

const load = createRequire(import.meta.url);

// NOTE: What may be `any`, what that TypeScript doesn't declare: no lib of 5 has
// `Intl.DurationFormat` or its options, and `NoInfer` came in 5.4.
const versions = [
  { version: "5.0", known: ["Intl.DurationFormat", "Intl.DurationFormatOptions", "NoInfer"] },
  { version: "5.9", known: ["Intl.DurationFormat", "Intl.DurationFormatOptions"] },
];

describe("The types on TypeScript 5", () => {
  it.each(versions)(
    "should name no more `any` on $version than the known ones",
    (cell) => {
      // NOTE: An older compiler, with its own nodes and checker: the 6.0 declarations describe what
      // this test reads of it.
      const compiler = <typeof ts>load(`typescript-${cell.version}`);
      const file = app.write(
        `typescript5.ts`,
        `import "temporal-polyfill/types/global";\n${allAddons(addons)}\n`
      );
      const compiled = compiler.createProgram([file], {
        lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
        types: [],
        module: compiler.ModuleKind.NodeNext,
        moduleResolution: compiler.ModuleResolutionKind.NodeNext,
        strict: true,
        noEmit: true,
        skipLibCheck: true,
      });

      expect(
        compiler.getPreEmitDiagnostics(compiled).map((diagnostic) => diagnostic.messageText)
      ).toEqual([]);

      const checker = compiled.getTypeChecker();
      const root = join(app.installed, "dist");
      const found = new Set<string>();
      let read = 0;
      const visit = (node: ts.Node) => {
        const reference = compiler.isTypeReferenceNode(node)
          ? node.typeName
          : compiler.isExpressionWithTypeArguments(node)
            ? node.expression
            : compiler.isImportTypeNode(node)
              ? node
              : undefined;

        if (reference) {
          read++;

          if (checker.getTypeAtLocation(node).flags & compiler.TypeFlags.Any)
            found.add(reference.getText());
        }

        compiler.forEachChild(node, visit);
      };

      for (const source of compiled.getSourceFiles())
        if (source.fileName.startsWith(root)) visit(source);

      expect(globSync("**/*.d.ts", { cwd: root }).length).toBeGreaterThan(44);
      expect(read).toBeGreaterThan(500);
      expect([...found].toSorted().filter((name) => !cell.known.includes(name))).toEqual([]);
    },
    60_000
  );
});
