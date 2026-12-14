import { describe, expect, it } from "vitest";
import {
  areaOf,
  failuresOf,
  marker,
  markersOf,
  mutationIssue,
  parseJUnit,
  plan,
  summaryMarker,
  type Failure,
  type Job,
} from "./issues.ts";

const job: Job = {
  meta: {
    night: "2026-12-14",
    seed: 2026121402,
    replay: "YUGA_NIGHT=2026-12-14 YUGA_ZONE=UTC pnpm test:nightly",
    projects: {
      "nightly:UTC:day-0": { zone: "UTC", now: "2026-12-14T06:54:00.000Z", fcSeed: "2026121400" },
      "nightly:UTC:leap-day": {
        zone: "UTC",
        now: "2028-02-29T12:00:00.000Z",
        fcSeed: "2026121402",
      },
    },
  },
  url: "https://app.circleci.com/jobs/1",
  commit: "abc123",
  pipeline: 42,
};
const failure = (test: string, kind: Failure["kind"] = "failed"): Failure => ({
  file: "tests/unit/diff.test.ts",
  test,
  project: "nightly:UTC:day-0",
  kind,
  message: "expected 24 to be 23",
  zone: "UTC",
  now: "2026-12-14T06:54:00.000Z",
  fcSeed: "2026121400",
  seed: 2026121402,
  replay:
    'YUGA_NIGHT=2026-12-14 YUGA_ZONE=UTC pnpm test:nightly --project "nightly:UTC:day-0" tests/unit/diff.test.ts',
  job: job.url,
  commit: job.commit,
  pipeline: job.pipeline,
});
const area = () => "core";
const exists = (path: string) =>
  ["src/extension/chronology", "src/plugin/recurrence"].includes(path);
const many = (count: number) =>
  Array.from({ length: count }, (_, index) => failure(`test ${String(index).padStart(2, "0")}`));

describe("failuresOf", () => {
  it("should keep the failures, flaky or not, with their run's facts", () => {
    const failures = failuresOf(
      [
        {
          classname: "nightly:UTC:day-0 > tests/unit/a.test.ts",
          name: "a > b",
          result: "failure",
          message: "boom",
        },
        {
          classname: "nightly:UTC:leap-day > tests/unit/a.test.ts",
          name: "a > c",
          result: "failure",
          message: "Failed, then passed on retry 1",
        },
        {
          classname: "nightly:UTC:day-0 > tests/unit/a.test.ts",
          name: "a > d",
          result: "success",
          message: "",
        },
      ],
      job
    );

    expect(failures.map(({ test, kind, now, fcSeed }) => ({ test, kind, now, fcSeed }))).toEqual([
      { test: "a > b", kind: "failed", now: "2026-12-14T06:54:00.000Z", fcSeed: "2026121400" },
      { test: "a > c", kind: "flaky", now: "2028-02-29T12:00:00.000Z", fcSeed: "2026121402" },
    ]);
    expect(failures[0]?.replay).toBe(
      'YUGA_NIGHT=2026-12-14 YUGA_ZONE=UTC pnpm test:nightly --project "nightly:UTC:day-0" tests/unit/a.test.ts'
    );
  });

  it("should take the browser job's, which pins no now", () => {
    const [browser] = failuresOf(
      [
        {
          classname: "browser (chromium) > tests/unit/a.test.ts",
          name: "a",
          result: "failure",
          message: "x",
        },
      ],
      {
        ...job,
        meta: { night: "2026-12-14", seed: 20261214, replay: "pnpm vitest run", projects: {} },
      }
    );

    expect([browser?.zone, browser?.now, browser?.seed]).toEqual([
      "browser (chromium)",
      null,
      20261214,
    ]);
  });
});

