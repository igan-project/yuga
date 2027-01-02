import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test, vi } from "vitest";

import { header } from "../src/module.ts";
import { addonsImport, core } from "./helpers.ts";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const folder = mkdtempSync(`${tmpdir()}/yugajs-migrate-`);
const source = `import dayjs from "dayjs";\nexport const s = dayjs().toISOString(true);\n`;

const yugaCodemod = (...args: string[]): { stdout: string; status: number | null } => {
  const { stdout, status } = spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
  });
  return { stdout, status };
};

const setup = (name: string): string => {
  const root = `${folder}/${name}`;
  mkdirSync(`${root}/src/lib`, { recursive: true });
  mkdirSync(`${root}/node_modules/dep`, { recursive: true });
  writeFileSync(`${root}/src/a.ts`, `import dayjs from "dayjs";\nexport const a = dayjs();\n`);
  writeFileSync(
    `${root}/src/lib/b.ts`,
    [
      `import dayjs from "dayjs";`,
      `import duration from "dayjs/plugin/duration";`,
      `import arraySupport from "dayjs/plugin/arraySupport";`,
      `dayjs.extend(duration);`,
      `dayjs.extend(arraySupport);`,
      `export const b = dayjs.duration(1);`,
      ``,
    ].join("\n")
  );
  writeFileSync(
    `${root}/src/lib/c.ts`,
    [
      `import dayjs from "dayjs";`,
      `import objectSupport from "dayjs/plugin/objectSupport";`,
      `dayjs.extend(objectSupport);`,
      `export const c = dayjs();`,
      ``,
    ].join("\n")
  );
  writeFileSync(
    `${root}/node_modules/dep/index.js`,
    `import dayjs from "dayjs";\ndayjs.extend(x);\n`
  );
  return root;
};

