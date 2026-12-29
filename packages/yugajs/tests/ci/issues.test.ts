// cspell:ignore timedout
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  areaOf,
  commitOf,
  doneMarker,
  doneOf,
  failuresOf,
  keyOf,
  marker,
  markersOf,
  maxBody,
  mutationFailure,
  get,
  mutationIssue,
  mutationRun,
  nightlyRun,
  parseJUnit,
  pickMilestone,
  plan,
  planSteps,
  post,
  runs,
  remember,
  stepFailures,
  summaryKey,
  summaryMarker,
  type Action,
  type FailedStep,
  type Failure,
  type Job,
} from "../../../../.circleci/issues.ts";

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
const exists = (path: string) => ["src/addons/chronology", "src/addons/recurrence"].includes(path);
const many = (count: number) =>
  Array.from({ length: count }, (_, index) => failure(`test ${String(index).padStart(2, "0")}`));

const zoned = (zone: string) => ({ ...failure("a"), zone, project: `nightly:${zone}:day-0` });
const long = (test: string) => ({
  ...failure(test),
  message: `${"x".repeat(100_000)}\n${"y\n".repeat(50_000)}`,
});
const threeActions = (): Action[] =>
  plan([failure("a"), failure("b"), failure("c")], new Map(), area);
const titleIn = (zones: string[]) => {
  const [action] = plan(zones.map(zoned), new Map(), area);

  return action?.type === "create" && action.title;
};
const milestone = (title: string, due: string | null = null) => ({ title, due_on: due });

