// NOTE: Temporary: the failing cases of the engine comparison with all their texts, as JSON.
import { mkdirSync, writeFileSync } from "node:fs";
import type { Reporter, TestCase } from "vitest/node";

export default class DumpReporter implements Reporter {
  #cases: object[] = [];

  onTestCaseResult(test: TestCase): void {
    const found = (test.meta() as { engineText?: object }).engineText;

    if (found && test.result().state === "failed") this.#cases.push(found);
  }

  onTestRunEnd(): void {
    mkdirSync("engine-text-dump", { recursive: true });
    writeFileSync("engine-text-dump/webkit-macos.json", JSON.stringify(this.#cases, null, 2));
    console.log(`${this.#cases.length} failing cases written`);
  }
}
