import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../.circleci/pr-nightly.sh", import.meta.url));
let dir = "";

const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, stdio: "pipe" });
const write = (file: string, text: string) => {
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  writeFileSync(join(dir, file), text);
};
/**
 * Starts a branch from `main`, applies the change, commits it and returns the dry run's output.
 */
const select = (change: () => void) => {
  git("checkout", "-q", "-B", "pr", "main");
  change();
  git("add", "-A");
  git("commit", "-q", "-m", "change", "--allow-empty");

  return execFileSync("bash", [script], {
    cwd: dir,
    env: { ...process.env, PR_NIGHTLY_DRY: "1", PR_NIGHTLY_BASE: "main" },
    encoding: "utf8",
  });
};
const listed = (output: string) =>
  output
    .split("\n")
    .filter((line) => line.startsWith("  "))
    .map((line) => line.trim());

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "pr-nightly-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "a@b.c");
  git("config", "user.name", "x");
  write("tests/unit/a.test.ts", "// a\n");
  write("tests/unit/b.test.ts", 'import { b } from "./helpers.js";\n');
  write("tests/unit/helpers.ts", "// helper\n");
  write("tests/unit/setup.ts", "// setup\n");
  write("tests/unit/object-support.test.ts", 'import "@/extension/to-array/index.js";\n');
  write("src/extension/to-array/index.ts", "// to-array\n");
  write("src/plugin/a/index.ts", "// plugin a\n");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("pr-nightly.sh selection", () => {
  it("should select a changed test", () => {
    expect(listed(select(() => write("tests/unit/a.test.ts", "// changed\n")))).toEqual([
      "tests/unit/a.test.ts",
    ]);
  });

  it("should select the test named after a changed plugin", () => {
    expect(listed(select(() => write("src/plugin/a/index.ts", "// changed\n")))).toEqual([
      "tests/unit/a.test.ts",
    ]);
  });

  it("should select the tests that import a changed extension, whatever they are called", () => {
    expect(listed(select(() => write("src/extension/to-array/index.ts", "// changed\n")))).toEqual([
      "tests/unit/object-support.test.ts",
    ]);
  });

  it("should select the tests that import a changed helper", () => {
    expect(listed(select(() => write("tests/unit/helpers.ts", "// changed\n")))).toEqual([
      "tests/unit/b.test.ts",
    ]);
  });

  it("should only notice a changed setup file", () => {
    const output = select(() => write("tests/unit/setup.ts", "// changed\n"));

    expect(output).toContain("only the nightly covers it");
    expect(output).toContain("nothing to run");
  });

  it("should run nothing, and say so, when nothing matches", () => {
    expect(select(() => write("README.md", "docs\n"))).toContain("nothing to run");
  });

  it("should select a renamed test under its new name", () => {
    expect(
      listed(select(() => git("mv", "tests/unit/a.test.ts", "tests/unit/renamed.test.ts")))
    ).toEqual(["tests/unit/renamed.test.ts"]);
  });
});