describe("commitOf", () => {
  it("should read the commit of a pipeline from its vcs or its trigger, null of neither", () => {
    const git = { checkout_sha: "5c449540" };

    expect(commitOf({ vcs: { revision: "0009c06d" }, trigger_parameters: { git } })).toBe(
      "0009c06d"
    );
    expect(commitOf({ trigger_parameters: { git } })).toBe("5c449540");
    expect(commitOf({ trigger_parameters: {} })).toBeNull();
    expect(commitOf({})).toBeNull();
  });
});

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

    expect(markersOf(body)).toEqual([keyOf("tests/unit/diff.test.ts", "a")]);
    expect(doneOf(body)).toEqual([doneMarker(42, keyOf("tests/unit/diff.test.ts", "a"))]);
    expect(body.split("\n").slice(2, 5)).toEqual(["```", failure("a").replay, "```"]);
    expect(body).toContain("**Cause:** unknown");
    expect(body).toContain("**Found by:** the nightly");
    expect(body).toContain("nightly:UTC:leap-day");
    expect(body).toContain("CircleCI pipeline 42");
  });

  it("should comment on the open issue of a test that fails again, not open another", () => {
    const open = new Map([[keyOf("tests/unit/diff.test.ts", "a"), 7]]);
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
    const open = new Map([[keyOf("tests/unit/diff.test.ts", "test 00"), 3]]);
    const actions = plan(many(12), open, area);

    expect(actions.map(({ type }) => type)).toEqual(["comment", "create"]);

    const summary = actions[1];

    expect(summary?.type === "create" && summary.title).toBe("Nightly: 11 tests fail at once");
    expect(markersOf(summary?.body ?? "")).toEqual([summaryKey]);
    expect(summary?.body).toContain("test 11");
  });

  it("should comment on the open summary issue instead of opening another", () => {
    expect(plan(many(11), new Map([[summaryKey, 9]]), area)).toEqual([
      expect.objectContaining({ type: "comment", issue: 9 }),
    ]);
  });

  it("should do nothing for a run without failures", () => {
    expect(plan([], new Map(), area)).toEqual([]);
  });

  it("should name the zones of a test, or how many", () => {
    expect(titleIn(["UTC", "Asia/Tokyo"])).toBe(
      "Nightly: diff.test.ts › a fails in UTC, Asia/Tokyo"
    );
    expect(titleIn(["UTC", "Asia/Tokyo", "Asia/Kolkata", "Pacific/Chatham"])).toBe(
      "Nightly: diff.test.ts › a fails in 4 zones"
    );
  });

  it("should keep every body under GitHub's limit, with its pipeline and mark at the end", () => {
    const bodies = [
      ...plan([long("a")], new Map(), area),
      ...plan([long("a")], new Map([[keyOf("tests/unit/diff.test.ts", "a"), 7]]), area),
      ...plan(
        Array.from({ length: 300 }, (_, index) => long(`${"t".repeat(5000)} ${index}`)),
        new Map(),
        area
      ),
      mutationIssue({
        workflow: "mutation",
        pipeline: 5,
        commit: "def456",
        total: 100,
        jobs: Array.from({ length: 100 }, (_, index) => ({
          name: `mutation-${index}`,
          url: "https://app.circleci.com/jobs/3",
          status: "failed",
          step: null,
          output: "e".repeat(10_000),
        })),
      }),
    ].map(({ body }) => body);

    for (const body of bodies) {
      expect(body.length).toBeLessThan(maxBody);
      expect(body.split("\n").filter((line) => line.startsWith("```")).length % 2).toBe(0);
      expect(doneOf(body)).toHaveLength(1);
      expect(body).toMatch(/CircleCI pipeline \d+\.\n<!-- nightly-run:\S* -->$/);
    }

    expect(bodies[2]).toContain("- and 250 more");
  });

  it("should list a summary's tests in inline code, which mentions nobody", () => {
    const tests = Array.from({ length: 11 }, (_, index) => ({
      ...failure(`@vitest \`${index}\` **bold**`),
      message: "@someone broke it\nsecond line",
    }));
    const [summary] = plan(tests, new Map(), area);
    const line = summary?.body.split("\n").find((text) => text.startsWith("- "));

    expect(line).toMatch(/^- `Nightly: diff\.test\.ts › @vitest '0' \*\*bold\*\* fails in UTC`: `/);
    expect(summary?.body).toContain("\n  `@someone broke it`\n");
    expect(summary?.body).not.toContain("second line");
  });

  it("should plan a second run's comment on the issue the first run opened", () => {
    const open = new Map<string, number>();
    const [first] = plan([failure("a")], open, area);

    remember(open, first!, 21);

    const [second] = plan([{ ...failure("a"), pipeline: 43 }], open, area);

    expect(second).toMatchObject({ type: "comment", issue: 21 });
    expect(doneOf(second?.body ?? "")).toEqual([
      doneMarker(43, keyOf("tests/unit/diff.test.ts", "a")),
    ]);
  });
});

describe("marker", () => {
  it("should encode a test's name, and markersOf decode it", () => {
    const test = "a --> b\nc <!-- d";
    const body = `${marker("tests/unit/diff.test.ts", test)}\n\ntext`;

    expect(body.split("\n")[0]).not.toMatch(/-->.*-->/);
    expect(markersOf(body)).toEqual([keyOf("tests/unit/diff.test.ts", test)]);
    expect(markersOf(summaryMarker)).toEqual([summaryKey]);
  });

  it("should skip a marker that isn't encoded right", () => {
    expect(markersOf("<!-- nightly:%E0%A4%A -->")).toEqual([]);
  });
});

describe("post", () => {
  it("should post the others when one fails, and retry only that one next time", async () => {
    const posted = new Set<string>();
    const titles: string[] = [];
    let number = 100;
    const write = async (action: Action) => {
      if (action.type === "create" && action.title.includes(" b ")) throw new Error("422");

      for (const mark of doneOf(action.body)) posted.add(mark);
      titles.push(action.type === "create" ? action.title : "");

      return ++number;
    };
    const open = new Map<string, number>();
    // NOTE: `post` reports the failure on stderr, silenced here and checked instead.
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    onTestFinished(() => {
      error.mockRestore();
    });

    expect(await post(threeActions(), open, posted, write)).toBe(1);
    expect(error).toHaveBeenCalledExactlyOnceWith(
      `Couldn't open "Nightly: diff.test.ts › b fails in UTC":`,
      new Error("422")
    );
    expect(titles).toEqual([
      "Nightly: diff.test.ts › a fails in UTC",
      "Nightly: diff.test.ts › c fails in UTC",
    ]);
    expect([...open]).toEqual([
      [keyOf("tests/unit/diff.test.ts", "a"), 101],
      [keyOf("tests/unit/diff.test.ts", "c"), 102],
    ]);

    const retried: Action[] = [];

    expect(
      await post(threeActions(), new Map(), posted, async (action) => {
        retried.push(action);

        return 103;
      })
    ).toBe(0);
    expect(retried.map((action) => action.type === "create" && action.title)).toEqual([
      "Nightly: diff.test.ts › b fails in UTC",
    ]);
  });

  it("should post a test's comment for each pipeline, once", async () => {
    const open = new Map([[keyOf("tests/unit/diff.test.ts", "a"), 7]]);
    const posted = new Set([doneMarker(42, keyOf("tests/unit/diff.test.ts", "a"))]);
    const written: Action[] = [];
    const write = async (action: Action) => {
      written.push(action);

      return 7;
    };

    await post(plan([failure("a")], open, area), open, posted, write);
    await post(plan([{ ...failure("a"), pipeline: 43 }], open, area), open, posted, write);

    expect(written.map((action) => doneOf(action.body))).toEqual([
      [doneMarker(43, keyOf("tests/unit/diff.test.ts", "a"))],
    ]);
  });
});

