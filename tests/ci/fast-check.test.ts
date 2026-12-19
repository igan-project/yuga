import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// NOTE: fast-check 5's runners (`assert`, `check`, `sample`, `statistics`) return a Promise even
// for a synchronous property. One that isn't awaited can't fail its test: the failure is an unhandled
// rejection, reported on the run but not on the test (which passes, and isn't retried).
const dir = join(import.meta.dirname, "../unit");
const runner = /\bfc\.(?:assert|check|sample|statistics)\(/;

it("should await every fast-check runner in the unit tests", () => {
  const floating: string[] = [];

  for (const file of readdirSync(dir).filter((name) => name.endsWith(".ts"))) {
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .forEach((line, index) => {
        const code = line.trim();

        if (
          runner.test(code) &&
          !/^(?:\/\/|\*|\/\*)/.test(code) &&
          !/\b(?:await|return)\s+fc\./.test(code) &&
          !/=\s*fc\./.test(code)
        ) {
          floating.push(`${file}:${index + 1}: ${code}`);
        }
      });
  }

  expect(floating).toEqual([]);
});
