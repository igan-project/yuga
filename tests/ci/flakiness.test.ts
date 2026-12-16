import { afterEach, describe, expect, it } from "vitest";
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
const saved = process.env["IGAIDE_ACCESS_TOKEN"];
/**
 * Sets (or, with `undefined`, removes) the token of the environment.
 */
const token = (value: string | undefined) => {
  if (value === undefined) delete process.env["IGAIDE_ACCESS_TOKEN"];
  else process.env["IGAIDE_ACCESS_TOKEN"] = value;
};

afterEach(() => {
  token(saved);
});

describe("flakiness reporter", () => {
  it("should report to the Igan/yuga project", () => {
    expect(options()["flakinessProject"]).toBe("Igan/yuga");
  });

  it("should take the token from IGAIDE_ACCESS_TOKEN", () => {
    token("secret");

    expect(options()["token"]).toBe("secret");
  });

  it("should have no token (the upload is skipped) when IGAIDE_ACCESS_TOKEN is unset or empty", () => {
    for (const value of ["", undefined]) {
      token(value);

      expect(options()["token"]).toBeUndefined();
    }
  });
});

/**
 * The steps of a config that pass the Flakiness.io reporter on the command line.
 */
const commands = (file: string) =>
  read(file)
    .split(/\n(?= {6}- run:)/)
    .filter((step) => step.includes("--reporter=./.circleci/flakiness.ts"));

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

  it("should give the jobs that report the igaide context, and off forked pull requests in ci.yml", () => {
    const ci = read(".circleci/ci.yml");
    const nightly = read(".circleci/nightly.yml");

    // NOTE: Each reporting job is listed twice in `ci.yml`, with the context only where it's not a fork.
    expect(ci.match(/context: igaide/g)).toHaveLength(2);
    expect(ci).toMatch(/- test:\n {10}context: igaide\n {10}filters: &not-fork/);
    expect(ci).toMatch(/- test:\n {10}filters: &fork/);
    expect(ci).toMatch(/context: igaide\n {10}filters: \*not-fork\n {10}matrix:/);
    expect(nightly.match(/context: igaide/g)).toHaveLength(2);
  });
});
