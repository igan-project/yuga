import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";
import { build } from "tsdown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entryScripts, fromRoot } from "./helpers.js";

// NOTE: The budgets are in `size-budgets.json`, in bytes of brotli (what a CDN sends).
// Each is about 5% above the size when it was set, rounded up to 10 bytes (50 from 1 kB). A change that
// grows a file past its budget fails here: either it's a regression, or its budget is raised on purpose
// in the same pull request. A new extension or plugin needs a budget too.
const budgets = <Record<string, number>>(
  JSON.parse(readFileSync(new URL("size-budgets.json", import.meta.url), "utf8"))
);

/**
 * The key of an entry in the budgets: `index`, `extension/iso` or `plugin/duration`.
 */
const keyOf = (file: string) =>
  file.replace(/^dist\/|\/index\.js$/g, "").replace(/^index\.js$/, "index");

// NOTE: Sizes are of the bundle as an app's bundler builds it for production, `process.env.NODE_ENV`
// replaced with "production" and minified again: the checks that only run in development (the
// locale limit's warning) are dropped, so they cost nothing. `dist` keeps them for its consumers' bundlers.
const output = mkdtempSync(join(tmpdir(), "yuga-size-"));

beforeAll(async () => {
  await build({
    config: fromRoot("tsdown.config.ts"),
    outDir: output,
    define: { "process.env.NODE_ENV": '"production"' },
    dts: false,
    copy: [],
    hooks: {},
    clean: true,
    logLevel: "silent",
  });
});

afterAll(() => rmSync(output, { recursive: true, force: true }));

const brotli = (file: string) =>
  brotliCompressSync(readFileSync(join(output, file.replace(/^dist\//, "")))).length;

describe("Size budgets", () => {
  const files = entryScripts();

  it("should have a budget for every entry and none for anything else", () => {
    expect(Object.keys(budgets).toSorted()).toEqual(files.map(keyOf).toSorted());
  });

  it("should round the budgets", () => {
    for (const [key, budget] of Object.entries(budgets))
      expect(budget % (budget < 1000 ? 10 : 50), `${key}`).toBe(0);
  });

  for (const file of files) {
    it(`${keyOf(file)} should be within its budget`, () => {
      const size = brotli(file);

      expect(size, `${file} is ${size} B of brotli`).toBeLessThanOrEqual(budgets[keyOf(file)]!);
      // NOTE: And not far under it, a budget left from before a file shrank would let it grow back.
      expect(size, `${file} is ${size} B of brotli, lower its budget`).toBeGreaterThan(
        budgets[keyOf(file)]! * 0.8
      );
    });
  }
});
