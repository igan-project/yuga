// NOTE: The JUnit report of CI (`--reporter=./.circleci/junit.ts --outputFile.junit=…`), for CircleCI's
// Test Insights (`store_test_results`) and Codecov's Test Analytics (the `coverage` job, see
// `codecov.sh`). Vitest's `junit`, with two changes:
//
// - The class name is the project's and the file's (`browser (firefox) > tests/unit/x.test.ts`):
//   the browser project runs every file once per browser, and a test that fails in one browser and
//   passes in another, on the same commit, would read as flaky.
// - A test that failed and then passed on a retry (`--retry`, the nightly run) is passed in the
//   report. With `FLAKY_JUNIT_FILE` set, each one is written there again, failed: the test failed and
//   passed on the same commit, which is what Test Insights counts as flaky. It isn't uploaded to
//   Codecov, which would count its failures as real ones: Codecov finds flaky tests itself, across
//   runs (and only the nightly run, which uploads nothing to Codecov, writes it).
import { JUnitReporter, type TestModule } from "vitest/node";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { stripVTControlCharacters } from "node:util";

const template = "{displayName} > {filename}";

/**
 * Vitest's `escapeXML`, so a flaky test's name is the same as in the main report: no terminal
 * codes, no characters XML 1.0 forbids or discourages (lone surrogates, noncharacters), and the
 * five entities.
 */
const escape = (text: string): string =>
  stripVTControlCharacters(text)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(
      // oxlint-disable-next-line no-control-regex -- the control characters XML 1.0 forbids.
      /[\0-\x08\v\f\x0E-\x1F\x7F-\x84\x86-\x9F\uFDD0-\uFDEF\uFFFD-\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
      ""
    )
    .replace(/[\uD800-\uDBFF][\uDFFE\uDFFF]/g, (pair) =>
      (pair.charCodeAt(0) & 0x3f) === 0x3f ? "" : pair
    );

// NOTE: `addFileAttribute` gives each test case its file, which Smarter Testing matches to its atoms.
export default class Reporter extends JUnitReporter {
  constructor() {
    super({ classnameTemplate: template, addFileAttribute: true });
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
