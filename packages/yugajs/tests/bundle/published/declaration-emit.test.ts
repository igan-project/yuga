/**
 * A library that shares a factory (`export const yuga = base.with(addon)`) is compiled to
 * declarations, and an app that sees only those still has every member the library saw, for every
 * addon.
 */
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import ts from "typescript-6.0";
import { addonsOf, errorsOf, installApp, program, strict } from "./app.js";

const app = installApp();
const addons = addonsOf(app);

afterAll(app.remove);

/**
 * A statement per member of `type`, read on `of`.
 */
const members = (checker: ts.TypeChecker, type: ts.Type, of: string) =>
  checker
    .getPropertiesOfType(type)
    .filter((property) => /^[$\w]+$/.test(property.name))
    .map((property) => `${of}.${property.name};`);

describe("The declarations a library emits", () => {
  it("should give an app every member of every addon's factory", () => {
    const libraries = addons.map(({ specifier, name }) => ({
      name,
      file: app.write(
        `lib/${name}.ts`,
        `import { yuga as base } from "yugajs";
import { ${name} } from "${specifier}";
export const factory = base.with(${name});
export const day = () => factory();
`
      ),
    }));
    const compiled = program(
      libraries.map(({ file }) => file),
      {
        ...strict,
        noEmit: false,
        declaration: true,
        emitDeclarationOnly: true,
        rootDir: join(app.folder, "lib"),
        outDir: join(app.folder, "app"),
      }
    );

    expect(errorsOf(compiled, app)).toEqual([]);
    expect(compiled.emit().diagnostics).toEqual([]);

    const checker = compiled.getTypeChecker();
    // NOTE: A library at a time: an app that imports two has the types both of them load.
    const lost = libraries.flatMap(({ name, file }) => {
      const source = compiled.getSourceFile(file)!;
      const [factory, day] = source.statements
        .filter((statement) => ts.isVariableStatement(statement))
        .map((statement) =>
          checker.getTypeAtLocation(statement.declarationList.declarations[0]!.name)
        );
      const consumer = app.write(
        `app/${name}.use.ts`,
        [
          `import { day, factory } from "./${name}.js";`,
          ...members(checker, factory!, "factory"),
          ...members(checker, day!.getCallSignatures()[0]!.getReturnType(), "day()"),
        ].join("\n")
      );
      const errors = errorsOf(program([consumer]), app);

      return errors.length ? [`${name}: ${errors.length} lost, ${errors[0]!}`] : [];
    });

    expect(lost).toEqual([]);
  }, 180_000);
});
