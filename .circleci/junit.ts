// NOTE: The JUnit report of CI (`--reporter=./.circleci/junit.ts --outputFile.junit=…`), for CircleCI's
// Test Insights (`store_test_results`). Vitest's `junit`, with two changes:
//
// - The class name is the project's and the file's (`browser (firefox) > tests/unit/x.test.ts`):
//   the browser project runs every file once per browser, and a test that fails in one browser and
//   passes in another, on the same commit, would read as flaky.
// - A test that failed and then passed on a retry (`--retry`, the nightly run) is passed in the
//   report. With `FLAKY_JUNIT_FILE` set, each one is written there again, failed: the test failed and
//   passed on the same commit, which is what Test Insights counts as flaky.
import { JUnitReporter, type TestModule } from "vitest/node";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const template = "{displayName} > {filename}";

const escape = (text: string): string =>
  text.replace(/[<>&"]/g, (character) => `&#${character.charCodeAt(0)};`);

export default class Reporter extends JUnitReporter {
  constructor() {
    super({ classnameTemplate: template });
  }

  override async onTestRunEnd(...args: Parameters<JUnitReporter["onTestRunEnd"]>): Promise<void> {
    await super.onTestRunEnd(...args);

    const file = process.env["FLAKY_JUNIT_FILE"];

    if (!file) return;

    const cases: string[] = [];

    for (const module of <ReadonlyArray<TestModule>>args[0])
      for (const test of module.children.allTests()) {
        const diagnostic = test.diagnostic();

        if (!diagnostic?.flaky) continue;

        const classname = template
          .replace("{displayName}", module.project.name)
          .replace("{filename}", module.relativeModuleId);
        const message = `Failed, then passed on retry ${diagnostic.retryCount}`;

        console.log(`Flaky: ${classname} > ${test.fullName} (${message})`);
        cases.push(
          `<testcase classname="${escape(classname)}" name="${escape(test.fullName)}"><failure message="${escape(message)}"/></testcase>`
        );
      }

    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      `<?xml version="1.0" encoding="UTF-8" ?>\n<testsuites name="flaky" tests="${cases.length}" failures="${cases.length}"><testsuite name="flaky" tests="${cases.length}" failures="${cases.length}">${cases.join("")}</testsuite></testsuites>\n`
    );
  }
}
