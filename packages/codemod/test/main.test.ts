import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { main } from "../src/main.ts";
import { addonsOf, mergeModule } from "../src/merge.ts";
import { header } from "../src/module.ts";
import { core } from "./helpers.ts";

const folder = mkdtempSync(`${tmpdir()}/yugajs-migrate-main-`);

/**
 * The sources under the folder of the tests, by path.
 */
const sources = (): Map<string, string> =>
  new Map(
    (readdirSync(folder, { recursive: true }) as string[])
      .filter((path) => /\.[cm]?[jt]sx?$/.test(path) && !path.includes("node_modules"))
      .map((path) => `${folder}/${path}`)
      .filter((path) => statSync(path).isFile() && (statSync(path).mode & 0o400) !== 0)
      .map((path) => [path, readFileSync(path, "utf8")])
  );

const codemod = async (...args: string[]): Promise<{ out: string; status: number }> => {
  let out = "";
  const status = await main(args, (text) => {
    out += text;
  });
  // NOTE: A second run over every project of the tests changes nothing.
  if (!args.includes("--dry") && !args.includes("-d") && !args.includes("--help")) {
    const before = sources();
    await main(args, () => {});
    expect(sources()).toEqual(before);
  }
  return { out, status };
};

const dayjsFile = (...plugins: [string, string?][]): string =>
  [
    `import dayjs from "dayjs";`,
    ...plugins.map(([name]) => `import ${name} from "dayjs/plugin/${name}";`),
    ...plugins.map(([name, config]) => `dayjs.extend(${name}${config ? `, ${config}` : ""});`),
    `export const d = dayjs();`,
    ``,
  ].join("\n");

const write = (root: string, name: string, text: string): string => {
  const path = `${root}/${name}`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
};

const read = (path: string): string => readFileSync(path, "utf8");

const runGit = (cwd: string, ...args: string[]): void => {
  execFileSync(
    "git",
    ["-c", "protocol.file.allow=always", "-c", "user.name=t", "-c", "user.email=t@t", ...args],
    { cwd, stdio: "pipe" }
  );
};

