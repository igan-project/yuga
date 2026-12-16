import type { Reporter, TestModule } from "vitest/node";

// NOTE: Fails a run where two tests of a project share a full name (file > describes > title):
// Flakiness.io marks one test of every such group as failed, and a title that prints the same for
// different inputs (`%j` of `null` and `NaN`, a row that is an array and is spread) is one that
// hides which input broke. Rename the test (show what differs), or drop an input that repeats.
// Reporters on the command line replace the config's, so CI's commands pass this one too (the
// Flakiness.io reporter only uploads, it fails nothing). A watch run's next run starts clean.
export default class UniqueNames implements Reporter {
  #failed = false;

  onTestRunStart(): void {
    // NOTE: Only clears what this reporter set: a watch run fixed since stays green.
    if (this.#failed && process.exitCode === 1) process.exitCode = undefined;

    this.#failed = false;
  }

  onTestRunEnd(testModules: ReadonlyArray<TestModule>): void {
    const counts = new Map<string, number>();

    for (const module of testModules)
      for (const test of module.children.allTests()) {
        const name = `${module.project.name}: ${module.moduleId} > ${test.fullName}`;

        counts.set(name, (counts.get(name) ?? 0) + 1);
      }

    const duplicates = [...counts].filter(([, count]) => count > 1);

    if (duplicates.length === 0) return;

    process.exitCode = 1;
    this.#failed = true;
    console.error(
      [
        `${duplicates.length} full test names are not unique (Flakiness.io fails one test of each):`,
        ...duplicates.map(([name, count]) => `  ${count}x ${name}`),
      ].join("\n")
    );
  }
}
