/**
 * CI and the package's scripts run these files with plain `node`, which only strips their types.
 * The other tests import them through Vitest, which compiles any syntax, so they can't see one that
 * Node.js rejects.
 */
import { existsSync, globSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../../..");
const read = (file: string) => readFileSync(resolve(root, file), "utf8");
const packages = globSync("packages/*", { cwd: root });

/**
 * The `node <path>.ts` commands of a text, as paths from the root: a command's path is relative to
 * the root or to a package.
 */
const commands = (text: string) =>
  [...text.matchAll(/\bnode\s+(?:-\S+\s+)*["']?([\w./-]+\.[cm]?ts)\b/g)].map(([, path = ""]) => {
    const name = path.replace(/^(?:\.\.?\/)+/, "");
    const found = ["", ...packages]
      .map((folder) => join(folder, name))
      .find((file) => existsSync(resolve(root, file)));

    // NOTE: One that isn't found fails when it's read.
    return found ?? name;
  });

const configs = globSync([".circleci/*.yml", ".github/workflows/*.{yml,yaml}"], { cwd: root });
const manifests = ["package.json", ...packages.map((folder) => join(folder, "package.json"))];
const found = new Set([
  ...configs.flatMap((file) => commands(read(file))),
  ...manifests.flatMap((file) =>
    Object.values<string>(JSON.parse(read(file)).scripts ?? {}).flatMap((script) =>
      commands(script)
    )
  ),
]);

// NOTE: And the files they import, a set visits those added while it's walked. An `import type` is
// stripped away, so Node.js never reads its file.
for (const script of found)
  for (const [, path = ""] of existsSync(resolve(root, script))
    ? read(script).matchAll(
        /^(?:import|export)\s+(?!type\s)(?:[^;"']*?\sfrom\s+)?["'](\.[^"']+\.[cm]?ts)["']/gm
      )
    : [])
    found.add(relative(root, resolve(root, dirname(script), path)));

const scripts = [...found].toSorted();

describe("Scripts that Node.js runs", () => {
  it.each([
    "node .github/release-notes.ts",
    "node --no-warnings --stack-size=2000 .github/release-notes.ts",
    'node "../../.github/release-notes.ts"',
    "node --enable-source-maps './.github/release-notes.ts' 1",
  ])("should find the script of `%s`", (command) => {
    expect(commands(command)).toEqual([".github/release-notes.ts"]);
  });

  it.each([".circleci/", ".github/", "packages/yugajs/scripts/"])(
    "should find the scripts of %s",
    (folder) => {
      expect(scripts.filter((script) => script.startsWith(folder))).not.toEqual([]);
    }
  );

  it.each(scripts)("should strip the types of %s", (script) => {
    const code = read(script);

    expect(() => stripTypeScriptTypes(code, { mode: "strip" })).not.toThrow();
  });
});