describe("main", () => {
  // NOTE: jscodeshift's own progress goes to the console.
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  test.each([
    ["ts", true],
    ["js", false],
  ])(
    "main's summary of a .%s run names dates that may be invalid: %s",
    async (extension, named) => {
      const dir = mkdtempSync(join(tmpdir(), "yuga-codemod-"));
      writeFileSync(join(dir, `a.${extension}`), `import dayjs from "dayjs";\ndayjs();\n`);
      let out = "";
      expect(await main([dir], (text) => void (out += text))).toBe(0);
      expect(out.includes("#dates-that-may-be-invalid")).toBe(named);
      rmSync(dir, { recursive: true, force: true });
    }
  );

  test.each([
    ["yuga.ts", "export type Yuga = ReturnType<typeof yuga>;"],
    ["yuga.ts", "type Yuga = ReturnType<typeof yuga>;"],
    ["yuga.js", "/** @typedef {ReturnType<typeof yuga>} Yuga */"],
  ])("a module's old type line becomes a valid date: %s %s", (_, line) => {
    const module = `${header}\nexport const yuga = base.with(diff);\n${line}\n`;
    const merged = mergeModule(module, new Map())!;
    expect(merged.source).toBe(
      module.replace("ReturnType<typeof yuga>", 'import("yugajs").yuga.Of<typeof yuga>["Yuga"]')
    );
    expect(mergeModule(merged.source, new Map())!.source).toBe(merged.source);
  });

  test("a module's type line the user changed stays", () => {
    const module = `${header}\nexport const yuga = base.with(diff);\nexport type Yuga = ReturnType<typeof yuga> | null;\n`;
    expect(mergeModule(module, new Map())!.source).toBe(module);
  });

  test("main writes to stdout by default", async () => {
    const written: string[] = [];
    vi.mocked(process.stdout.write).mockImplementationOnce((text) => {
      written.push(String(text));
      return true;
    });
    expect(await main(["--help"])).toBe(0);
    expect(written.join("")).toContain("Usage: npx @yugajs/codemod");
  });

  test("main leaves build output and dot folders of a folder alone", async () => {
    const root = `${folder}/output`;
    write(root, "package.json", `{ "type": "module" }\n`);
    write(root, "tsconfig.json", `{}\n`);
    const setup = write(root, "src/setup.ts", dayjsFile(["utc"]));
    const built = ["dist", "build", "coverage", ".cache"].map((name) =>
      write(root, `${name}/setup.js`, dayjsFile(["utc"]))
    );
    await codemod(root);
    expect(built.map(read)).toEqual(built.map(() => dayjsFile(["utc"])));
    expect(read(setup)).toContain(`from "./yuga"`);
    expect(existsSync(`${root}/src/yuga.ts`)).toBe(true);
  });

  test("main converts a skipped folder that is named, and a project below one", async () => {
    const root = `${folder}/named/build`;
    const file = write(root, "app/a.js", dayjsFile());
    const named = write(root, "app/dist/b.js", dayjsFile());
    const single = write(root, "app/coverage/c.js", dayjsFile());
    await codemod(`${root}/app`);
    expect(read(file)).not.toContain("dayjs");
    expect(read(named)).toContain("dayjs");
    await codemod(`${root}/app/dist`, single);
    expect(read(named)).not.toContain("dayjs");
    expect(read(single)).not.toContain("dayjs");
  });

  test("main flags Do for a locale another file of the project imports", async () => {
    const root = `${folder}/ordinal`;
    write(root, "locale.js", `import "dayjs/locale/es";\n`);
    write(root, "plugin.js", dayjsFile(["advancedFormat"]));
    const file = write(
      root,
      "a.js",
      `import dayjs from "dayjs";\nexport const a = dayjs().format("Do");\n`
    );
    await codemod(root);
    expect(read(file).match(/only English has ordinals/g)).toHaveLength(1);
  });

  test("main flags Q when the module's own TODO names advancedFormat", async () => {
    const root = `${folder}/quarter`;
    write(root, "a.js", dayjsFile(["localizedFormat"]));
    const file = write(
      root,
      "b.js",
      `import dayjs from "dayjs";\nexport const q = dayjs().format("Q");\n`
    );
    await codemod(root);
    expect(read(file)).toContain("Q in a format is the quarter");
  });

  const app = `import "./build/setup.js";\nimport dayjs from "dayjs";\nexport const d = dayjs().fromNow();\n`;
  const repo = (name: string, git: boolean): string => {
    const root = `${folder}/${name}`;
    write(root, "package.json", `{ "type": "module" }\n`);
    write(root, ".gitignore", "dist/\n");
    write(root, "src/app.js", app);
    write(root, "src/build/setup.js", dayjsFile(["relativeTime"]));
    write(root, "dist/out.js", dayjsFile());
    if (git) {
      execFileSync("git", ["init", "-q"], { cwd: root });
    }
    return root;
  };

  test("main converts a source folder git doesn't ignore, and leaves the ignored one", async () => {
    const root = repo("tracked", true);
    const { out } = await codemod(root);
    expect(read(`${root}/src/build/setup.js`)).not.toContain("dayjs/plugin");
    expect(read(`${root}/src/build/yuga.js`)).toContain("relativeTime");
    expect(read(`${root}/dist/out.js`)).toBe(dayjsFile());
    expect(out.match(/Skipped .*dist \(build output\)/g)).toHaveLength(1);
  });

  test.each([
    ["no git repository", false, process.env["PATH"]],
    ["git not on PATH", true, ""],
  ])("main skips build folders by name with %s, and says so", async (name, git, path) => {
    const root = repo(name.replaceAll(" ", "-"), git);
    vi.stubEnv("PATH", path);
    const { out } = await codemod(root);
    vi.unstubAllEnvs();
    expect(read(`${root}/src/build/setup.js`)).toContain("dayjs/plugin");
    expect(out).toMatch(/Skipped .*src\/build \(build output\), it imports dayjs: pass it by name/);
  });

  test("main asks git folder by folder when a submodule is in the way", async () => {
    const library = `${folder}/library`;
    write(library, ".gitignore", "build/\n");
    write(library, "coverage/r.txt", "r\n");
    runGit(library, "init", "-q");
    runGit(library, "add", "-A");
    runGit(library, "commit", "-qm", "i");
    const root = repo("submodule", true);
    runGit(root, "submodule", "add", "-q", library, "vendor");
    const committed = write(root, "vendor/coverage/a.js", dayjsFile());
    const ignored = write(root, "vendor/build/a.js", dayjsFile());
    const nested = write(root, "nested/build/a.js", dayjsFile());
    runGit(`${root}/nested`, "init", "-q");
    const broken = write(root, "broken/build/a.js", dayjsFile());
    // cspell:ignore gitdir
    write(root, "broken/.git", "gitdir: /nowhere\n");
    const { out } = await codemod(root);
    expect(read(`${root}/src/build/setup.js`)).not.toContain("dayjs/plugin");
    for (const file of [committed, nested, broken]) {
      expect(read(file)).not.toContain(`from "dayjs"`);
    }
    expect(read(ignored)).toBe(dayjsFile());
    expect(read(`${root}/dist/out.js`)).toBe(dayjsFile());
    expect(out.match(/Skipped .*/g)).toHaveLength(2);
  });

  test.each([
    ["both paths", ["src", "src/build"], `{ "type": "module" }\n`],
    ["the skipped folder alone", ["src/build"], `{ "type": "module" }\n`],
    ["both paths, no package.json", ["src", "src/build"], undefined],
  ])("main adds to an earlier run's module when run again on %s", async (name, again, json) => {
    const root = repo(`again ${name}`.replaceAll(/\W+/g, "-"), false);
    rmSync(`${root}/package.json`);
    if (json !== undefined) {
      write(root, "package.json", json);
    }
    await codemod(`${root}/src`);
    expect(read(`${root}/src/yuga.js`)).not.toContain("relativeTime");
    const { out } = await codemod(...again.map((path) => `${root}/${path}`));
    expect(out).not.toContain("Skipped");
    expect(read(`${root}/src/yuga.js`)).toContain("relativeTime");
    expect(existsSync(`${root}/src/build/yuga.js`)).toBe(false);
    expect(read(`${root}/src/build/setup.js`)).toContain(`from "../yuga.js"`);
  });

  test("main doesn't reuse a module in a skipped folder, imported or not", async () => {
    const root = repo("earlier-skipped", false);
    await codemod(`${root}/src/build`);
    const earlier = read(`${root}/src/build/yuga.js`);
    write(root, "src/app.js", `import "./build/yuga.js";\n${dayjsFile(["duration"])}`);
    await codemod(`${root}/src`);
    expect(read(`${root}/src/yuga.js`)).toContain("duration");
    expect(read(`${root}/src/build/yuga.js`)).toBe(earlier);
  });

  test.each([
    ["a test folder", "test", "src"],
    ["a compiled folder kept from a build", "out", "scripts"],
  ])("main writes its own module rather than import one of %s", async (_name, other, later) => {
    const root = `${folder}/unrelated-${other}`;
    write(root, "package.json", `{ "type": "module" }\n`);
    write(root, `${other}/a.js`, dayjsFile());
    await codemod(`${root}/${other}`);
    const earlier = read(`${root}/${other}/yuga.js`);
    const file = write(root, `${later}/b.js`, dayjsFile(["duration"]));
    await codemod(`${root}/${later}`);
    expect(read(file)).toContain(`from "./yuga.js"`);
    expect(read(`${root}/${later}/yuga.js`)).toContain("duration");
    expect(read(`${root}/${other}/yuga.js`)).toBe(earlier);
  });

  test.each([
    ["at the package's root", `{ "type": "module" }\n`, "a.js", "yuga.js", "../../yuga.js"],
    ["in a parent folder", `{ "type": "module" }\n`, "src/a.js", "src/yuga.js", "../yuga.js"],
    ["in the folder given, no package.json", undefined, "a.js", "yuga.js", "../../yuga.js"],
  ])("main adds to an earlier module %s", async (name, json, first, module, specifier) => {
    const root = `${folder}/${`parent ${name}`.replaceAll(/\W+/g, "-")}`;
    write(root, first, dayjsFile());
    if (json !== undefined) {
      write(root, "package.json", json);
    }
    await codemod(root);
    const file = write(root, "src/more/b.js", dayjsFile(["duration"]));
    await codemod(json === undefined ? root : `${root}/src/more`);
    expect(read(file)).toContain(`from "${specifier}"`);
    expect(read(`${root}/${module}`)).toContain("duration");
    expect(existsSync(`${root}/src/more/yuga.js`)).toBe(false);
  });

  test.each([
    ["a sibling under an ancestor package", "siteA", "siteB", true],
    ["a module above the package", ".", "site", false],
  ])("main doesn't take %s", async (name, first, later, ancestor) => {
    const root = `${folder}/${name.replaceAll(/\W+/g, "-")}`;
    write(root, `${first}/a.js`, dayjsFile());
    await codemod(`${root}/${first}`);
    const earlier = read(`${root}/${first}/yuga.js`);
    write(root, ancestor ? "package.json" : `${later}/package.json`, `{ "type": "module" }\n`);
    const file = write(root, `${later}/b.js`, dayjsFile(["duration"]));
    await codemod(`${root}/${later}`);
    expect(read(file)).toContain(`from "./yuga.js"`);
    expect(read(`${root}/${first}/yuga.js`)).toBe(earlier);
  });

  test("main looks no higher than the folder given without a package.json", async () => {
    const root = `${folder}/bounded`;
    write(root, "a.js", dayjsFile());
    await codemod(root);
    const earlier = read(`${root}/yuga.js`);
    const file = write(root, "sub/b.js", dayjsFile(["duration"]));
    await codemod(`${root}/sub`);
    expect(read(file)).toContain(`from "./yuga.js"`);
    expect(read(`${root}/yuga.js`)).toBe(earlier);
  });

  test("main looks for an earlier module past a folder it can't read", async () => {
    const root = `${folder}/unreadable-sibling`;
    write(root, "package.json", `{ "type": "module" }\n`);
    write(root, "src/a.js", dayjsFile());
    write(root, "locked/x.js", "");
    chmodSync(`${root}/locked`, 0o000);
    const status = await main([`${root}/src`], () => {});
    chmodSync(`${root}/locked`, 0o755);
    expect(status).toBe(0);
    expect(existsSync(`${root}/src/yuga.js`)).toBe(true);
  });

  test("main extends the nearest of two earlier modules", async () => {
    const root = `${folder}/two-modules`;
    write(root, "package.json", `{ "type": "module" }\n`);
    write(root, "a/x.js", dayjsFile());
    await codemod(`${root}/a`, "--module", `${root}/a/yuga.js`);
    write(root, "b/x.js", dayjsFile());
    await codemod(`${root}/b`, "--module", `${root}/b/yuga.js`);
    write(root, "b/new.js", dayjsFile(["duration"]));
    await codemod(`${root}/b`);
    expect(read(`${root}/b/yuga.js`)).toContain("duration");
    expect(read(`${root}/a/yuga.js`)).not.toContain("duration");
  });

  test.each([
    ["LF", "\n"],
    ["CRLF", "\r\n"],
  ])("main leaves an edited module and adds a TODO, %s", async (name, eol) => {
    const root = `${folder}/edited-${name}`;
    write(root, "a.js", dayjsFile(["duration"]));
    const edit = [
      "// mine",
      header,
      `import { yuga as base } from "yugajs";`,
      "export const yuga = base;",
      "",
    ].join(eol);
    const module = write(root, "yuga.js", edit);
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("was edited");
    const added = read(module).split(eol);
    expect(added[2]).toMatch(/^\/\/ TODO\(yuga\): add \.with\(.*duration\) to the yuga factory/);
    expect(added.toSpliced(2, 1).join(eol)).toBe(edit);
  });

  test("main doesn't follow a link into build output", async () => {
    const root = `${folder}/linked`;
    write(root, "src/a.js", dayjsFile());
    const built = write(root, "dist/out.js", dayjsFile());
    symlinkSync(`${root}/dist`, `${root}/src/out`);
    await codemod(root);
    expect(read(built)).toBe(dayjsFile());
  });

  test("main decides Q by the package that imports", async () => {
    const root = `${folder}/per-package`;
    write(root, "package.json", `{ "workspaces": ["p/*"] }\n`);
    write(root, "p/a/package.json", `{ "name": "a" }\n`);
    write(root, "p/a/a.js", dayjsFile(["advancedFormat"]));
    write(root, "p/b/package.json", `{ "name": "b" }\n`);
    const file = write(
      root,
      "p/b/b.js",
      `import dayjs from "dayjs";\nexport const q = dayjs().format("Q");\n`
    );
    await codemod(root);
    expect(read(file)).toContain("Q in a format is the quarter");
  });

  test("main follows no link of a node_modules folder it's given", async () => {
    const root = `${folder}/linked-package`;
    const source = `import { yuga } from "yugajs";\nexport const month = yuga().month();\n`;
    write(root, "library/index.ts", source);
    mkdirSync(`${root}/app/node_modules`, { recursive: true });
    symlinkSync(`${root}/library`, `${root}/app/node_modules/library`);

    await codemod(`${root}/app/node_modules`, "--upgrade");

    expect(read(`${root}/library/index.ts`)).toBe(source);
  });

  test("main skips node_modules and other file types, and counts one TODO as a comment", async () => {
    const root = `${folder}/skips`;
    write(
      root,
      "a.ts",
      `import dayjs from "dayjs";\nexport const s = dayjs().toISOString(true);\n`
    );
    write(root, "data.json", `{"dayjs": 1}\n`);
    write(root, "node_modules/dep/index.js", dayjsFile(["duration"]));
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    expect(out).toContain("1 TODO(yuga) comment to review:");
    expect(out).toContain("Changed 1 file");
    expect(read(`${root}/node_modules/dep/index.js`)).toContain("extend(duration)");
  });

  test("main sorts the findings by count", async () => {
    const root = `${folder}/kinds`;
    write(
      root,
      "a.ts",
      `import dayjs from "dayjs";
export const a = dayjs().format("q");
export const b = dayjs().toISOString(true);
export const c = dayjs().toISOString(true);
`
    );
    const { out } = await codemod(root);
    expect(out).toContain("3 TODO(yuga) comments to review:");
    expect(out.indexOf("2 x iso-string")).toBeLessThan(out.indexOf("1 x format-q"));
  });

  test("main names once each file that writes what it couldn't tell as text or JSON", async () => {
    const root = `${folder}/unchecked`;
    const top = `import dayjs from "dayjs";\nconst d = dayjs();\n`;
    const files: Record<string, string> = {
      "template.ts": `${top}export const s = (x) => [d, \`\${x} \${x.at}\`];\n`,
      "string.ts": `${top}export const s = (x) => [d, String(x), x.toString()];\n`,
      "stringify.ts": `${top}export const s = (x: object) => [d, JSON.stringify(x), JSON.stringify(x)];\n`,
      "inside.ts": `${top}export const s = (x) => JSON.stringify({ d, list: [1, ...x] });\n`,
      "known.ts": `${top}export const s = (n: number, t: string) => [\`\${n} \${t} \${d.year()} \${d.format()} \${t.length}\`, String(n + 1), t.toUpperCase().toString(), JSON.stringify({ d, n, at: d.valueOf() })];\n`,
      "none.ts": "export const s = (x) => JSON.stringify(x);\n",
    };
    for (const [path, text] of Object.entries(files)) {
      write(root, path, text);
    }
    const { out } = await codemod(root);
    expect(out.match(/Check the text of dates/g)).toHaveLength(1);
    expect(out).toContain("0 TODO(yuga) comments to review.");
    for (const path of ["template.ts", "string.ts", "stringify.ts", "inside.ts"]) {
      expect(out.split(path)).toHaveLength(2);
    }
    expect(out).not.toContain("known.ts");
    expect(out).not.toContain("none.ts");
  });

  test("main follows the Dayjs type through local modules, as a date written as JSON", async () => {
    const root = `${folder}/types`;
    const files: Record<string, string> = {
      "date.ts": `import dayjs from "dayjs";\nexport type { Dayjs } from "dayjs";\nexport type D = dayjs.Dayjs;\nexport default dayjs;\n`,
      "types.ts": `import type { Dayjs } from "dayjs";\nexport type Moment = Dayjs;\nexport type { Dayjs as Stamp };\n`,
      "all.ts": `export * from "./types";\nexport type { Dayjs as Renamed, D } from "./date";\n`,
      "use.ts": `import type { Moment, Stamp, Renamed, D } from "./all";\nexport const f = (a: Moment, b: Stamp, c: Renamed, d: D) => JSON.stringify([a, b, c, d]);\n`,
      "other.ts": `export type Dayjs = string;\n`,
      "no.ts": `import type { Dayjs } from "./other";\nexport const f = (a: Dayjs) => [a.toString(), "dayjs"];\n`,
    };
    for (const [path, text] of Object.entries(files)) {
      write(root, path, text);
    }
    await codemod(root);
    expect(read(`${root}/use.ts`)).toContain(
      "JSON.stringify([a.toISOString(), b.toISOString(), c.toISOString(), d.toISOString()])"
    );
    expect(read(`${root}/no.ts`)).toContain("a.toString()");
  });

  test("main follows types that hold dates through local modules", async () => {
    const root = `${folder}/shapes`;
    const files: Record<string, string> = {
      "types.ts": `import type { Dayjs } from "dayjs";\nexport interface Props { at: Dayjs }\ntype Row = { on: Dayjs };\nexport type { Row };\n`,
      "index.ts": `export * from "./types";\n`,
      "use.ts": `import type { Props, Row } from "./index";\nexport const f = ({ at }: Props, rows: Row[]) => [String(at), rows.map((r) => String(r.on))];\n`,
    };
    for (const [path, text] of Object.entries(files)) {
      write(root, path, text);
    }
    await codemod(root);
    expect(read(`${root}/use.ts`)).toContain(
      "[at.toUTCString(), rows.map((r) => r.on.toUTCString())]"
    );
  });

  test("main prints the usage, with no paths (exit 1) or for --help (exit 0)", async () => {
    const none = await codemod();
    expect(none.status).toBe(1);
    expect(none.out).toContain("Usage: npx @yugajs/codemod <paths...>");
    const help = await codemod("--help");
    expect(help.status).toBe(0);
    expect(help.out).toContain("Usage: npx @yugajs/codemod");
  });

  test("main reports an unknown option and never throws", async () => {
    const { out, status } = await codemod("--nope", folder);
    expect(status).toBe(1);
    expect(out).toContain("@yugajs/codemod failed:");
  });

  test("main without an extend writes the module next to the first Day.js file", async () => {
    const root = `${folder}/plain`;
    const file = write(root, "a.ts", `import dayjs from "dayjs";\nexport const d = dayjs();\n`);
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    expect(out).toContain(`Wrote the configured module ${root}/yuga.ts`);
    expect(read(`${root}/yuga.ts`)).toContain(`base.with(${core});`);
    expect(read(file)).toContain(`from "./yuga"`);
  });

  test("main writes the module in a directory that doesn't exist yet", async () => {
    const root = `${folder}/missing-dir`;
    const file = write(root, "src/a.ts", dayjsFile(["duration"]));
    const module = `${root}/new/deep/yuga.ts`;
    const { out, status } = await codemod(`${root}/src`, "--module", module);
    expect(status).toBe(0);
    expect(out).toContain(`Wrote the configured module ${module}`);
    expect(read(module)).toContain(`base.with(${core}, duration)`);
    expect(read(file)).toContain(`from "../new/deep/yuga"`);
  });

  test("main stops before any change when the module path is a directory", async () => {
    const root = `${folder}/is-dir`;
    const source = dayjsFile(["duration"]);
    const file = write(root, "src/a.ts", source);
    mkdirSync(`${root}/out`);
    const { out, status } = await codemod(`${root}/src`, "--module", `${root}/out`);
    expect(status).toBe(1);
    expect(out).toContain(`${root}/out is a directory`);
    expect(out).toContain("nothing was changed");
    expect(read(file)).toBe(source);
  });

  test("main stops before any change when the module can't be written", async () => {
    const root = `${folder}/readonly-parent`;
    const source = dayjsFile(["duration"]);
    const file = write(root, "src/a.ts", source);
    // NOTE: The parent of the module is a file, so the directory can't be made.
    const { out, status } = await codemod(`${root}/src`, "--module", `${file}/yuga.ts`);
    expect(status).toBe(1);
    expect(out).toContain("Couldn't write");
    expect(out).toContain("Nothing was changed.");
    expect(read(file)).toBe(source);
  });

  test("main leaves a hand-written module untouched and says what to add", async () => {
    const root = `${folder}/exists`;
    const file = write(root, "src/a.ts", dayjsFile(["duration"]));
    const module = write(root, "src/yuga.ts", "export const mine = 1;\n");
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("already exists and wasn't written by the codemod: left untouched.");
    expect(out).toContain("Warning: the converted files import it, and it lacks");
    expect(out).toContain(`.with(${core.replaceAll(/\s+/g, " ")}, duration)`);
    expect(read(module)).toBe("export const mine = 1;\n");
    expect(read(file)).toContain(`from "./yuga"`);
  });

  test("main only lists the addons a hand-written module lacks", async () => {
    const root = `${folder}/hand-full`;
    write(root, "a.ts", dayjsFile(["relativeTime", "{ rounding: Math.floor }"]));
    const text = `// mine\nimport { yuga as base } from "yugajs";\nimport { ${core}, relativeTime } from "yugajs/addons";\nexport const yuga = base.with(${core}, relativeTime);\n`;
    const module = write(root, "yuga.ts", text);
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    expect(out).not.toContain("Warning");
    expect(out).toContain("already has every addon");
    expect(read(module)).toBe(text);

    const some = `${folder}/hand-some`;
    write(some, "a.ts", dayjsFile(["relativeTime", "{ rounding: Math.floor }"]));
    write(
      some,
      "yuga.ts",
      `// mine\nimport { ${core} } from "yugajs/addons";\nexport const yuga = base.with(${core});\n`
    );
    expect((await codemod(some)).out).toContain(".with([relativeTime, { rounding: Math.floor }])");
  });

  test("main reads a hand-written module's addons from its AST, not from comments or strings", async () => {
    const root = `${folder}/hand-fooled`;
    write(root, "a.ts", dayjsFile(["duration"]));
    write(
      root,
      "yuga.ts",
      `// duration relativeTime ${core}\nconst s = "duration";\nexport const yuga = base.with();\n`
    );
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("lacks");
    expect(out).toContain("duration");
    expect(addonsOf(`import { a as b, c } from "yugajs/addons";\nx.with(b, [c, {}]);`)).toEqual(
      new Set(["a", "c"])
    );
    expect(
      addonsOf(
        `import * as A from "yugajs/addons";\nimport { type t } from "yugajs/addons";\nx.with(A.duration, t, other);`
      )
    ).toEqual(new Set(["duration"]));
    expect(addonsOf("export const = ;")).toBeUndefined();
  });

  test("mergeModule keeps CRLF and merges at the right offsets", () => {
    const crlf =
      `${header}\nimport { yuga as base } from "yugajs";\nimport { format } from "yugajs/addons";\n\nexport const yuga = base.with(format);\n`.replaceAll(
        "\n",
        "\r\n"
      );
    const merged = mergeModule(
      crlf,
      new Map([
        ["duration", undefined],
        ["format", undefined],
      ])
    );
    expect(merged?.added).toEqual(["duration"]);
    expect(merged?.source).toBe(
      crlf
        .replace("{ format }", "{ format, duration }")
        .replace("with(format)", "with(format, duration)")
    );
    expect(merged?.source.replaceAll("\r\n", "")).not.toContain("\n");
    expect(mergeModule(merged!.source, new Map([["duration", undefined]]))?.added).toEqual([]);
  });

  test("mergeModule reads namespace, renamed and type-only imports", () => {
    const top = `${header}\nimport { yuga as base } from "yugajs";\n`;
    const want = new Map([
      ["duration", undefined],
      ["format", undefined],
    ]);
    const namespace = mergeModule(
      `${top}import * as A from "yugajs/addons";\nexport const yuga = base.with(A.duration);\n`,
      want
    );
    expect(namespace?.source).toBe(
      `${top}import { format } from "yugajs/addons";\nimport * as A from "yugajs/addons";\nexport const yuga = base.with(A.duration, format);\n`
    );
    const renamed = mergeModule(
      `${top}import { duration as d } from "yugajs/addons";\nexport const yuga = base.with(d);\n`,
      new Map([["duration", undefined]])
    );
    expect(renamed?.added).toEqual([]);
    const typed = mergeModule(
      `${top}import type { Foo, duration } from "yugajs/addons";\nexport const yuga = base.with();\n`,
      new Map([["format", undefined]])
    );
    expect(typed?.source).toBe(
      `${top}import { format } from "yugajs/addons";\nimport type { Foo, duration } from "yugajs/addons";\nexport const yuga = base.with(format);\n`
    );
    const valued = mergeModule(
      `${top}import type { Foo } from "yugajs/addons";\nimport { duration as d, format } from "yugajs/addons";\nexport const yuga = base.with(format);\n`,
      new Map([["duration", undefined]])
    );
    expect(valued?.source).toContain(`base.with(format, d)`);
  });

  test("mergeModule leaves a module alone when a missing addon's name is taken", () => {
    const top = `${header}\nimport { yuga as base } from "yugajs";\n`;
    const want = new Map([["duration", undefined]]);
    const bodies = [
      `import { type duration, format } from "yugajs/addons";\nexport const yuga = base.with(format);\n`,
      `import type { duration } from "yugajs/addons";\nexport const yuga = base.with();\n`,
      `const duration = 1;\nexport const yuga = base.with();\n`,
      `function duration() {}\nexport const yuga = base.with();\n`,
      `class duration {}\nexport const yuga = base.with();\n`,
      `import { duration } from "./mine";\nexport const yuga = base.with();\n`,
      `import { format as duration } from "yugajs/addons";\nexport const yuga = base.with();\n`,
      `import { duration } from "other";\nimport { format } from "yugajs/addons";\nexport const yuga = base.with(format);\n`,
    ];
    for (const body of bodies) {
      expect(mergeModule(`${top}${body}`, want)).toBeUndefined();
    }
    // NOTE: A same-named identifier that isn't an addon import doesn't count as present.
    expect(
      addonsOf(`import { duration } from "./mine";\nexport const yuga = base.with(duration);`)
    ).toEqual(new Set());
  });

  test("mergeModule and addonsOf don't guess at a spread or a computed addon", async () => {
    const top = `${header}\nimport { yuga as base } from "yugajs";\nimport * as A from "yugajs/addons";\n`;
    const want = new Map([["duration", undefined]]);
    const spread = `${top}const more = [];\nexport const yuga = base.with(...more);\n`;
    const computed = `${top}export const yuga = base.with(A["format"]);\n`;
    expect(mergeModule(spread, want)).toBeUndefined();
    expect(mergeModule(computed, want)).toBeUndefined();
    expect(
      addonsOf(`import { format } from "yugajs/addons";\nx.with(format, ...more);`)
    ).toBeUndefined();
    expect(addonsOf(`import * as A from "yugajs/addons";\nx.with(A["format"]);`)).toBeUndefined();

    const root = `${folder}/hand-spread`;
    write(root, "a.ts", dayjsFile(["duration"]));
    write(root, "yuga.ts", spread);
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("lacks diff, bounds");
    expect(read(`${root}/yuga.ts`)).toContain("duration) to the yuga factory");
    expect(read(`${root}/yuga.ts`).replace(/\/\/ TODO.*\n/, "")).toBe(spread);
  });

  test("mergeModule keeps a BOM", () => {
    const source = `\uFEFF${header}\nimport { yuga as base } from "yugajs";\n\nexport const yuga = base.with();\n`;
    const merged = mergeModule(source, new Map([["duration", undefined]]));
    expect(merged?.source).toBe(
      `\uFEFF${header}\nimport { yuga as base } from "yugajs";\nimport { duration } from "yugajs/addons";\n\nexport const yuga = base.with(duration);\n`
    );
    expect(mergeModule(merged!.source, new Map([["duration", undefined]]))?.added).toEqual([]);
  });

  test("mergeModule leaves a module with mixed line endings alone", () => {
    const source = `${header}\r\nimport { yuga as base } from "yugajs";\n\nexport const yuga = base.with();\r\n`;
    expect(mergeModule(source, new Map([["duration", undefined]]))).toBeUndefined();
  });

  test("main only adds a TODO to its module when it can't parse it", async () => {
    const root = `${folder}/unparsable`;
    write(root, "a.ts", dayjsFile(["duration"]));
    const text = `${header}\nexport const yuga = = ;\n`;
    const module = write(root, "yuga.ts", text);
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("left as it is");
    expect(out).toContain("lacks");
    expect(read(module).replace(/\/\/ TODO.*\n/, "")).toBe(text);
    const other = `${folder}/not-a-chain`;
    write(other, "a.ts", dayjsFile(["duration"]));
    const odd = write(other, "yuga.ts", `${header}\nexport const yuga = base;\n`);
    expect((await codemod(other)).out).toContain("left as it is");
    expect(read(odd)).toContain(`duration) to the yuga factory`);
  });

  test("main writes no module when the code doesn't use Day.js", async () => {
    const root = `${folder}/no-dayjs`;
    const source = `export const x = 1;\n`;
    const file = write(root, "a.ts", source);
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    expect(out).not.toContain("configured module");
    expect(read(file)).toBe(source);
    expect(existsSync(`${root}/yuga.ts`)).toBe(false);
    const named = await codemod(root, "--module", `${root}/lib/yuga.ts`);
    expect(named.status).toBe(0);
    expect(existsSync(`${root}/lib`)).toBe(false);
  });

  test("main adds the missing addons to a module of an earlier run, and a third run changes nothing", async () => {
    const root = `${folder}/merge`;
    write(root, "a.ts", dayjsFile(["duration"]));
    expect((await codemod(root)).status).toBe(0);
    const first = read(`${root}/yuga.ts`);
    expect(first.startsWith(header)).toBe(true);

    write(root, "b.ts", dayjsFile(["minMax"], ["isoWeek"]));
    const second = await codemod(root);
    expect(second.status).toBe(0);
    expect(second.out).toContain("Added minMax, weeks to the configured module");
    const merged = read(`${root}/yuga.ts`);
    expect(merged).toContain(`base.with(${core}, duration, minMax, weeks)`);
    expect(merged.match(/export const yuga/g)).toHaveLength(1);
    expect(merged).toContain(`import { `);
    expect(merged.match(/from "yugajs\/addons"/g)).toHaveLength(1);
    expect(merged).toContain("minMax");

    write(root, "c.ts", dayjsFile(["duration"], ["minMax"]));
    const third = await codemod(root);
    expect(third.out).toContain("has every addon the code needs");
    expect(read(`${root}/yuga.ts`)).toBe(merged);
  });

  test("main keeps the entries and tuple configs of an earlier module, and adds a config", async () => {
    const root = `${folder}/merge-tuple`;
    write(root, "a.ts", dayjsFile(["relativeTime", "{ rounding: Math.floor }"]));
    expect((await codemod(root)).status).toBe(0);
    const before = read(`${root}/yuga.ts`);
    expect(before).toContain("[relativeTime, { rounding: Math.floor }]");

    write(root, "b.ts", dayjsFile(["relativeTime", "{ rounding: Math.ceil }"], ["duration"]));
    write(root, "c.ts", dayjsFile(["calendar", "{ sameDay: 'x' }"]));
    expect((await codemod(root)).status).toBe(0);
    const after = read(`${root}/yuga.ts`);
    expect(after).toContain("[relativeTime, { rounding: Math.floor }]");
    expect(after).not.toContain("Math.ceil");
    expect(after).toContain("duration");
    expect(after).toContain("[calendar, { sameDay: 'x' }]");
    expect(after.match(/relativeTime/g)).toHaveLength(2);
    expect(after.indexOf("relativeTime")).toBe(before.indexOf("relativeTime"));
  });

  test("main --dry doesn't touch a module of an earlier run", async () => {
    const root = `${folder}/merge-dry`;
    write(root, "a.ts", dayjsFile(["duration"]));
    await codemod(root);
    const before = read(`${root}/yuga.ts`);
    write(root, "b.ts", dayjsFile(["minMax"]));
    const { out } = await codemod(root, "--dry");
    expect(out).toContain("Would add minMax");
    expect(read(`${root}/yuga.ts`)).toBe(before);
  });

  test("mergeModule adds an addons import when the module has none", () => {
    const source = `${header}\nimport { yuga as base } from "yugajs";\n\nexport const yuga = base.with();\n`;
    const merged = mergeModule(source, new Map([["duration", undefined]]));
    expect(merged?.source).toBe(
      `${header}\nimport { yuga as base } from "yugajs";\nimport { duration } from "yugajs/addons";\n\nexport const yuga = base.with(duration);\n`
    );
    expect(mergeModule("export const yuga = 1;", new Map())).toBeUndefined();
  });

  test("main reports a failing file and the run's exit code", async () => {
    const root = `${folder}/broken`;
    write(root, "a.ts", dayjsFile(["duration"]));
    write(root, "broken.ts", `import dayjs from "dayjs"; const = ;\n`);
    const { out, status } = await codemod(root, `${root}/gone`);
    expect(status).toBe(1);
    expect(out).toContain("1 failed");
  });

  test("main --dry writes nothing, not even the module", async () => {
    const root = `${folder}/dry`;
    const source = dayjsFile(["duration"]);
    const file = write(root, "a.ts", source);
    const { out, status } = await codemod(root, "--dry");
    expect(status).toBe(0);
    expect(out).toContain("Would write the configured module");
    expect(read(file)).toBe(source);
    expect((await codemod(`${root}`, "--dry", "--module", `${root}/a.ts/x.ts`)).status).toBe(0);
  });

  test("main puts the module next to the shallowest extend, then the first name", async () => {
    const root = `${folder}/first`;
    write(root, "a/deep/x.ts", dayjsFile(["duration"]));
    write(root, "z.ts", dayjsFile(["minMax"]));
    expect((await codemod(root)).status).toBe(0);
    expect(read(`${root}/yuga.ts`)).toContain(`base.with(${core}, duration, minMax)`);

    const named = `${folder}/named`;
    write(named, "b/y.ts", dayjsFile(["minMax"]));
    write(named, "a/x.ts", dayjsFile(["duration"]));
    // NOTE: The paths are given in this order, so `b` is read first.
    expect((await codemod(`${named}/b`, `${named}/a`)).status).toBe(0);
    expect(read(`${named}/a/yuga.ts`)).toContain("base.with(");

    const lines = `${folder}/lines`;
    write(lines, "a.ts", dayjsFile(["duration"], ["minMax"]));
    expect((await codemod(lines)).status).toBe(0);
    expect(read(`${lines}/yuga.ts`)).toContain(`base.with(${core}, duration, minMax)`);
  });

  test("main puts the module next to an extend, whatever the files that only need an addon", async () => {
    const root = `${folder}/needs`;
    write(root, "src/deep/x/a.ts", dayjsFile(["duration"]));
    write(
      root,
      "src/b.ts",
      `import dayjs from "dayjs";\nimport "dayjs/locale/ja";\nexport const d = dayjs().diff(dayjs());\n`
    );
    expect((await codemod(root)).status).toBe(0);
    expect(read(`${root}/src/deep/x/yuga.ts`)).toContain("duration");

    const none = `${folder}/needs-only`;
    write(none, "deep/x/a.ts", `import dayjs from "dayjs";\nexport const d = dayjs();\n`);
    write(
      none,
      "b.ts",
      `import dayjs from "dayjs";\nimport "dayjs/locale/ja";\nexport const d = dayjs();\n`
    );
    expect((await codemod(none)).status).toBe(0);
    expect(read(`${none}/yuga.ts`)).toContain("base.with(");
  });

  test("main lists the configs the module dropped", async () => {
    const root = `${folder}/conflict`;
    write(root, "a.ts", dayjsFile(["relativeTime", "{ rounding: Math.floor }"]));
    write(root, "b.ts", dayjsFile(["relativeTime", "{ rounding: Math.ceil }"]));
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    expect(out).toContain("Not carried over to the module:");
    expect(out).toContain("the config of relativeTime at b.ts:3 was dropped");
    expect(read(`${root}/yuga.ts`)).toContain(
      "// TODO(yuga): the config of relativeTime at b.ts:3"
    );
  });

  test("main treats a module that can't be read as hand-written", async () => {
    if (process.getuid?.() === 0) {
      return;
    }
    const root = `${folder}/unreadable`;
    write(root, "a.ts", dayjsFile(["duration"]));
    const module = write(root, "yuga.ts", "x");
    chmodSync(module, 0o000);
    const { out, status } = await codemod(root);
    chmodSync(module, 0o644);
    // NOTE: The run itself fails on the unreadable file, the codemod doesn't throw.
    expect(status).toBe(1);
    expect(out).not.toContain("@yugajs/codemod failed:");
    expect(out).toContain("left untouched");
    expect(read(module)).toBe("x");
  });
});