describe("areaOf", () => {
  it("should name addons for a test file of an addon, or core", () => {
    expect(
      [
        "tests/unit/chronology.test.ts",
        "tests/unit/recurrence.test.ts",
        "tests/unit/diff.test.ts",
      ].map((file) => areaOf(file, exists))
    ).toEqual(["addons", "addons", "core"]);
  });
});

// NOTE: Excerpts of the outputs of CircleCI pipeline 2540's jobs 24382 (timed out) and 24384.
const replay = "pnpm mutation --mutate 'src/addons/chronology/days.ts,src/locale/af.ts'";
const timedOut = {
  name: "mutation-1",
  url: "https://app.circleci.com/jobs/24382",
  status: "failed",
  step: { name: "Mutation Testing (part 1 of 4)", timedout: true, run_time_millis: 3_593_075 },
  output: [
    `Part 1 of 4. Replay: ${replay}`,
    "Mutation testing  [] 6% (elapsed: ~51m, remaining: ~11h 29m) 1255/9976 Mutants tested (120 survived, 18 timed out)",
    "context deadline exceeded",
  ].join("\n"),
};
const brokenRun = {
  name: "mutation-3",
  url: "https://app.circleci.com/jobs/24384",
  status: "failed",
  step: { name: "Mutation Testing (part 3 of 4)", run_time_millis: 130_133 },
  output: [
    "\u001B[31m02:08:20 (243) ERROR DryRunExecutor\u001B[39m One or more tests failed in the initial test run:",
    "\tA COUNT rule ends in 9999 (#567) > should agree on the end of yearly",
    "\t\tTest timed out in 30000ms.",
    'If this is a long-running test, pass a timeout value as the last argument or configure it globally with "testTimeout".',
    "02:08:20 (243) ERROR Stryker There were failed tests in the initial test run.",
  ].join("\n"),
};

describe("mutationFailure", () => {
  it("should read how far a part that ran out of time got, and its replay command", () => {
    expect(mutationFailure(timedOut)).toMatchObject({
      reason: "time",
      tested: "1255 of 9976",
      survived: "120",
      minutes: 60,
      replay,
      files: ["src/addons/chronology/days.ts", "src/locale/af.ts"],
    });
  });

  it("should read the test that failed the first test run, with its error", () => {
    expect(mutationFailure(brokenRun)).toMatchObject({
      reason: "initial",
      tested: null,
      replay: null,
      files: null,
      tests: [
        {
          name: "A COUNT rule ends in 9999 (#567) > should agree on the end of yearly",
          error: ["Test timed out in 30000ms."],
        },
      ],
    });
  });
});