describe("parseJUnit", () => {
  it("should read the cases of a report, escaped", () => {
    expect(
      parseJUnit(
        `<testsuites><testsuite><testcase classname="nightly:UTC:day-0 &gt; tests/unit/a.test.ts" name="a &amp; &quot;b&quot;" time="0.1"><failure message="expected &lt;1&gt;" type="AssertionError">stack</failure></testcase><testcase classname="c" name="ok" time="0"/><testcase classname="c" name="skip"><skipped/></testcase></testsuite></testsuites>`
      )
    ).toEqual([
      {
        classname: "nightly:UTC:day-0 > tests/unit/a.test.ts",
        name: 'a & "b"',
        result: "failure",
        message: "expected <1>",
      },
      { classname: "c", name: "ok", result: "success", message: "" },
      { classname: "c", name: "skip", result: "skipped", message: "" },
    ]);
  });
});

describe("plan", () => {
  it("should open one issue per failing test, with the repro first", () => {
    const actions = plan(
      [failure("a"), { ...failure("a"), project: "nightly:UTC:leap-day" }, failure("b", "flaky")],
      new Map(),
      area
    );

    expect(
      actions.map((action) => action.type === "create" && [action.title, action.labels])
    ).toEqual([
      ["Nightly: diff.test.ts › a fails in UTC", ["bug", "core", "nightly"]],
      ["Nightly: diff.test.ts › b is flaky in UTC", ["bug", "core", "nightly"]],
    ]);

    const body = actions[0]?.body ?? "";

    expect(markersOf(body)).toEqual([marker("tests/unit/diff.test.ts", "a")]);
    expect(body.split("\n").slice(2, 5)).toEqual(["```", failure("a").replay, "```"]);
    expect(body).toContain("**Cause:** unknown");
    expect(body).toContain("**Found by:** the nightly");
    expect(body).toContain("nightly:UTC:leap-day");
    expect(body).toContain("CircleCI pipeline 42");
  });

  it("should comment on the open issue of a test that fails again, not open another", () => {
    const open = new Map([[marker("tests/unit/diff.test.ts", "a"), 7]]);
    const actions = plan([failure("a"), failure("b")], open, area);

    expect(actions.map(({ type }) => type)).toEqual(["comment", "create"]);
    expect(actions[0]).toMatchObject({ type: "comment", issue: 7 });
    expect(actions[0]?.body).toContain("CircleCI pipeline 42");
  });

  it("should open up to the limit, one issue each", () => {
    expect(plan(many(10), new Map(), area).filter(({ type }) => type === "create")).toHaveLength(
      10
    );
  });

  it("should open one summary issue past the limit, and still comment on the open ones", () => {
    const open = new Map([[marker("tests/unit/diff.test.ts", "test 00"), 3]]);
    const actions = plan(many(12), open, area);

    expect(actions.map(({ type }) => type)).toEqual(["comment", "create"]);

    const summary = actions[1];

    expect(summary?.type === "create" && summary.title).toBe("Nightly: 11 tests fail at once");
    expect(markersOf(summary?.body ?? "")).toEqual([summaryMarker]);
    expect(summary?.body).toContain("test 11");
  });

  it("should comment on the open summary issue instead of opening another", () => {
    expect(plan(many(11), new Map([[summaryMarker, 9]]), area)).toEqual([
      expect.objectContaining({ type: "comment", issue: 9 }),
    ]);
  });

  it("should do nothing for a run without failures", () => {
    expect(plan([], new Map(), area)).toEqual([]);
  });
});

describe("areaOf", () => {
  it("should name the extension or plugin a test file tests, or core", () => {
    expect(
      [
        "tests/unit/chronology.test.ts",
        "tests/unit/recurrence.test.ts",
        "tests/unit/diff.test.ts",
      ].map((file) => areaOf(file, exists))
    ).toEqual(["extension", "plugin", "core"]);
  });
});

describe("mutationIssue", () => {
  it("should open one issue for a failed run, with its jobs and errors", () => {
    const action = mutationIssue({
      workflow: "mutation-static",
      pipeline: 5,
      commit: "def456",
      jobs: [
        {
          name: "mutation-static-3",
          url: "https://app.circleci.com/jobs/3",
          error: "ConfigError: boom",
        },
      ],
    });

    expect(action.type === "create" && [action.title, action.labels]).toEqual([
      "Mutation: the mutation-static run failed",
      ["bug", "mutation"],
    ]);
    expect(action.body).toContain("ConfigError: boom");
    expect(action.body).toContain("CircleCI pipeline 5");
  });
});
