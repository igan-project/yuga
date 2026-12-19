// cspell:ignore gpgsign
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../.circleci/pr-nightly.sh", import.meta.url));
let dir = "";

// NOTE: Apart from the user's git configuration (signing, hooks, templates).
const isolated = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
};
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "commit.gpgsign=false", ...args], {
    cwd: dir,
    stdio: "pipe",
    env: isolated,
  });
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
    env: { ...isolated, PR_NIGHTLY_DRY: "1", PR_NIGHTLY_BASE: "main" },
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
  write("src/plugin/side/index.ts", "// side effect\n");
  write("src/plugin/mocked/index.ts", "// mocked\n");
  write("src/utils.ts", "// utils\n");
  write("tests/unit/side.test.ts", "import '@/plugin/side/index.js';\n");
  write("tests/unit/deep/mocked.test.ts", "vi.mock('@/plugin/mocked/index.js');\n");
  write("tests/unit/deep/uses-helper.test.ts", 'import { b } from "../helpers.js";\n');
  write("tests/unit/core-hooks.test.ts", "// core\n");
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
      "tests/unit/deep/uses-helper.test.ts",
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

  it("should find importers by a side-effect import and a mock, in single quotes", () => {
    expect(listed(select(() => write("src/plugin/side/index.ts", "// changed\n")))).toEqual([
      "tests/unit/side.test.ts",
    ]);
    expect(listed(select(() => write("src/plugin/mocked/index.ts", "// changed\n")))).toEqual([
      "tests/unit/deep/mocked.test.ts",
    ]);
  });

  it("should find importers of a helper in a subdirectory of tests/unit", () => {
    expect(listed(select(() => write("tests/unit/helpers.ts", "// changed\n")))).toEqual([
      "tests/unit/b.test.ts",
      "tests/unit/deep/uses-helper.test.ts",
    ]);
  });

  it("should map utils.ts to the core's tests", () => {
    expect(listed(select(() => write("src/utils.ts", "// changed\n")))).toEqual([
      "tests/unit/core-hooks.test.ts",
    ]);
  });
});
