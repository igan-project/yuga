import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { main } from "../src/main.ts";
import { core } from "./helpers.ts";

const folder = mkdtempSync(`${tmpdir()}/yugajs-codemod-main-`);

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
    expect(written.join("")).toContain("Usage: yugajs-codemod");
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
    expect(none.out).toContain("Usage: yugajs-codemod <paths...>");
    const help = await codemod("--help");
    expect(help.status).toBe(0);
    expect(help.out).toContain("Usage: yugajs-codemod");
  });

  test("main reports an unknown option and never throws", async () => {
    const { out, status } = await codemod("--nope", folder);
    expect(status).toBe(1);
    expect(out).toContain("yugajs-codemod failed:");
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

  test("main stops when a module with other content exists, and accepts the same content", async () => {
    const root = `${folder}/exists`;
    const file = write(root, "src/a.ts", dayjsFile(["duration"]));
    const module = write(root, "src/yuga.ts", "export const mine = 1;\n");
    const stopped = await codemod(root);
    expect(stopped.status).toBe(1);
    expect(stopped.out).toContain("already exists: choose another path with --module");
    expect(read(module)).toBe("export const mine = 1;\n");
    expect(read(file)).toContain(`from "dayjs"`);

    rmSync(module);
    expect((await codemod(root)).status).toBe(0);
    expect((await codemod(root)).out).toContain("Changed 0 files");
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

  test("main reports a module that can't be read", async () => {
    if (process.getuid?.() === 0) {
      return;
    }
    const root = `${folder}/unreadable`;
    write(root, "a.ts", dayjsFile(["duration"]));
    const module = write(root, "yuga.ts", "x");
    chmodSync(module, 0o000);
    const { out, status } = await codemod(root);
    chmodSync(module, 0o644);
    expect(status).toBe(1);
    expect(out).toContain("yugajs-codemod failed:");
  });
});