const project = (name: string, files: Record<string, string>): string => {
  const root = `${folder}/${name}`;
  for (const [path, text] of Object.entries(files)) {
    write(root, path, text);
  }
  return root;
};

const extendsUtc = `import dayjs from "dayjs";\nimport utc from "dayjs/plugin/utc";\ndayjs.extend(utc);\n`;
const uses = (from: string): string =>
  `import d from "${from}";\nexport const s = d.isDayjs(d().tz());\n`;

describe("main, Day.js through local modules", () => {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  // NOTE: Importers come before and after the wrapper in the run's order.
  test("main follows default, named, renamed, star and chained re-exports", async () => {
    const root = project("wrappers", {
      "m/date.ts": `${extendsUtc}export default dayjs;\nexport const named = dayjs;\nexport { dayjs as renamed };\n`,
      "m/chain/index.ts": `export { default } from "../date";\nexport { default as again } from "../date.js";\nexport * from "../date";\n`,
      "m/chain/top.ts": `export * from ".";\nimport d from ".";\nconst alias = d;\nexport default alias;\n`,
      "a-default.ts": uses("./m/date"),
      "z-default.ts": uses("./m/date"),
      "named.ts": `import { named, renamed as r } from "./m/date";\nexport const s = [named.isDayjs(1), r().toISOString(true)];\n`,
      "index.ts": uses("./m/chain"),
      "again.ts": `import { again, named } from "./m/chain/top";\nexport const s = [again.isDayjs(1), named.isDayjs(2)];\n`,
      "top.ts": uses("./m/chain/top"),
      "shadow.ts": `import d from "./m/date";\nexport const f = (d: Date) => d.toString();\nexport const s = d.isDayjs(1);\n`,
    });
    const { out, status } = await codemod(root);
    expect(status).toBe(0);
    for (const file of ["a-default", "z-default", "index", "top"]) {
      const text = read(`${root}/${file}.ts`);
      expect(text).toContain("d.isYuga(");
      expect(text).toContain("tz() without a zone");
    }
    expect(read(`${root}/named.ts`)).toContain("named.isYuga(1)");
    expect(read(`${root}/named.ts`)).toContain("toISOString(true) keeps");
    expect(read(`${root}/again.ts`)).toContain("[again.isYuga(1), named.isYuga(2)]");
    expect(read(`${root}/shadow.ts`)).not.toContain("toUTCString");
    expect(out).not.toContain("wrapper-");
  });

  test("main follows CommonJS wrappers", async () => {
    const root = project("wrappers-cjs", {
      "one.cjs": `const dayjs = require("dayjs");\nmodule.exports = dayjs;\n`,
      "two.cjs": `module.exports = require("./one.cjs");\n`,
      "bag.cjs": `const dayjs = require("./two.cjs");\nmodule.exports = { dayjs };\nexports.other = dayjs;\n`,
      "a.cjs": `const d = require("./two.cjs");\nexports.s = d.isDayjs(1);\n`,
      "b.cjs": `const { dayjs, other: o } = require("./bag.cjs");\nexports.s = [dayjs.isDayjs(1), o.isDayjs(2)];\n`,
      "c.cjs": `const o = require("./bag.cjs").other;\nexports.s = o.isDayjs(1);\n`,
    });
    const { status } = await codemod(root);
    expect(status).toBe(0);
    expect(read(`${root}/a.cjs`)).toContain("d.isYuga(1)");
    expect(read(`${root}/b.cjs`)).toContain("[dayjs.isYuga(1), o.isYuga(2)]");
    expect(read(`${root}/c.cjs`)).toContain("o.isYuga(1)");
  });

  test("main follows tsconfig paths, and flags an alias it can't resolve", async () => {
    const root = project("aliases", {
      "tsconfig.json": `{\n  // aliases\n  "compilerOptions": { "paths": { "@/*": ["./src/*"], } },\n}\n`,
      "src/date.ts": `${extendsUtc}export default dayjs;\n`,
      "src/a.ts": uses("@/date"),
      "src/b.ts": uses("~/date"),
    });
    const { out } = await codemod(`${root}/src`);
    expect(read(`${root}/src/a.ts`)).toContain("d.isYuga(");
    expect(read(`${root}/src/b.ts`)).toContain(`"~/date" couldn't be resolved`);
    expect(out).toContain("wrapper-unresolved");
  });

  test("main flags what it can't follow, and a wrapper outside the run", async () => {
    const root = project("opaque", {
      "lib/date.ts": `${extendsUtc}export default dayjs;\n`,
      "lib/bag.ts": `import dayjs from "dayjs";\nexport const tools = { dayjs };\nexport const get = () => dayjs;\n`,
      "src/a.ts": `import { tools, get } from "../lib/bag";\nimport * as all from "../lib/date";\nexport const s = [tools, get, all, import("../lib/date")];\n`,
      "src/b.ts": uses("../lib/date"),
    });
    const { out } = await codemod(`${root}/src`, `${root}/lib/bag.ts`);
    expect(read(`${root}/src/a.ts`)).toContain("in a way the codemod can't follow");
    expect(read(`${root}/src/b.ts`)).toContain("isn't in this run");
    expect(read(`${root}/src/b.ts`)).toContain("d.isDayjs(");
    expect(out).toContain("wrapper-outside");
  });

  test.each([
    [
      "a TypeScript file in the run",
      { "a.cjs": extendsUtc, "src/b.ts": "export const b = 1;\n" },
      ".",
    ],
    [
      "a tsconfig that covers TypeScript files",
      { "tsconfig.json": "{}", "js/a.jsx": extendsUtc, "src/b.ts": "export const b = 1;\n" },
      "js",
    ],
  ])("main writes yuga.ts with %s", async (name, files, path) => {
    const root = project(name.replaceAll(" ", "-"), files);
    const { out } = await codemod(`${root}/${path}`);
    expect(out).toMatch(/Wrote the configured module .*yuga\.ts/);
  });

  test("main writes yuga.js in a JavaScript project with a config file in TypeScript", async () => {
    const root = project("javascript", {
      "tsconfig.json": "{}",
      "vite.config.ts": "export default {};\n",
      "types.d.ts": "declare const a: number;\n",
      "src/a.js": extendsUtc,
    });
    await codemod(`${root}/src`);
    expect(existsSync(`${root}/src/yuga.js`)).toBe(true);
  });

  test("main keeps the yuga.js an earlier run wrote", async () => {
    const root = project("earlier", { "a.js": extendsUtc });
    await codemod(root);
    write(root, "b.ts", `import dayjs from "dayjs";\nexport const d = dayjs();\n`);
    write(root, "a.js", extendsUtc);
    const { out } = await codemod(root);
    expect(out).toContain("yuga.js");
    expect(existsSync(`${root}/yuga.ts`)).toBe(false);
  });
});