describe("cli", () => {
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("prints the usage without paths", () => {
    const { stdout, status } = yugaCodemod();
    expect(status).toBe(1);
    expect(stdout).toContain("Usage: npx @yugajs/codemod <paths...> [--module <path>] [--dry]");
  });

  test("--dry changes nothing, a run rewrites the files and reports the TODOs", () => {
    mkdirSync(`${folder}/src`);
    mkdirSync(`${folder}/node_modules/dep`, { recursive: true });
    writeFileSync(`${folder}/src/a.ts`, source);
    writeFileSync(`${folder}/src/none.js`, "export const x = 1;\n");
    writeFileSync(`${folder}/node_modules/dep/index.js`, source);

    const dry = yugaCodemod(folder, "--dry");
    expect(dry.status).toBe(0);
    expect(dry.stdout).toContain("Would change 1 file, 1 unchanged, 0 failed.");
    expect(readFileSync(`${folder}/src/a.ts`, "utf8")).toBe(source);

    const real = yugaCodemod(folder);
    expect(real.stdout).toContain("Changed 1 file, 2 unchanged, 0 failed.");
    expect(real.stdout).toContain("line 2: toISOString(true)");
    expect(real.stdout).toContain("1 TODO(yuga) comment to review:");
    expect(real.stdout).toContain("remove dayjs and add yugajs");
    const output = readFileSync(`${folder}/src/a.ts`, "utf8");
    expect(output).toContain(`import { yuga } from "./yuga";`);
    expect(readFileSync(`${folder}/node_modules/dep/index.js`, "utf8")).toBe(source);

    // Running again changes nothing.
    expect(yugaCodemod(folder).stdout).toContain("Changed 0 files, 3 unchanged, 0 failed.");
    expect(readFileSync(`${folder}/src/a.ts`, "utf8")).toBe(output);
  });

  test("the bin is a thin wrapper of main, which sets the exit code", async () => {
    const argv = process.argv;
    const exitCode = process.exitCode;
    process.argv = [process.execPath, cli, "--help"];
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      await import("../src/cli.ts");
      expect(process.exitCode).toBe(0);
      expect(write).toHaveBeenCalledWith(expect.stringContaining("Usage: npx @yugajs/codemod"));
    } finally {
      write.mockRestore();
      process.argv = argv;
      process.exitCode = exitCode;
    }
  });

  test("runs through a symlink, as a bin does", () => {
    const link = `${folder}/bin-link.ts`;
    symlinkSync(cli, link);
    const { stdout, status } = spawnSync(process.execPath, [link], {
      encoding: "utf8",
    });
    expect(status).toBe(1);
    expect(stdout).toContain("Usage: npx @yugajs/codemod");
  });

  describe("the configured module", () => {
    test("one module next to the first extend, every file imports it", () => {
      const root = setup("default");
      const dry = yugaCodemod(root, "--dry");
      expect(dry.stdout).toContain("Would write the configured module");
      expect(existsSync(`${root}/src/lib/yuga.ts`)).toBe(false);

      const real = yugaCodemod(root);
      expect(real.status).toBe(0);
      expect(real.stdout).toContain(`Wrote the configured module`);
      expect(real.stdout).toContain(`${root}/src/lib/yuga.ts`);
      expect(readFileSync(`${root}/src/lib/yuga.ts`, "utf8")).toBe(
        [
          header,
          `import { yuga as base } from "yugajs";`,
          addonsImport("duration", "inputs"),
          ``,
          `export const yuga = base.with(${core}, duration, inputs);`,
          `export type Yuga = import("yugajs").yuga.Of<typeof yuga>["Yuga"];`,
          ``,
        ].join("\n")
      );
      expect(readFileSync(`${root}/src/a.ts`, "utf8")).toContain(
        `import { yuga } from "./lib/yuga";`
      );
      expect(readFileSync(`${root}/src/lib/b.ts`, "utf8")).toContain(
        `import { yuga } from "./yuga";`
      );
      expect(readFileSync(`${root}/src/lib/b.ts`, "utf8")).not.toContain("extend");
      expect(readFileSync(`${root}/node_modules/dep/index.js`, "utf8")).toContain("extend(x)");

      // Running again changes nothing, the module is not overwritten.
      expect(yugaCodemod(root).stdout).toContain("Changed 0 files");
    });

    test("--module chooses the path, and makes a module even with no extend", () => {
      const root = setup("chosen");
      const module = `${root}/config/yuga.js`;
      mkdirSync(`${root}/config`);
      expect(yugaCodemod(`${root}/src`, "--module", module).status).toBe(0);
      expect(readFileSync(module, "utf8")).toContain(
        `export const yuga = base.with(${core}, duration, inputs);`
      );
      expect(readFileSync(`${root}/src/a.ts`, "utf8")).toContain(
        `import { yuga } from "../config/yuga.js";`
      );

      const bare = `${folder}/bare`;
      mkdirSync(bare);
      writeFileSync(`${bare}/a.ts`, source);
      expect(yugaCodemod(bare, "-m", `${bare}/yuga.ts`).status).toBe(0);
      expect(readFileSync(`${bare}/yuga.ts`, "utf8")).toContain(
        `export const yuga = base.with(${core});`
      );
      expect(readFileSync(`${bare}/a.ts`, "utf8")).toContain(`import { yuga } from "./yuga";`);
    });

    test("a module that exists with other content is left alone and reported", () => {
      const root = setup("exists");
      writeFileSync(`${root}/src/lib/yuga.ts`, "export const mine = 1;\n");
      const { stdout, status } = yugaCodemod(root);
      expect(status).toBe(1);
      expect(stdout).toContain("left untouched");
      expect(stdout).toContain("Warning: the converted files import it");
      expect(readFileSync(`${root}/src/lib/yuga.ts`, "utf8")).toBe("export const mine = 1;\n");
    });

    test("a file that doesn't parse is reported by the run, a missing path is ignored", () => {
      const root = setup("broken");
      writeFileSync(`${root}/src/broken.ts`, `import dayjs from "dayjs"; const = ;\n`);
      const { stdout, status } = yugaCodemod(root, `${root}/missing`);
      expect(status).toBe(1);
      expect(stdout).toContain("1 failed");
      expect(readFileSync(`${root}/src/lib/yuga.ts`, "utf8")).toContain("base.with(");
    });

    test("JavaScript files make a .js module", () => {
      const root = `${folder}/js`;
      mkdirSync(root);
      writeFileSync(
        `${root}/a.js`,
        `import dayjs from "dayjs";\nimport minMax from "dayjs/plugin/minMax";\ndayjs.extend(minMax);\n`
      );
      yugaCodemod(root);
      expect(readFileSync(`${root}/yuga.js`, "utf8")).toContain(`base.with(${core}, minMax)`);
    });
  });
});

test("--upgrade lists the properties of unknown type last, in one line per file", () => {
  const root = `${folder}/upgrade-members`;
  mkdirSync(root, { recursive: true });
  writeFileSync(
    `${root}/a.ts`,
    [
      `import { yuga } from "yugajs";`,
      `export const f = (row) => yuga(row.at);`,
      `export const g = (at) => yuga(at);`,
      `export const h = (row) => yuga(row.to).endOf("day");`,
      ``,
    ].join("\n")
  );
  const { stdout } = yugaCodemod(root, "--upgrade");
  expect(stdout).toMatch(/a\.ts: may be an object or array: lines 2, 4\n/);
  expect(stdout.indexOf("a.ts:3")).toBeGreaterThan(-1);
  expect(stdout.indexOf("a.ts:3")).toBeLessThan(stdout.indexOf("may be an object"));
  expect(stdout).not.toContain("a.ts:2");
  // NOTE: Another reason of a line leaves this one.
  expect(stdout).toContain("a.ts:4");
});
