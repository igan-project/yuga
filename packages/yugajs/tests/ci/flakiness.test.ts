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
 * What `ci-fork` has apart from `ci`: the approval, and the jobs that wait for it.
 */
const APPROVAL = "approve-fork";
/**
 * The names of the jobs a job requires.
 */
const required = (job: Record<string, Value> | undefined) =>
  ((job?.["requires"] ?? []) as (string | Job)[]).flatMap((entry) =>
    typeof entry === "string" ? [entry] : Object.keys(entry)
  );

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

  it("should give the jobs that report the flakiness context in both workflows", () => {
    for (const workflow of ["ci", "ci-fork"]) {
      const withContext = Object.entries(jobs(workflow))
        .filter(([, job]) => job["context"] === "flakiness")
        .map(([name]) => name);

      expect(withContext).toEqual(["test", "test-browser-<< matrix.browser >>"]);
    }

    expect(read(".circleci/nightly.yml").match(/context: flakiness/g)).toHaveLength(3);
  });

  it("should run ci-fork for exactly the branches ci doesn't run on", () => {
    const { ci, "ci-fork": fork } = config(".circleci/ci.yml").workflows;
    const pattern = { pattern: "^pull/[0-9]+$", value: "<< pipeline.git.branch >>" };

    const temp = { pattern: "^changesets-ghcommit-temp/.*", value: "<< pipeline.git.branch >>" };

    expect(ci?.when).toEqual({ and: [{ not: { matches: pattern } }, { not: { matches: temp } }] });
    expect(fork?.when).toEqual({ matches: pattern });
  });

  it("should run the benchmarks on main, and on a pull request after an approval", () => {
    const main = ["benchmarks", "benchmarks-report", "deploy-benchmarks"];

    for (const workflow of ["ci", "ci-fork"]) {
      const all = jobs(workflow);

      expect(all["run-benchmarks"]).toMatchObject({ type: "approval" });

      for (const name of main) {
        expect(all[name]?.["filters"]).toEqual({ branches: { only: "main" } });
        expect(all[`${name}-on-demand`]?.["filters"]).toEqual({ branches: { ignore: "main" } });
      }

      // NOTE: Only the benchmark jobs wait for the approval, and no other job for them: the checks
      // that gate a release (and the reports) report while it's pending.
      const benchmarks = new Set(Object.keys(all).filter((name) => name.includes("benchmarks")));
      const others = Object.entries(all).filter(([name]) => !benchmarks.has(name));

      expect(
        others.flatMap(([, job]) => required(job)).filter((parent) => benchmarks.has(parent))
      ).toEqual([]);
      expect(required(all["benchmarks-on-demand"])).toContain("run-benchmarks");
    }
  });

  it("should hold every job with a context of a forked pull request for the approval", () => {
    const fork = jobs("ci-fork");
    const approval = fork[APPROVAL];

    expect(approval).toMatchObject({ type: "approval" });
    expect(approval).not.toHaveProperty("filters");

    // NOTE: Directly or through the jobs it requires.
    const waits = (name: string, seen = new Set<string>()): boolean =>
      required(fork[name]).some(
        (parent) => parent === APPROVAL || (!seen.has(parent) && waits(parent, seen.add(parent)))
      );

    const withContext = Object.entries(fork).filter(([, job]) => job["context"]);

    expect(withContext.length).toBeGreaterThan(0);
    expect(withContext.filter(([name]) => !waits(name)).map(([name]) => name)).toEqual([]);
  });

  it("should give ci-fork the same jobs as ci, except the approval", () => {
    const { [APPROVAL]: _, ...fork } = jobs("ci-fork");
    const strip = (job: Record<string, Value>) => {
      const { requires = [], ...rest } = job;

      // NOTE: The approval is the only requirement a job has in `ci-fork` alone.
      return {
        ...rest,
        requires: (<Value[]>requires).filter((entry) => entry !== APPROVAL),
      };
    };
    const ci = jobs("ci");

    expect(Object.keys(fork).toSorted()).toEqual(Object.keys(ci).toSorted());
    expect(
      Object.fromEntries(Object.entries(fork).map(([name, job]) => [name, strip(job)]))
    ).toEqual(Object.fromEntries(Object.entries(ci).map(([name, job]) => [name, strip(job)])));
  });
});
