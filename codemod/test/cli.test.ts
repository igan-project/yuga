import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, test } from "vitest";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const folder = mkdtempSync(`${tmpdir()}/yugajs-codemod-`);
const source = `import dayjs from "dayjs";\nexport const s = dayjs().toString();\n`;

const yugaCodemod = (...args: string[]): { stdout: string; status: number | null } => {
  const { stdout, status } = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  return { stdout, status };
};

describe("cli", () => {
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  test("prints the usage without paths", () => {
    const { stdout, status } = yugaCodemod();
    expect(status).toBe(1);
    expect(stdout).toContain("Usage: yugajs-codemod <paths...> [--dry]");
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
    expect(real.stdout).toContain("Changed 1 file, 1 unchanged, 0 failed.");
    expect(real.stdout).toContain("line 2: toString()");
    expect(real.stdout).toContain("1 TODO(yuga) comment to review:");
    expect(real.stdout).toContain("remove dayjs and add yugajs");
    const output = readFileSync(`${folder}/src/a.ts`, "utf8");
    expect(output).toContain(`import { yuga } from "yugajs";`);
    expect(readFileSync(`${folder}/node_modules/dep/index.js`, "utf8")).toBe(source);

    // Running again changes nothing.
    expect(yugaCodemod(folder).stdout).toContain("Changed 0 files, 2 unchanged, 0 failed.");
    expect(readFileSync(`${folder}/src/a.ts`, "utf8")).toBe(output);
  });

  test("runs through a symlink, as a bin does", () => {
    const link = `${folder}/bin-link.ts`;
    symlinkSync(cli, link);
    const { stdout, status } = spawnSync(process.execPath, [link], { encoding: "utf8" });
    expect(status).toBe(1);
    expect(stdout).toContain("Usage: yugajs-codemod");
  });
});
