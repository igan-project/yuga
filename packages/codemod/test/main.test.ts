import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { main } from "../src/main.ts";
import { addonsOf, mergeModule } from "../src/merge.ts";
import { header } from "../src/module.ts";
import { core } from "./helpers.ts";

const folder = mkdtempSync(`${tmpdir()}/yugajs-migrate-main-`);

const codemod = async (...args: string[]): Promise<{ out: string; status: number }> => {
  let out = "";
  const status = await main(args, (text) => {
    out += text;
  });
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

  test("main writes to stdout by default", async () => {
    const written: string[] = [];
    vi.mocked(process.stdout.write).mockImplementationOnce((text) => {
      written.push(String(text));
      return true;
    });
    expect(await main(["--help"])).toBe(0);
    expect(written.join("")).toContain("Usage: npx @yugajs/codemod");
  });

  test("main skips node_modules and other file types, and counts one TODO as a comment", async () => {
    const root = `${folder}/skips`;
    write(root, "a.ts", `import dayjs from "dayjs";\nexport const s = dayjs().toString();\n`);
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
export const a = dayjs().toString();
export const b = dayjs().toISOString(true);
export const c = dayjs().toISOString(true);
`
    );
    const { out } = await codemod(root);
    expect(out).toContain("3 TODO(yuga) comments to review:");
    expect(out.indexOf("2 x iso-string")).toBeLessThan(out.indexOf("1 x to-string"));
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
    expect(out).toContain("duration)");
    expect(read(`${root}/yuga.ts`)).toBe(spread);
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

  test("main treats a module it can't parse as hand-written", async () => {
    const root = `${folder}/unparsable`;
    write(root, "a.ts", dayjsFile(["duration"]));
    const text = `${header}\nexport const yuga = = ;\n`;
    const module = write(root, "yuga.ts", text);
    const { out, status } = await codemod(root);
    expect(status).toBe(1);
    expect(out).toContain("left untouched");
    expect(out).toContain("lacks");
    expect(read(module)).toBe(text);
    const other = `${folder}/not-a-chain`;
    write(other, "a.ts", dayjsFile(["duration"]));
    const odd = write(other, "yuga.ts", `${header}\nexport const yuga = base;\n`);
    expect((await codemod(other)).out).toContain("left untouched");
    expect(read(odd)).toBe(`${header}\nexport const yuga = base;\n`);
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
