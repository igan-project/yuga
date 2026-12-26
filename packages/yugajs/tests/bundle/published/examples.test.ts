import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { addonsOf, installApp } from "./app.js";
import { commentExamples, failuresOf, markdownExamples } from "./examples.js";

const app = installApp();
const addons = addonsOf(app);
const folder = process.env["YUGA_EXAMPLES_DIR"];

afterAll(app.remove);

describe("The examples", () => {
  it("should compile in strict mode and run, in the README and the doc comments", async () => {
    const examples = [
      ...markdownExamples(app.installed, "README.md"),
      ...commentExamples(join(app.installed, "dist")),
    ];

    expect(examples.length).toBeGreaterThan(20);
    expect(await failuresOf(app, examples, addons)).toEqual([]);
  }, 120_000);

  it.skipIf(!folder)(
    "should compile in strict mode and run, in the Markdown of `YUGA_EXAMPLES_DIR`",
    async () => {
      const examples = markdownExamples(resolve(folder ?? "."));

      expect(examples.length).toBeGreaterThan(0);
      expect(await failuresOf(app, examples, addons)).toEqual([]);
    },
    600_000
  );
});