const issueOf = (jobs: Parameters<typeof mutationIssue>[0]["jobs"]) =>
  mutationIssue({ workflow: "mutation", pipeline: 5, commit: "def456", total: 4, jobs });

describe("mutationIssue", () => {
  it("should say why the run failed, in its title and cause, with a row for each part", () => {
    const action = issueOf([timedOut, brokenRun]);

    expect(action.type === "create" && [action.title, action.labels]).toEqual([
      "Mutation: 1 of 4 parts ran into the time limit, 1 failed the first test run (mutation)",
      ["bug", "mutation"],
    ]);
    expect(action.body).toContain(
      "**Cause:** 1 of 4 parts ran into CircleCI's time limit, 1 failed Stryker's first test run."
    );
    expect(action.body).toContain(
      "| [mutation-1](https://app.circleci.com/jobs/24382) | ran into the time limit | 1255 of 9976 | 60 min | 120 |"
    );
    expect(action.body).toContain("Test timed out in 30000ms.");
    expect(action.body).toContain(replay);
    expect(action.body).toContain("CircleCI pipeline 5");
    expect(doneOf(action.body)).toEqual([doneMarker(5, "mutation:mutation")]);
  });

  it("should leave the cause unknown for output that says none, with its end", () => {
    const action = issueOf([{ ...brokenRun, output: "Killed" }]);

    expect(action.type === "create" && action.title).toBe("Mutation: the mutation run failed");
    expect(action.body).toContain("**Cause:** unknown");
    expect(action.body).toContain("Killed");
  });

  it("should never cut a replay command", () => {
    const command = `pnpm mutation --mutate '${"src/locale/af.ts,".repeat(500)}src/a.ts'`;
    const action = issueOf([{ ...timedOut, output: `Part 1 of 4. Replay: ${command}` }]);

    expect(action.body).toContain(command);
  });
});

describe("pickMilestone", () => {
  it("should take the open milestone due first", () => {
    expect(
      pickMilestone([
        milestone("v0.4.0", "2027-03-01T00:00:00Z"),
        milestone("v0.2.0"),
        milestone("v0.5.0", "2027-01-01T00:00:00Z"),
      ])?.title
    ).toBe("v0.5.0");
  });

  it("should take the lowest version when none is due, or none", () => {
    expect(
      pickMilestone([milestone("v0.10.0"), milestone("v0.4.0"), milestone("v1.0.0")])?.title
    ).toBe("v0.4.0");
    expect(pickMilestone([])).toBeNull();
  });

  it("should take yugajs's only, whatever another package's version or due date", () => {
    const codemod = milestone("codemod v0.2.0");

    expect(pickMilestone([milestone("v0.6.0"), codemod, milestone("v0.5.1")])?.title).toBe(
      "v0.5.1"
    );
    expect(
      pickMilestone([
        milestone("codemod v0.2.0", "2027-01-01T00:00:00Z"),
        milestone("v0.6.0", "2027-03-01T00:00:00Z"),
        milestone("v0.5.1"),
      ])?.title
    ).toBe("v0.6.0");
    expect(pickMilestone([codemod, milestone("v0.5.1 docs"), milestone("Backlog")])).toBeNull();
  });

  it("should skip pre-releases, due or not", () => {
    expect(pickMilestone([milestone("v0.1.0-alpha.0"), milestone("v0.4.0")])?.title).toBe("v0.4.0");
    expect(
      pickMilestone([milestone("v0.5.0-beta.1", "2027-01-01T00:00:00Z"), milestone("v0.4.0")])
        ?.title
    ).toBe("v0.4.0");
    expect(pickMilestone([milestone("v0.1.0-alpha.0")])).toBeNull();
  });
});

