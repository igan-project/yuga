/**
 * CI and the package's scripts run these files with plain `node`, which only strips their types.
 * The other tests import them through Vitest, which compiles any syntax, so they can't see one that
 * Node.js rejects.
 */
import { globSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../../..");

// NOTE: Vitest loads the JUnit reporter, Node.js doesn't.
const scripts = globSync([".circleci/*.ts", ".github/*.ts", "packages/yugajs/scripts/**/*.ts"], {
  cwd: root,
  exclude: [".circleci/junit.ts"],
}).toSorted();

describe("Scripts that Node.js runs", () => {
  it("should find the scripts", () => {
    expect(scripts.length).toBeGreaterThan(5);
  });

  it.each(scripts)("should strip the types of %s", (script) => {
    const code = readFileSync(resolve(root, script), "utf8");

    expect(() => stripTypeScriptTypes(code, { mode: "strip" })).not.toThrow();
  });
});
