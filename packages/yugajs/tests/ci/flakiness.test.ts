// cspell:ignore ghcommit
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import type FlakinessReporter from "@flakiness/vitest";
import Reporter from "../../../../.circleci/flakiness.ts";

const read = (file: string) =>
  readFileSync(new URL(`../../../../${file}`, import.meta.url), "utf8");
/**
 * The options `@flakiness/vitest` was given (it keeps them in a private field).
 */
const options = () => {
  const reporter = <Reporter & Record<string, ConstructorParameters<typeof FlakinessReporter>[0]>>(
    new Reporter()
  );
  const key = Object.keys(reporter).find((name) => name.endsWith("options"));

  // NOTE: Not found when the reporter renames its field, a check on it would pass without a look.
  expect(key).toBeDefined();

  return reporter[key ?? ""] ?? {};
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
 * A value of a YAML file.
 */
type Value = undefined | boolean | number | string | Value[] | { [key: string]: Value };
type Job = Record<string, { [key: string]: Value }>;
type Config = {
  jobs: Record<string, { steps: { run?: { command?: string } }[] }>;
  workflows: Record<string, { when: Value; jobs: (string | Job)[] }>;
};

const config = (file: string) => <Config>parse(read(file));
/**
 * The commands of a config's steps that pass the Flakiness.io reporter on the command line.
 */
const commands = (file: string) =>
  Object.values(config(file).jobs)
    .flatMap((job) => job.steps.map((step) => step.run?.command ?? ""))
    .filter((command) => command.includes("--reporter=../../.circleci/flakiness.ts"));
/**
 * A workflow's jobs by name: `name` when it has one (a matrix gets its jobs apart later), else the
 * job.
 */
const jobs = (workflow: string) =>
  Object.fromEntries(
    (config(".circleci/ci.yml").workflows[workflow]?.jobs ?? []).map((job) => {
      const [name = "", settings = {}] =
        typeof job === "string" ? [job] : (Object.entries(job)[0] ?? []);
      const params = <Record<string, Value>>settings;

      return [typeof params["name"] === "string" ? params["name"] : name, { name, ...params }];
    })
  ) as Record<string, Record<string, Value>>;
/**
 * The names of the jobs a job requires.
 */
const required = (job: Record<string, Value> | undefined) =>
  ((job?.["requires"] ?? []) as (string | Job)[]).flatMap((entry) =>
    typeof entry === "string" ? [entry] : Object.keys(entry)
  );

/**
 * A label added to a pull request. `event.action` is read only after the event's name, `and` stops
 * there on other events.
 */
const LABELED = 'pipeline.event.name == "pull_request" and pipeline.event.action == "labeled"';

describe("CI wiring", () => {
  it("should title every run that reports", () => {
    for (const file of [".circleci/ci.yml", ".circleci/nightly.yml"])
      for (const command of commands(file)) expect(command).toMatch(/FLAKINESS_TITLE=/);
  });

  it("should report the unit run, the browser runs, the nightly browser run and the engine comparison from the command line", () => {
    expect(commands(".circleci/ci.yml")).toHaveLength(2);
    expect(commands(".circleci/nightly.yml")).toHaveLength(2);
  });

  it("should check the full test names in every run that reports from the command line", () => {
    // NOTE: A reporter on the command line replaces the config's, and the Flakiness.io one only
    // uploads.
    for (const file of [".circleci/ci.yml", ".circleci/nightly.yml"])
      for (const command of commands(file))
        expect(command).toContain("--reporter=./tests/shared/unique-names.ts");
  });

  it("should report the nightly unit runs from the config, in CI only", () => {
    const source = readFileSync(new URL("../../vitest.nightly.config.ts", import.meta.url), "utf8");

    expect(source).toMatch(
      /process\.env\["CIRCLECI"\] \? \["\.\.\/\.\.\/\.circleci\/flakiness\.ts"\]/
    );
    expect(read(".circleci/nightly.yml")).toMatch(
      /FLAKINESS_TITLE="nightly \(<< parameters\.zone >>\)"/
    );
  });

  it("should give the jobs that report the flakiness context", () => {
    const withContext = Object.entries(jobs("ci"))
      .filter(([, job]) => job["context"] === "flakiness")
      .map(([name]) => name);

    expect(withContext).toEqual(["test", "test-browser-<< matrix.browser >>"]);
    expect(read(".circleci/nightly.yml").match(/context: flakiness/g)).toHaveLength(3);
  });

  it("should not run ci on the release's temporary branch, nor for a label", () => {
    expect(config(".circleci/ci.yml").workflows["ci"]?.when).toBe(
      `not (pipeline.git.branch starts-with "changesets-ghcommit-temp/") and not (${LABELED})`
    );
  });

  it("should run the benchmarks on main, and on a pull request labeled benchmark", () => {
    const ci = jobs("ci");

    for (const name of ["benchmarks", "benchmarks-report", "deploy-benchmarks"])
      expect(ci[name]?.["filters"]).toEqual({ branches: { only: "main" } });

    expect(config(".circleci/ci.yml").workflows["benchmarks"]?.when).toBe(LABELED);
    // NOTE: The label's name has no value on other events, naming it could fail every pipeline (the
    // trigger's rule picks the label).
    expect(read(".circleci/ci.yml")).not.toContain("pipeline.event.github.");
    expect(Object.keys(jobs("benchmarks"))).toEqual([
      "build-on-demand",
      "benchmarks-on-demand",
      "benchmarks-report-on-demand",
      "deploy-benchmarks-on-demand",
    ]);
    // NOTE: No `reports` job there, the tests' page is the one the push's run published.
    expect(jobs("benchmarks")["benchmarks-report-on-demand"]?.["published"]).toBe(true);
  });

  it("should leave no approval job, and no job name of ci to the label's workflow", () => {
    const all = Object.keys(config(".circleci/ci.yml").workflows).flatMap((name) =>
      Object.entries(jobs(name))
    );
    const names = all.map(([name]) => name);

    expect(all.filter(([, job]) => job["type"] === "approval")).toEqual([]);
    // NOTE: A job's name is its status on the commit.
    expect(new Set(names).size).toBe(names.length);
  });

  it("should not make a check of ci wait for the benchmarks", () => {
    const all = jobs("ci");
    const benchmarks = new Set(Object.keys(all).filter((name) => name.includes("benchmarks")));
    const others = Object.entries(all).filter(([name]) => !benchmarks.has(name));

    expect(
      others.flatMap(([, job]) => required(job)).filter((parent) => benchmarks.has(parent))
    ).toEqual([]);
  });
});
