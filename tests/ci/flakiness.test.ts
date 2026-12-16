import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import Reporter from "../../.circleci/flakiness.ts";

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
/**
 * The options `@flakiness/vitest` was given (it keeps them in a private field).
 */
const options = () => {
  const reporter = <Record<string, Record<string, unknown>>>(<unknown>new Reporter());

  return reporter[Object.keys(reporter).find((key) => key.endsWith("options")) ?? ""] ?? {};
};

describe("flakiness reporter", () => {
  it("should report to the Igan/yuga project", () => {
    expect(options()["flakinessProject"]).toBe("Igan/yuga");
  });

  it("should leave the token to the reporter (FLAKINESS_ACCESS_TOKEN), not pass one", () => {
    expect(options()).not.toHaveProperty("token");
  });
});

/**
 * The steps of a config that pass the Flakiness.io reporter on the command line.
 */
const commands = (file: string) =>
  read(file)
    .split(/\n(?= {6}- run:)/)
    .filter((step) => step.includes("--reporter=./.circleci/flakiness.ts"));
/**
 * The `ci` and `ci-fork` workflows of `ci.yml`.
 */
const workflows = () => {
  const [ci = "", fork = ""] = (read(".circleci/ci.yml").split(/^workflows:\n/m)[1] ?? "").split(
    /^ {2}ci-fork:\n/m
  );

  return { ci, fork };
};
/**
 * The names of a workflow's jobs, sorted.
 */
const jobs = (text: string) =>
  [...text.matchAll(/^ {6}- ([a-z-]+):?$/gm)].map(([, name]) => name).toSorted();

describe("CI wiring", () => {
  it("should title every run that reports", () => {
    for (const file of [".circleci/ci.yml", ".circleci/nightly.yml"])
      for (const step of commands(file)) expect(step).toMatch(/FLAKINESS_TITLE=/);
  });

  it("should report the unit run, the browser runs and the nightly browser run from the command line", () => {
    expect(commands(".circleci/ci.yml")).toHaveLength(2);
    expect(commands(".circleci/nightly.yml")).toHaveLength(1);
  });

  it("should report the nightly unit runs from the config, in CI only", () => {
    const config = read("vitest.nightly.config.ts");

    expect(config).toMatch(/process\.env\["CIRCLECI"\] \? \["\.\/\.circleci\/flakiness\.ts"\]/);
    expect(read(".circleci/nightly.yml")).toMatch(
      /FLAKINESS_TITLE="nightly \(<< parameters\.zone >>\)"/
    );
  });

  it("should give the jobs that report the flakiness context, except on forked pull requests", () => {
    const { ci, fork } = workflows();
    const nightly = read(".circleci/nightly.yml");

    // NOTE: A forked pull request gets no secrets, and a job with a context then fails: its workflow
    // (`ci-fork`) has the same jobs without the context.
    expect(ci.match(/context: flakiness/g)).toHaveLength(2);
    expect(ci).toMatch(/- test:\n {10}context: flakiness\n/);
    expect(ci).toMatch(/context: flakiness\n {10}matrix:/);
    expect(fork).not.toMatch(/flakiness/);
    expect(fork).toMatch(/^ {6}- test\n/m);
    expect(nightly.match(/context: flakiness/g)).toHaveLength(2);
  });

  it("should run ci-fork for exactly the branches ci doesn't run on", () => {
    const { ci, fork } = workflows();

    expect(ci).toMatch(/not:\n {8}matches:\n {10}pattern: "\^pull\/\[0-9\]\+\$"/);
    expect(fork).toMatch(/when:\n {6}matches:\n {8}pattern: "\^pull\/\[0-9\]\+\$"/);
  });

  it("should list the same jobs in ci and ci-fork", () => {
    const { ci, fork } = workflows();

    expect(jobs(fork)).toEqual(jobs(ci));
  });
});