const manifest = (fields: object): string => JSON.stringify(fields);

describe("main, workspaces and files outside the run", () => {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  const wrapper = `${extendsUtc}export default dayjs;\n`;

  test.each([
    ["npm", { "package.json": manifest({ workspaces: ["packages/*", "!packages/skip"] }) }],
    ["yarn", { "package.json": manifest({ workspaces: { packages: ["./packages/**"] } }) }],
    [
      "pnpm",
      {
        "pnpm-workspace.yaml":
          "packages:\n  # libraries\n  - 'packages/*'\n  - \"!packages/skip\"\n",
      },
    ],
  ])("main resolves a %s workspace package by its name", async (tool, rootFiles) => {
    const root = project(`workspace-${tool}`, {
      ...(rootFiles as Record<string, string>),
      "packages/main/package.json": manifest({ name: "@acme/main", main: "index.ts" }),
      "packages/main/index.ts": wrapper,
      "packages/built/package.json": manifest({
        name: "built",
        main: "./dist/index.js",
        types: "./dist/index.d.ts",
      }),
      "packages/built/src/index.ts": wrapper,
      "packages/exported/package.json": manifest({
        name: "@acme/exported",
        exports: {
          ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
          "./sub/*": "./src/*.ts",
        },
      }),
      "packages/exported/src/index.ts": wrapper,
      "packages/exported/src/day.ts": wrapper,
      "packages/app/package.json": manifest({ name: "app" }),
      "packages/app/a.ts": uses("@acme/main"),
      "packages/app/b.ts": uses("built"),
      "packages/app/c.ts": uses("@acme/exported"),
      "packages/app/d.ts": uses("@acme/exported/sub/day"),
    });
    await codemod(`${root}/packages`);
    for (const file of ["a", "b", "c", "d"]) {
      expect(read(`${root}/packages/app/${file}.ts`)).toContain("d.isYuga(");
    }
  });

  test("main names the importers of a package it can't resolve to source", async () => {
    const root = project("workspace-unresolved", {
      "package.json": manifest({ workspaces: ["packages/*"] }),
      "packages/odd/package.json": manifest({ name: "odd", main: "./generated/none.js" }),
      "packages/odd/code/date.ts": wrapper,
      "packages/app/a.ts": uses("odd"),
    });
    const { out } = await codemod(`${root}/packages`);
    expect(out).toContain("weren't converted, check them:");
    expect(out).toMatch(/app\/a\.ts:1 \(wrapper-unresolved\)/);
  });

  test("main names the importers outside the run, and a later run converts them", async () => {
    const root = project("outside", {
      "package.json": manifest({ name: "outside" }),
      "src/lib/date.ts": wrapper,
      "src/app/a.ts": uses("../lib/date"),
      "src/app/again.ts": `export { default } from "../lib/date";\n`,
      "src/app/b.ts": uses("./again"),
      "src/app/plugin.ts": `import d from "../lib/date";\nimport duration from "dayjs/plugin/duration";\nd.extend(duration);\n`,
      "src/app/none.ts": `export const n = 1;\n`,
    });
    const first = await codemod(`${root}/src/lib`);
    expect(first.out).toContain("Not converted: 4 files outside the paths import");
    const command = /npx @yugajs\/codemod (.*) --module (\S+)/.exec(first.out)!;
    expect(command[1]!.split(" ")).toHaveLength(4);
    const second = await codemod(...command[1]!.split(" "), "--module", command[2]!);
    expect(second.status).toBe(0);
    expect(second.out).not.toContain("wrapper-");
    expect(second.out).not.toContain("Not converted");
    expect(read(`${root}/src/app/a.ts`)).toContain("d.isYuga(");
    expect(read(`${root}/src/app/b.ts`)).toContain("d.isYuga(");
    expect(read(`${root}/src/lib/yuga.ts`)).toContain("duration");
  });

  test("a later run without --module follows a converted wrapper", async () => {
    const root = project("later", { "date.ts": wrapper, "a.ts": uses("./date") });
    await codemod(`${root}/date.ts`);
    await codemod(`${root}/a.ts`);
    expect(read(`${root}/a.ts`)).toContain("d.isYuga(");
  });

  test("a later run flags Day.js's getters and setters of a converted wrapper", async () => {
    const root = project("later-fields", {
      "date.ts": wrapper,
      "a.ts": `import d from "./date";\nexport const a = d().month(1);\nexport const b = d().year();\n`,
    });
    await codemod(`${root}/date.ts`);
    await codemod(`${root}/a.ts`);
    expect(read(`${root}/a.ts`).split("TODO(yuga):")).toHaveLength(3);
  });
});

