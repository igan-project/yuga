/**
 * The shipped declarations have no `any` and no `unknown`, and take no parameter of type `never`,
 * which no argument fits. Only a type guard takes any value.
 */
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript-6.0";
import { installApp } from "./app.js";

const app = installApp();

afterAll(app.remove);

// NOTE: `file: the code`, each with the reason it can't name a type.
const approved: string[] = [];

/**
 * The parameter of a type predicate, `value` of `(value: unknown): value is Duration`.
 */
const isGuarded = (node: ts.Node): boolean => {
  const parameter = ts.findAncestor(node, ts.isParameter);
  const predicate = parameter?.parent.type;

  return (
    !!parameter &&
    !!predicate &&
    ts.isTypePredicateNode(predicate) &&
    predicate.parameterName.getText() === parameter.name.getText()
  );
};

describe("The shipped declarations", () => {
  it("should not type anything as `any` or `unknown`, or a parameter as `never`", () => {
    const files = globSync("dist/**/*.d.ts", { cwd: app.installed }).toSorted();
    const found = files.flatMap((file) => {
      const source = ts.createSourceFile(
        file,
        readFileSync(join(app.installed, file), "utf8"),
        ts.ScriptTarget.Latest,
        true
      );
      const hits: string[] = [];
      const visit = (node: ts.Node) => {
        const loose =
          node.kind === ts.SyntaxKind.AnyKeyword || node.kind === ts.SyntaxKind.UnknownKeyword;

        if (
          (loose && !isGuarded(node)) ||
          (node.kind === ts.SyntaxKind.NeverKeyword &&
            ts.isParameter(node.parent) &&
            node.parent.type === node)
        )
          hits.push(`${file}: ${node.parent.getText().slice(0, 100)}`);

        ts.forEachChild(node, visit);
      };

      visit(source);

      return hits;
    });

    expect(files.length).toBeGreaterThan(44);
    expect(found).toEqual(approved);
  });
});
