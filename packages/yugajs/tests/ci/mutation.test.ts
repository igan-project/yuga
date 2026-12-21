import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  partition,
  patterns,
  pieces,
  statements,
  weights,
  type Piece,
} from "../../../../.circleci/mutation.ts";

const source = [
  "import { a } from './a.ts';",
  "",
  "export interface Options {",
  "  readonly a: number;",
  "}",
  "",
  "export class Thing {",
  "  first() {",
  "    return 1;",
  "  }",
  "",
  "  second() {",
  "",
  "    return 2;",
  "  }",
  "}",
  "",
  "export const run = () => {",
  "  const x = 1;",
  "",
  "  return x;",
  "};",
].join("\n");

describe("statements", () => {
  it("should split at top-level statements and class members, never inside a function", () => {
    // NOTE: Line 12 is a member of the class, 14 is in a method and 21 in a function.
    expect(statements(source)).toEqual([3, 7, 12, 18]);
  });
});

describe("weights", () => {
  it("should weigh type-only statements 0", () => {
    expect(weights(source).slice(2, 7)).toEqual([0, 0, 0, 0, 1]);
  });
});

describe("pieces", () => {
  const file = {
    file: "src/x.ts",
    cost: 22,
    weights: Array.from({ length: 22 }, () => 1),
    statements: statements(source),
  };

  it("should keep a file whole within the limit", () => {
    expect(pieces([file], 22)).toEqual([{ file: "src/x.ts", from: 1, to: 22, cost: 22 }]);
  });

  it("should cut at statements only, covering every line once", () => {
    const result = pieces([file], 6);

    expect(result.map(({ from, to }) => [from, to])).toEqual([
      [1, 6],
      [7, 11],
      [12, 17],
      [18, 22],
    ]);
    expect(result.reduce((sum, { cost }) => sum + cost, 0)).toBeCloseTo(22);
  });

  it("should keep a statement past the limit whole", () => {
    expect(pieces([{ ...file, statements: [] }], 1)).toEqual([
      { file: "src/x.ts", from: 1, to: 22, cost: 22 },
    ]);
  });
});

describe("partition", () => {
  const all: Piece[] = [5, 4, 3, 3, 2, 2, 1].map((cost, index) => ({
    file: `src/${index}.ts`,
    from: 1,
    to: 10,
    cost,
  }));

  it("should put every piece in exactly one part, about the same cost each", () => {
    const parts = partition(all, 3);

    expect(parts.flat().toSorted((a, b) => a.file.localeCompare(b.file))).toEqual(all);
    expect(parts.map((part) => part.reduce((sum, { cost }) => sum + cost, 0)).toSorted()).toEqual([
      6, 7, 7,
    ]);
  });

  it("should give the same parts for the same pieces, in any order", () => {
    expect(partition(all.toReversed(), 3)).toEqual(partition(all, 3));
  });
});

describe("patterns", () => {
  it("should name a whole file, or a file's lines", () => {
    expect(
      patterns(
        [
          { file: "src/a.ts", from: 1, to: 10, cost: 1 },
          { file: "src/b.ts", from: 11, to: 20, cost: 1 },
        ],
        () => 10
      )
    ).toEqual(["src/a.ts", "src/b.ts:11-20"]);
  });
});

describe("CircleCI", () => {
  // NOTE: Each config's matrix runs every part of its run, `node ../../.circleci/mutation.ts <mode> 3
  // <parts> <part>` with the parts 1 to `<parts>`.
  it.each(["mutation.yml", "mutation-static.yml"])("should run every part in %s", (name) => {
    const config = readFileSync(new URL(`../../../../.circleci/${name}`, import.meta.url), "utf8");
    const count = Number(/mutation\.ts \w+ \d+ (\d+) /.exec(config)?.[1]);
    const matrix = /part:\s*\[([\d,\s]+)\]/
      .exec(config)?.[1]
      ?.split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);

    expect(matrix).toEqual(Array.from({ length: count }, (_, index) => index + 1));
  });
});