const plugin = (name: string): string =>
  `import dayjs from "dayjs";\nimport ${name} from "dayjs/plugin/${name}";\ndayjs.extend(${name});\n`;
const plain = (body: string): string => `import dayjs from "dayjs";\nexport const s = ${body};\n`;

const workspace = (name: string, files: Record<string, string>): string =>
  project(name, {
    "package.json": manifest({ workspaces: ["packages/*"] }),
    ...Object.fromEntries(
      ["a", "b", "c"].map((each) => [
        `packages/${each}/package.json`,
        manifest({ name: `@acme/${each}` }),
      ])
    ),
    ...files,
  });

describe("main, a module for each package", () => {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  test("main writes each package its own module, with what it uses of the others' plugins", async () => {
    const root = workspace("per-package", {
      "packages/a/src/index.ts": plain(`dayjs().fromNow()`),
      "packages/b/src/index.ts": `${plugin("isBetween")}export const b = dayjs().isBetween(1, 2);\n`,
      "packages/c/src/index.ts":
        plugin("relativeTime") + plugin("duration").replace(/^import dayjs.*\n/, ""),
    });
    const { status } = await codemod(`${root}/packages`);
    expect(status).toBe(0);
    const modules = ["a", "b", "c"].map((each) => read(`${root}/packages/${each}/src/yuga.ts`));
    for (const each of ["a", "b", "c"]) {
      expect(read(`${root}/packages/${each}/src/index.ts`)).not.toContain("../");
    }
    expect(modules[0]).toContain("relativeTime");
    expect(modules[0]).not.toMatch(/duration|isBetween|TODO/);
    expect(modules[1]).toContain("isBetween");
    expect(modules[1]).not.toMatch(/relativeTime|duration/);
    expect(modules[2]).toContain("duration");
    expect(modules[2]).not.toContain("isBetween");
    const again = await codemod(`${root}/packages`);
    expect(again.out).toContain("Changed 0 files");
    expect(["a", "b", "c"].map((each) => read(`${root}/packages/${each}/src/yuga.ts`))).toEqual(
      modules
    );
  });

  test("main says when it can't know whether a package needs a plugin", async () => {
    const root = workspace("per-package-unsure", {
      "packages/a/src/index.ts": plain(`(f: string) => dayjs().format(f)`),
      "packages/b/src/index.ts": plugin("advancedFormat"),
    });
    const { out } = await codemod(`${root}/packages`);
    expect(read(`${root}/packages/a/src/yuga.ts`)).toMatch(/TODO\(yuga\): advancedFormat/);
    expect(out).toContain("can't be known");
  });

  test("main keeps the import of a package's wrapper, and adds to its module what importers extend", async () => {
    const root = workspace("per-package-wrapper", {
      "packages/c/index.ts": `${plugin("utc")}export default dayjs;\n`,
      "packages/a/package.json": manifest({
        name: "@acme/a",
        dependencies: { "@acme/c": "*" },
      }),
      "packages/a/index.ts": `import d from "@acme/c";\nimport duration from "dayjs/plugin/duration";\nd.extend(duration);\nexport const s = d().diff(d());\n`,
      "packages/c/package.json": manifest({ name: "@acme/c", main: "index.ts" }),
    });
    await codemod(`${root}/packages`);
    expect(read(`${root}/packages/a/index.ts`)).toContain(`from "@acme/c"`);
    expect(existsSync(`${root}/packages/a/yuga.ts`)).toBe(false);
    expect(read(`${root}/packages/c/yuga.ts`)).toContain("duration");
  });

  test("a later run over the importers adds to the module of the wrapper they use", async () => {
    const root = workspace("per-package-later", {
      "packages/c/index.ts": `${plugin("utc")}export default dayjs;\n`,
      "packages/c/package.json": manifest({ name: "@acme/c", main: "index.ts" }),
      "packages/a/index.ts": `import d from "@acme/c";\nimport duration from "dayjs/plugin/duration";\nd.extend(duration);\n`,
      "packages/b/index.ts": uses("@acme/c"),
    });
    await codemod(`${root}/packages/c`);
    await codemod(`${root}/packages/a`, `${root}/packages/b`);
    expect(read(`${root}/packages/c/yuga.ts`)).toContain("duration");
    expect(existsSync(`${root}/packages/a/yuga.ts`)).toBe(false);
  });

  test("a later run over a folder of a package adds to that package's module", async () => {
    const root = workspace("per-package-folder", {
      "packages/a/src/index.ts": plain("dayjs()"),
      "packages/b/src/index.ts": plain("dayjs()"),
    });
    await codemod(`${root}/packages`);
    const other = read(`${root}/packages/a/src/yuga.ts`);
    write(root, "packages/b/src/more/x.ts", `${plugin("duration")}export const x = dayjs();\n`);
    await codemod(`${root}/packages/b/src/more`);
    expect(read(`${root}/packages/b/src/yuga.ts`)).toContain("duration");
    expect(read(`${root}/packages/a/src/yuga.ts`)).toBe(other);
    expect(existsSync(`${root}/packages/b/src/more/yuga.ts`)).toBe(false);
  });

  test("--module is its own package's module only", async () => {
    const root = workspace("per-package-given", {
      "packages/a/src/index.ts": plain("dayjs()"),
      "packages/b/src/index.ts": plain("dayjs()"),
    });
    await codemod(`${root}/packages`, "--module", `${root}/packages/b/shared.ts`);
    expect(read(`${root}/packages/b/src/index.ts`)).toContain(`from "../shared"`);
    expect(read(`${root}/packages/a/src/index.ts`)).toContain(`from "./yuga"`);
  });
});

