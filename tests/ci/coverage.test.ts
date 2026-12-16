import { describe, expect, it } from "vitest";
import { failures, missingFiles, reportedFiles, sourceFiles } from "../../.circleci/coverage.ts";
import { coverageThresholds } from "../../vitest.unit.ts";

const root = "/repo";
const full = { pct: 100 };
const entry = (pct: number) => ({
  statements: full,
  branches: full,
  functions: full,
  lines: { pct },
});

describe("sourceFiles", () => {
  it("should list the sources the coverage counts, without declarations", () => {
    const files = sourceFiles(new URL("../..", import.meta.url).pathname);

    expect(files).toContain("src/index.ts");
    expect(files.every((file) => file.startsWith("src/") && file.endsWith(".ts"))).toBe(true);
    expect(
      files.some((file) => file.startsWith("src/declarations/") || file.endsWith(".d.ts"))
    ).toBe(false);
  });
});

describe("failures", () => {
  it("should pass files at or over every threshold", () => {
    const summary = {
      total: entry(0),
      [`${root}/src/a.ts`]: {
        statements: { pct: coverageThresholds.statements },
        branches: { pct: coverageThresholds.branches },
        functions: { pct: coverageThresholds.functions },
        lines: { pct: coverageThresholds.lines },
      },
    };

    expect(failures(summary, ["src/a.ts"], root)).toEqual([]);
  });

  it("should list every file under a threshold, with its metrics", () => {
    const summary = {
      [`${root}/src/a.ts`]: entry(coverageThresholds.lines - 0.01),
      [`${root}/src/b.ts`]: { ...entry(100), branches: { pct: 10 }, functions: { pct: 50 } },
      [`${root}/src/c.ts`]: entry(100),
    };

    expect(failures(summary, ["src/a.ts", "src/b.ts", "src/c.ts"], root)).toEqual([
      "src/a.ts: lines 97.99% < 98%",
      "src/b.ts: branches 10% < 92%, functions 50% < 93%",
    ]);
  });

  it("should fail a source file the summary lacks, or lacks a metric of", () => {
    const summary = { [`${root}/src/a.ts`]: { statements: full } };

    expect(failures(summary, ["src/a.ts", "src/b.ts"], root)).toEqual([
      "src/a.ts: branches missing < 92%, functions missing < 93%, lines missing < 98%",
      "src/b.ts: not in the coverage summary (no test imports it)",
    ]);
  });

  it("should ignore files outside the sources, such as the total", () => {
    expect(failures({ total: entry(0) }, [], root)).toEqual([]);
  });
});

describe("reportedFiles and missingFiles", () => {
  const xml = [
    '<testsuites name="vitest tests">',
    '  <testsuite name="tests/unit/a.test.ts" tests="1">',
    '  <testsuite name="tests/unit/b &amp; c.test.ts" tests="1">',
  ].join("\n");

  it("should read the test files of a JUnit report", () => {
    expect([...reportedFiles(xml)]).toEqual(["tests/unit/a.test.ts", "tests/unit/b & c.test.ts"]);
  });

  it("should tell a full run (none missing) from a subset", () => {
    const reported = reportedFiles(xml);

    expect(missingFiles(["tests/unit/a.test.ts", "tests/unit/b & c.test.ts"], reported)).toEqual(
      []
    );
    expect(missingFiles(["tests/unit/a.test.ts", "tests/unit/d.test.ts"], reported)).toEqual([
      "tests/unit/d.test.ts",
    ]);
  });

  it("should miss every file of an empty report", () => {
    expect(missingFiles(["tests/unit/a.test.ts"], reportedFiles(""))).toEqual([
      "tests/unit/a.test.ts",
    ]);
  });
});