// NOTE: The shape of job 26873 (`nightly-browser`, API v1.1): its tests passed, and the step of the
// published types was stopped for printing nothing.
const silent: FailedStep = {
  name: "Published Types, Every Setup 📦",
  failed: null,
  timedout: true,
  infrastructure_fail: null,
  exit_code: null,
  run_time_millis: 603_931,
  output:
    "\u001B[1m RUN \u001B[22m v5.1.2 /root/project/packages/yugajs\r\n\r\nToo long with no output (exceeded 10m0s): context deadline exceeded\r\n",
};
const browser = {
  name: "nightly-browser",
  url: "https://app.circleci.com/jobs/26873",
  status: "failed",
  steps: [silent],
};
const exited = (name: string, output: string): FailedStep => ({
  name,
  failed: true,
  exit_code: 1,
  output,
});
const inBrowser: Failure = { ...failure("a"), project: "browser (chromium)" };
const failLine =
  "\u001B[41m FAIL \u001B[49m \u001B[43m browser (chromium) \u001B[49m tests/unit/diff.test.ts > a\r\n";

describe("stepFailures", () => {
  it("should report a step stopped for printing nothing, and open an issue for it", () => {
    const found = stepFailures(browser, []);

    expect(found).toEqual([
      {
        job: "nightly-browser",
        url: browser.url,
        step: silent.name,
        why: "printed nothing for 10m0s",
        log: " RUN  v5.1.2 /root/project/packages/yugajs\nToo long with no output (exceeded 10m0s): context deadline exceeded",
        replay: null,
      },
    ]);

    const [action] = planSteps(found, job, new Map());

    expect(action).toMatchObject({
      type: "create",
      title: `Nightly: ${silent.name} printed nothing for 10m0s in nightly-browser`,
      labels: ["bug", "nightly"],
    });
    expect(action?.body).toContain("CircleCI pipeline 42.");
  });

  it("should comment on the step's open issue rather than open another", () => {
    const open = new Map<string, number>();
    const [first] = planSteps(stepFailures(browser, []), job, open);

    remember(open, first!, 9);

    expect(planSteps(stepFailures(browser, []), { ...job, pipeline: 43 }, open)).toMatchObject([
      { type: "comment", issue: 9 },
    ]);
  });

  it("should leave a step that its failing tests explain to their issues", () => {
    const steps = [exited("Test Chromium, Shuffled 🧭", failLine), silent];

    expect(stepFailures({ ...browser, steps }, [inBrowser]).map(({ step }) => step)).toEqual([
      silent.name,
    ]);
  });

  it("should report a step that fails on something else, whatever tests failed", () => {
    const step = exited(
      "Edge Cases of the Generators 🎯",
      "Replay: pnpm test:edge-cases\r\nCannot find module\r\n"
    );

    expect(stepFailures({ ...browser, steps: [step] }, [inBrowser])).toMatchObject([
      { step: step.name, why: "exited with code 1", replay: "pnpm test:edge-cases" },
    ]);
    expect(
      stepFailures({ ...browser, steps: [exited("Test", failLine)] }, [
        { ...inBrowser, kind: "flaky" },
      ])
    ).toHaveLength(1);
  });

  it("should take a failing test's line in another project for its own, and no other test's", () => {
    const node = exited(
      "Fixtures Match Node.js 🟢",
      failLine.replace("browser (chromium)", "node")
    );
    const other = exited("Fixtures", `${node.output} FAIL  node  tests/unit/diff.test.ts > b\n`);

    expect(stepFailures({ ...browser, steps: [node] }, [inBrowser])).toEqual([]);
    expect(stepFailures({ ...browser, steps: [other] }, [inBrowser])).toHaveLength(1);
  });

  it("should report nothing of a job that was cancelled or succeeded", () => {
    for (const status of ["canceled", "success"])
      expect(stepFailures({ ...browser, status }, [])).toEqual([]);
  });

  it("should report a failed job with no failed step, unless its tests say why", () => {
    const lost = { ...browser, status: "infrastructure_fail", steps: [] };

    expect(stepFailures(lost, [])).toMatchObject([{ why: "ended as infrastructure_fail" }]);
    expect(stepFailures(lost, [inBrowser])).toEqual([]);
  });

  it("should open one issue for more steps than the limit", () => {
    const steps = Array.from({ length: 11 }, (_, index) => ({
      ...stepFailures(browser, [])[0]!,
      job: `nightly-${index}`,
    }));
    const actions = planSteps(steps, job, new Map());

    expect(actions).toMatchObject([
      { type: "create", title: "Nightly: 11 job steps fail at once" },
    ]);

    const open = new Map<string, number>();

    remember(open, actions[0]!, 3);

    expect(planSteps(steps, job, open)).toMatchObject([{ type: "comment", issue: 3 }]);
  });
});