const extending = (load: string): string =>
  `import dayjs from "dayjs";\n${load}\ndayjs.extend(shout);\n`;

describe("main, a custom plugin of another package", () => {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  const calling = `import dayjs from "dayjs";\nexport const loud = () => (dayjs() as any).shout();\nexport const made = (d: any) => d.make();\n`;
  const sample = (name: string, files: Record<string, string>): string =>
    workspace(name, {
      "packages/a/src/date.ts": calling,
      "packages/a/src/plain.ts": `export const quiet = (d: any) => d.shout();\n`,
      "packages/b/src/date.ts": `import dayjs from "dayjs";\nexport const day = dayjs().format("YYYY");\n`,
      ...files,
    });

  test.each([
    [
      "in the setup file",
      {
        "packages/c/src/setup.ts": extending(
          `const shout = (_o: unknown, C: any, f: any) => {\n  C.prototype.shout = function () {};\n  f.make = () => 1;\n};`
        ),
      },
    ],
    [
      "in a module of its own",
      {
        "packages/c/src/setup.ts": extending(`import shout from "./shout";`),
        "packages/c/src/shout.ts": `export default function (_o: unknown, C: any, f: any) {\n  const proto = C.prototype as any;\n  proto.shout = function () {};\n  Object.assign(f, { make: () => 1 });\n}\n`,
      },
    ],
  ])("main flags the calls of a plugin's methods, read %s", async (name, files) => {
    const root = sample(`custom-${name.replaceAll(" ", "-")}`, files);
    const { out } = await codemod(`${root}/packages`);
    for (const path of ["date", "plain"]) {
      expect(read(`${root}/packages/a/src/${path}.ts`)).toMatch(/TODO\(yuga\): .*shout.*setup\.ts/);
    }
    expect(read(`${root}/packages/a/src/date.ts`)).toMatch(/TODO\(yuga\): make\(\)/);
    expect(read(`${root}/packages/b/src/date.ts`)).not.toContain("TODO");
    expect(read(`${root}/packages/b/src/yuga.ts`)).not.toContain("shout");
    expect(out).toContain("3 x custom-plugin");
    const texts = (): string[] =>
      ["a/src/date.ts", "a/src/plain.ts", "a/src/yuga.ts", "b/src/yuga.ts"].map((path) =>
        read(`${root}/packages/${path}`)
      );
    const before = texts();
    const again = await codemod(`${root}/packages`);
    expect(again.out).toContain("Changed 0 files");
    expect(texts()).toEqual(before);
  });

  test("main puts a TODO in the modules that may share a plugin it can't read", async () => {
    const root = sample("custom-unknown", {
      "packages/c/src/setup.ts": extending(`import shout from "dayjs-shout";`),
    });
    const { out } = await codemod(`${root}/packages`);
    for (const each of ["a", "b"]) {
      expect(read(`${root}/packages/${each}/src/yuga.ts`)).toMatch(
        /TODO\(yuga\): the plugin `shout`.*setup\.ts:3/
      );
    }
    expect(out).toContain("2 x custom-plugin");
  });

  test("main leaves a package that imports the setup to the TODO there", async () => {
    const root = sample("custom-imported", {
      "packages/a/src/date.ts": `import "@acme/c/src/setup";\n${calling}`,
      "packages/c/src/setup.ts": extending(
        `const shout = (_o: unknown, C: any) => {\n  C.prototype.shout = () => 1;\n};`
      ),
    });
    const { out } = await codemod(`${root}/packages`);
    expect(out).not.toContain("custom-plugin");
  });
});

const config = (compilerOptions: object, fields: object = {}): string =>
  JSON.stringify({ compilerOptions, ...fields });

describe("main, the extension of the module's import", () => {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  });
  afterAll(() => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true, force: true });
  });

  const day = `import dayjs from "dayjs";\nexport const d = dayjs();\n`;
  const esm = JSON.stringify({ type: "module" });

  test.each([
    [
      "nodenext in an ES module package",
      { "package.json": esm, "tsconfig.json": config({ module: "NodeNext" }) },
      "a.ts",
      "./yuga.js",
    ],
    [
      "node16 resolution and a .mts file",
      { "tsconfig.json": config({ moduleResolution: "node16" }) },
      "a.mts",
      "./yuga.js",
    ],
    [
      "nodenext in a CommonJS package",
      { "package.json": "{}", "tsconfig.json": config({ module: "nodenext" }) },
      "a.ts",
      "./yuga",
    ],
    [
      "a bundler",
      {
        "package.json": esm,
        "tsconfig.json": config({ module: "esnext", moduleResolution: "bundler" }),
      },
      "a.ts",
      "./yuga",
    ],
    [
      "an extended config",
      {
        "package.json": esm,
        "base.json": config({ module: "node20" }),
        "tsconfig.json": config({ strict: true }, { extends: "./base" }),
      },
      "a.ts",
      "./yuga.js",
    ],
    [
      "a config of an installed package",
      {
        "package.json": esm,
        "node_modules/@tsconfig/node/tsconfig.json": config({ module: "nodenext" }),
        "tsconfig.json": config({}, { extends: ["@tsconfig/node/tsconfig.json"] }),
      },
      "a.ts",
      "./yuga.js",
    ],
    [
      "a referenced config",
      {
        "package.json": esm,
        "tsconfig.json": config({}, { files: [], references: [{ path: "./tsconfig.app.json" }] }),
        "tsconfig.app.json": config({ module: "nodenext" }),
      },
      "a.ts",
      "./yuga.js",
    ],
  ])("main imports the module as %s needs", async (name, files, file, specifier) => {
    const root = project(`extension ${name}`.replaceAll(/\W+/g, "-"), {
      ...(files as Record<string, string>),
      [file]: day,
    });
    await codemod(`${root}/${file}`);
    expect(read(`${root}/${file}`)).toContain(`from "${specifier}";`);
  });

  test.each([
    ["extensions", `import "./other.js";\n`, {}, "./yuga.js"],
    ["none", `import "./other";\n`, { module: "nodenext" }, "./yuga"],
    ["TypeScript's", `import "./other.ts";\n`, { allowImportingTsExtensions: true }, "./yuga.ts"],
  ])("main follows the file's own imports with %s", async (name, imported, options, specifier) => {
    const root = project(`own-${name.replaceAll(/\W+/g, "-")}`, {
      "package.json": esm,
      "tsconfig.json": config(options),
      "other.ts": "export {};\n",
      "a.ts": `${imported}${day}`,
    });
    await codemod(`${root}/a.ts`);
    expect(read(`${root}/a.ts`)).toContain(`from "${specifier}";`);
  });

  test("main follows the TypeScript extensions of the other files", async () => {
    const root = project("own-others", {
      "package.json": esm,
      "tsconfig.json": config({ module: "nodenext", allowImportingTsExtensions: true }),
      "other.ts": "export {};\n",
      "b.ts": `import "./other.ts";\n`,
      "a.ts": day,
    });
    await codemod(root);
    expect(read(`${root}/a.ts`)).toContain(`from "./yuga.ts";`);
  });
});