describe("a test that passed and printed a warning", () => {
  const message = 'yugajs: this factory has no packs for "en-gb"';

  it("should not count, in CircleCI's results or in a JUnit report", () => {
    // NOTE: CircleCI calls the `<system-err>` of a passed test its result.
    expect(
      failuresOf(
        [
          {
            classname: "browser (chromium) > tests/unit/api.test.ts",
            name: "a",
            result: "system-err",
            message,
          },
        ],
        job
      )
    ).toEqual([]);

    const xml = `<testcase classname="x" name="a"><system-err>${message}</system-err></testcase>`;

    expect(failuresOf(parseJUnit(xml), job)).toEqual([]);
  });
});

// NOTE: Two failed jobs, the steps of the first can't be fetched.
const page = (items: object[]) => ({ items, next_page_token: null });
const answer = (url: string) => {
  if (url.endsWith("/job"))
    return page([
      { job_number: 1, name: "nightly-a", status: "failed" },
      { job_number: 2, name: "nightly-b", status: "failed" },
    ]);

  if (url.endsWith("/1/artifacts"))
    return page([{ path: "test-results/a.json", url: "https://a.test/meta" }]);

  if (url.endsWith("/1/tests"))
    return page([
      { classname: "unit > tests/unit/diff.test.ts", name: "a", result: "failure", message: "" },
    ]);

  if (url.endsWith("/2/artifacts")) return page([]);
  if (url === "https://a.test/meta") return job.meta;
  if (url.endsWith("/yuga/2")) return { steps: [{ actions: [silent] }] };

  throw new TypeError("fetch failed");
};
const stub = () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});

  vi.stubGlobal("fetch", async (url: string) => Response.json(answer(url)));
  onTestFinished(() => {
    error.mockRestore();
    log.mockRestore();
    vi.unstubAllGlobals();
  });
};

describe("a job that can't be read", () => {
  const run = { number: 42, commit: "abc123" };

  it("should not stop a nightly run's others, and keep its failing tests", async () => {
    stub();

    const found = await nightlyRun(run, { id: "w" });

    expect(found.unread).toBe(1);
    expect(found.failures.map(({ test }) => test)).toEqual(["a"]);
    expect(found.steps.map(({ job: name }) => name)).toEqual(["nightly-b"]);
  });

  it("should not stop a mutation run's others, and be reported as unread", async () => {
    stub();

    const found = await mutationRun(run, { id: "w", name: "mutation" });

    expect(found.unread).toBe(1);
    expect(found.jobs.map(({ name, output }) => [name, output])).toEqual([
      ["nightly-a", "Its steps couldn't be read, see the job."],
      ["nightly-b", ""],
    ]);
  });

  it("should not stop the other pipelines, or show a URL's token", async () => {
    stub();

    const pipeline = { created_at: new Date().toISOString(), vcs: { revision: "abc123" } };

    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/pipeline?"))
        return Response.json(
          page([
            { ...pipeline, id: "p1", number: 1 },
            { ...pipeline, id: "p2", number: 2 },
          ])
        );

      return url.includes("/p1/")
        ? new Response("", { status: 500 })
        : Response.json(page([{ id: "w", name: "nightly", status: "failed" }]));
    });

    const { found, unread } = await runs();

    expect(unread).toBe(1);
    expect(found.map(({ pipeline: { number } }) => number)).toEqual([2]);
    expect(String(vi.mocked(console.error).mock.calls[0]![1])).toMatch(/workflow: 500/);

    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));

    await expect(get("https://a.test/output?token=secret")).rejects.toThrow(
      /^https:\/\/a\.test\/output: 500/
    );
  });
});
