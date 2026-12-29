// NOTE: Opens GitHub issues for the scheduled CircleCI runs (`.github/workflows/ci-issues.yaml`):
//
// - The nightly (`nightly.yml`): one issue per failing test, failed after its retries or flaky
//   (passed on a retry), from the test results of every job. A test that already has an open issue
//   (its marker, `<!-- nightly:<file::test, URI-encoded> -->`, in the body) gets a comment instead.
//   Past `limit` new issues in a run (a broken `main`), one summary issue lists them instead. A job
//   without its run's facts (`test-results/*.json`) but with reports (the old `ci.yml` nightly's)
//   is skipped. A step that failed or timed out and that no failing test explains (stopped for
//   printing nothing, a command that writes no report) opens an issue of its own, one per job and
//   step, with the same rules.
// - Mutation testing (`mutation.yml`, `mutation-static.yml`): one issue per failed run, a job that
//   failed (Stryker couldn't run). A low score isn't a failure.
//
// It reads CircleCI's public API (the project is public, no token) and writes with the workflow's
// `GITHUB_TOKEN`. Each issue and comment is posted once: its body has a mark of what it reports and
// for which pipeline (`<!-- nightly-run:<pipeline>:<what> -->`), and its text names the pipeline
// ("CircleCI pipeline 123"), which a search finds. One that fails is logged, the others are still
// posted, and the next run retries it. Issues are never closed here.
//
//   node .circleci/issues.ts [--dry-run]                       # the last 2 days' runs on `main`
//   node .circleci/issues.ts --dry-run --junit <xml> --meta <json>  # one JUnit report, a local one
//
// `--dry-run` prints what it would open and comment, and writes nothing.
// oxlint-disable no-await-in-loop -- one request at a time: CircleCI's pages follow each other, and
// GitHub's issues are opened in order, under its rate limits for content.
import { existsSync, readFileSync } from "node:fs";
import { basename } from "node:path";

/**
 * A test that failed (after its retries) or was flaky in a nightly job.
 */
export interface Failure {
  readonly file: string;
  readonly test: string;
  readonly project: string;
  readonly kind: "failed" | "flaky";
  readonly message: string;
  readonly zone: string;
  readonly now: string | null;
  readonly fcSeed: string | null;
  readonly seed: number | null;
  readonly replay: string;
  readonly job: string;
  readonly commit: string;
  readonly pipeline: number;
}

/**
 * What a run does on GitHub.
 */
export type Action =
  | {
      readonly type: "create";
      readonly title: string;
      readonly body: string;
      readonly labels: ReadonlyArray<string>;
    }
  | { readonly type: "comment"; readonly issue: number; readonly body: string };

/**
 * The key of a failing test, in its issue's marker.
 */
export const keyOf = (file: string, test: string): string => `${file}::${test}`;

/**
 * The marker of a failing test's issue, in its body: its key, encoded (a test's name may hold
 * `-->`).
 */
export const marker = (file: string, test: string): string =>
  `<!-- nightly:${encodeURIComponent(keyOf(file, test))} -->`;

/**
 * The key of the summary issue, when a run has more new failures than its limit.
 */
export const summaryKey = "summary";

/**
 * The marker of the summary issue.
 */
export const summaryMarker = `<!-- nightly:${summaryKey} -->`;

/**
 * A marker's text, decoded, or `null` when it isn't encoded right.
 */
function decode(text: string): string | null {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/**
 * The keys of the markers in an issue's body (a test's, or the summary's), decoded.
 */
export const markersOf = (body: string): string[] =>
  [...body.matchAll(/<!-- nightly:(\S*) -->/g)]
    .map(([, text = ""]) => decode(text))
    .filter((key) => key !== null);

/**
 * The mark of what an issue or comment reports (a test's key, the summary's, a mutation
 * workflow's), for a pipeline: in its body, so that it's posted once.
 */
export const doneMarker = (pipeline: number, what: string): string =>
  `<!-- nightly-run:${pipeline}:${encodeURIComponent(what)} -->`;

/**
 * The marks of what was posted, in issues' and comments' bodies.
 */
export const doneOf = (body: string): string[] => body.match(/<!-- nightly-run:\S* -->/g) ?? [];

const flakyMessage = /^Failed, then passed on retry/;

/**
 * The area label of a test file: `addons` when it tests an addon, or core.
 */
export function areaOf(file: string, exists: (path: string) => boolean = existsSync): string {
  const name = basename(file).replace(/\.test\.ts$/, "");

  return exists(`src/addons/${name}`) ? "addons" : "core";
}

/**
 * The run's facts that every failure of a job shares.
 */
export interface Job {
  readonly meta: {
    readonly night: string;
    readonly seed: number;
    readonly replay: string;
    readonly projects: Readonly<
      Record<string, { readonly zone: string; readonly now: string; readonly fcSeed: string }>
    >;
  } | null;
  readonly url: string;
  readonly commit: string;
  readonly pipeline: number;
}

/**
 * A job's failures, from its test results (CircleCI's, or a JUnit report's).
 */
export function failuresOf(
  tests: ReadonlyArray<{
    readonly classname: string;
    readonly name: string;
    readonly result: string;
    readonly message: string;
  }>,
  job: Job
): Failure[] {
  return tests
    .filter(({ result }) => result === "failure" || result === "error")
    .map(({ classname, name, message }) => {
      const [project = "", file = ""] = classname.split(" > ");
      const facts = job.meta?.projects[project];
      const zone = facts?.zone ?? project;
      const replay = `${job.meta?.replay ?? "pnpm vitest run"} --project "${project}" ${file}`;

      return {
        file,
        test: name,
        project,
        kind: flakyMessage.test(message) ? "flaky" : "failed",
        message,
        zone,
        now: facts?.now ?? null,
        fcSeed: facts?.fcSeed ?? null,
        seed: job.meta?.seed ?? null,
        replay,
        job: job.url,
        commit: job.commit,
        pipeline: job.pipeline,
      };
    });
}

/**
 * XML's five entities, unescaped.
 */
const unescape = (text: string) =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");

/**
 * An attribute of an XML tag, unescaped.
 */
const attribute = (tag: string, name: string) =>
  unescape(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");

/**
 * The test cases of a JUnit report (`.circleci/junit.ts`'s), as CircleCI's test results.
 */
export function parseJUnit(xml: string) {
  return [...xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)].map(
    ([, tag = "", inner = ""]) => {
      const failure = /<(failure|error)\b([^>]*)/.exec(inner);

      return {
        classname: attribute(tag, "classname"),
        name: attribute(tag, "name"),
        result: failure ? "failure" : /<skipped/.test(inner) ? "skipped" : "success",
        message: failure ? attribute(failure[2] ?? "", "message") : "",
      };
    }
  );
}

/**
 * The most characters of a body: GitHub's limit is 65,536, for issues and comments.
 */
export const maxBody = 60_000;

/**
 * The most characters of an error message in a body.
 */
const maxMessage = 2000;

/**
 * The most tests a summary lists.
 */
const maxListed = 50;

/**
 * A text cut to `max` characters, saying so.
 */
const clip = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max)}\n… (${text.length - max} more characters)`;

const fence = (text: string) =>
  `\`\`\`\n${clip(text, maxMessage).replaceAll("```", "'''")}\n\`\`\``;

/**
 * Text in inline code: no Markdown and no `@` mention inside, one line, at most `max` characters.
 */
const code = (text: string, max = 200) => {
  const line = text.split("\n")[0]?.replaceAll("`", "'") ?? "";

  return `\`${line.length > max ? `${line.slice(0, max - 1)}…` : line}\``;
};

/**
 * A body of lines, and its end (the pipeline and the mark of what it reports), cut to `maxBody`:
 * whole lines, with an open fence closed.
 */
function bodyOf(lines: ReadonlyArray<string>, end: ReadonlyArray<string>): string {
  const tail = end.join("\n");
  const room = maxBody - tail.length - 100;
  const kept: string[] = [];
  let length = 0;

  for (const line of lines) {
    if (length + line.length + 1 > room) {
      const fences = kept.filter((text) => text.startsWith("```")).length;

      kept.push(...(fences % 2 === 1 ? ["```"] : []), "", "… (cut, the body is too long)");
      break;
    }

    kept.push(line);
    length += line.length + 1;
  }

  return [...kept, "", tail].join("\n");
}

/**
 * The end of a body: the commit and pipeline it reports, and the mark of what.
 */
const endOf = (failure: Failure, what: string) => [
  `Commit ${failure.commit}, CircleCI pipeline ${failure.pipeline}.`,
  doneMarker(failure.pipeline, what),
];

/**
 * The lines that tell where each failure happened, the same in an issue and a comment.
 */
function occurrences(failures: ReadonlyArray<Failure>): string[] {
  const rows = failures.map(
    (failure) =>
      `| ${failure.project} | ${failure.now ?? "(not pinned)"} | ${failure.fcSeed ?? "-"} | ${failure.seed ?? "-"} | ${failure.kind} | [job](${failure.job}) |`
  );

  return [
    "| Project (zone, now) | `YUGA_NOW` | `FC_SEED` | `--sequence.seed` | Result | CircleCI |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "**Error:**",
    "",
    fence(failures[0]!.message || "(no message)"),
  ];
}

/**
 * The body of a failing test's new issue.
 */
function issueBody(key: string, failures: ReadonlyArray<Failure>): string {
  const first = failures[0]!;

  return bodyOf(
    [
      marker(first.file, first.test),
      "",
      fence(first.replay),
      "",
      "**Cause:** unknown",
      "",
      "**Found by:** the nightly",
      "",
      ...occurrences(failures),
    ],
    endOf(first, key)
  );
}

/**
 * The title of a failing test's issue: its zones, up to 3, or how many.
 */
function titleOf(failures: ReadonlyArray<Failure>): string {
  const first = failures[0]!;
  const test = first.test.length > 120 ? `${first.test.slice(0, 119)}…` : first.test;
  const verb = failures.every(({ kind }) => kind === "flaky") ? "is flaky" : "fails";
  const zones = [...new Set(failures.map(({ zone }) => zone))];
  const where = zones.length <= 3 ? zones.join(", ") : `${zones.length} zones`;

  return `Nightly: ${basename(first.file)} › ${test} ${verb} in ${where}`;
}

/**
 * What a nightly run does: a comment on each failing test's open issue, a new issue for each other
 * one, or one summary issue (a new one, or a comment on the open one) when they're more than
 * `limit`. `open` maps the keys of the open issues' markers (`markersOf`) to their numbers.
 */
export function plan(
  failures: ReadonlyArray<Failure>,
  open: ReadonlyMap<string, number>,
  area: (file: string) => string,
  limit = 10
): Action[] {
  const groups = new Map<string, Failure[]>();

  for (const failure of failures) {
    const key = keyOf(failure.file, failure.test);

    groups.set(key, [...(groups.get(key) ?? []), failure]);
  }

  const sorted = [...groups].toSorted(([a], [b]) => a.localeCompare(b));
  const recurring = sorted.filter(([key]) => open.has(key));
  const fresh = sorted.filter(([key]) => !open.has(key));
  const actions: Action[] = recurring.map(([key, group]) => ({
    type: "comment",
    issue: open.get(key)!,
    body: bodyOf(["Again in the nightly:", "", ...occurrences(group)], endOf(group[0]!, key)),
  }));

  if (fresh.length <= limit)
    return [
      ...actions,
      ...fresh.map(([key, group]): Action => ({
        type: "create",
        title: titleOf(group),
        body: issueBody(key, group),
        labels: ["bug", area(group[0]!.file), "nightly"],
      })),
    ];

  const first = fresh[0]![1][0]!;
  const list = fresh
    .slice(0, maxListed)
    .map(
      ([, group]) =>
        `- ${code(titleOf(group))}: ${code(group[0]!.replay, 500)}\n  ${code(group[0]!.message)}`
    );
  const more = fresh.length - maxListed;
  const summary = [
    `${fresh.length} tests failed or were flaky in the nightly for the first time, more than ${limit}: one issue for all of them (\`main\` may be broken).`,
    "",
    ...list,
    ...(more > 0 ? [`- and ${more} more`] : []),
  ];
  const end = endOf(first, summaryKey);
  const openSummary = open.get(summaryKey);

  return [
    ...actions,
    openSummary === undefined
      ? {
          type: "create",
          title: `Nightly: ${fresh.length} tests fail at once`,
          body: bodyOf(
            [
              summaryMarker,
              "",
              "**Cause:** unknown",
              "",
              "**Found by:** the nightly",
              "",
              ...summary,
            ],
            end
          ),
          labels: ["bug", "nightly"],
        }
      : { type: "comment", issue: openSummary, body: bodyOf(summary, end) },
  ];
}

/**
 * Notes the markers of an opened issue in `open`, so that a later run's plan comments on it.
 */
export function remember(open: Map<string, number>, action: Action, issue: number): void {
  if (action.type === "create") for (const key of markersOf(action.body)) open.set(key, issue);
}

/**
 * Posts each action not posted yet (its marks aren't all in `posted`), one at a time, and notes the
 * issues it opens in `open`. One that fails is logged and doesn't stop the others. The number that
 * failed.
 */
export async function post(
  actions: ReadonlyArray<Action>,
  open: Map<string, number>,
  posted: ReadonlySet<string>,
  write: (action: Action) => Promise<number>
): Promise<number> {
  let failed = 0;

  for (const action of actions) {
    const marks = doneOf(action.body);

    if (marks.length > 0 && marks.every((mark) => posted.has(mark))) continue;

    try {
      remember(open, action, await write(action));
    } catch (error) {
      failed++;
      console.error(
        `Couldn't ${action.type === "create" ? `open "${action.title}"` : `comment on #${action.issue}`}:`,
        error
      );
    }
  }

  return failed;
}

/**
 * A step of a CircleCI job that failed or timed out (API v1.1), with its output.
 */
export interface FailedStep {
  readonly name: string;
  readonly failed?: boolean | null;
  readonly timedout?: boolean | null;
  readonly infrastructure_fail?: boolean | null;
  readonly exit_code?: number | null;
  readonly run_time_millis?: number | null;
  readonly output: string;
}

/**
 * A nightly job's step that no failing test explains.
 */
export interface StepFailure {
  readonly job: string;
  readonly url: string;
  readonly step: string;
  readonly why: string;
  readonly log: string;
  readonly replay: string | null;
}

// NOTE: A job that didn't succeed. A cancelled one was stopped by a person or a newer run.
const failedStatuses = new Set(["failed", "timedout", "infrastructure_fail", "terminated-unknown"]);

/**
 * Text without the terminal's codes, one line per line or redrawn line.
 */
const plain = (text: string) =>
  // oxlint-disable-next-line no-control-regex -- the terminal's codes.
  text.replaceAll(/\u001B\[[\d;?]*[A-Za-z]/g, "").replaceAll(/\r\n?/g, "\n");

/**
 * The steps of a nightly job to report: those that failed or timed out, but the ones whose failing
 * tests have their own issues. A job that ended so with no such step and no failing test is
 * reported as a whole.
 */
export function stepFailures(
  job: {
    readonly name: string;
    readonly url: string;
    readonly status: string;
    readonly steps: ReadonlyArray<FailedStep>;
  },
  failures: ReadonlyArray<Failure>
): StepFailure[] {
  if (!failedStatuses.has(job.status)) return [];

  const failed = failures.filter(({ kind }) => kind === "failed");
  const of = (step: string, why: string, output: string): StepFailure => ({
    job: job.name,
    url: job.url,
    step,
    why,
    log: output
      .split("\n")
      .filter((line) => line.trim())
      .slice(-30)
      .join("\n")
      .slice(1 - maxMessage),
    replay: /^Replay: (pnpm .+)$/m.exec(output)?.[1] ?? null,
  });

  if (job.steps.length === 0)
    return failed.length > 0 ? [] : [of("(no step)", `ended as ${job.status}`, "")];

  return job.steps.flatMap((step) => {
    const output = plain(step.output);
    // NOTE: CircleCI's own line, and only a duration of it goes into the issue.
    const silent = /^Too long with no output \(exceeded ((?:\d+[hms])+)\)/m.exec(output)?.[1];
    const stopped = silent !== undefined || step.timedout || step.infrastructure_fail;
    // NOTE: Vitest heads each failing test's error with a `FAIL` line: the step is explained when
    // it has some, and each names a test that has its own issue (in any project, the issue is the
    // test's).
    const headings = output.split("\n").filter((line) => /^\s*FAIL\s/.test(line));
    const explained =
      !stopped &&
      headings.length > 0 &&
      headings.every((line) =>
        failed.some(({ file, test }) => line.includes(file) && line.includes(test))
      );

    if (explained) return [];

    let why = step.exit_code ? `exited with code ${step.exit_code}` : "failed";

    if (step.infrastructure_fail) why = "hit an infrastructure failure";
    if (step.timedout) why = "ran out of time";
    if (silent !== undefined) why = `printed nothing for ${silent}`;

    return [of(step.name, why, output)];
  });
}

/**
 * What a nightly run does with its failed steps, as `plan` does with its tests: a comment on the
 * open issue of the job's step, else a new one, or one summary past `limit`.
 */
export function planSteps(
  steps: ReadonlyArray<StepFailure>,
  run: { readonly commit: string; readonly pipeline: number },
  open: ReadonlyMap<string, number>,
  limit = 10
): Action[] {
  const keyFor = ({ job, step }: StepFailure) => keyOf(`step:${job}`, step);
  const end = (what: string) => [
    `Commit ${run.commit}, CircleCI pipeline ${run.pipeline}.`,
    doneMarker(run.pipeline, what),
  ];
  const occurrence = (step: StepFailure) => [
    `The step ${code(step.step)} of the job [${step.job}](${step.url}) ${step.why}.`,
    ...(step.replay ? ["", "Replay:", "", fence(step.replay)] : []),
    "",
    "**The end of its output:**",
    "",
    fence(step.log || "(no output)"),
  ];
  const recurring = steps.filter((step) => open.has(keyFor(step)));
  const fresh = steps.filter((step) => !open.has(keyFor(step)));
  const comments: Action[] = recurring.map((step) => ({
    type: "comment",
    issue: open.get(keyFor(step))!,
    body: bodyOf(["Again in the nightly:", "", ...occurrence(step)], end(keyFor(step))),
  }));
  const header = ["**Cause:** unknown", "", "**Found by:** the nightly", ""];

  if (fresh.length <= limit)
    return [
      ...comments,
      ...fresh.map((step): Action => ({
        type: "create",
        title: `Nightly: ${step.step} ${step.why} in ${step.job}`,
        body: bodyOf(
          [marker(`step:${step.job}`, step.step), "", ...header, ...occurrence(step)],
          end(keyFor(step))
        ),
        labels: ["bug", "nightly"],
      })),
    ];

  const summary = [
    `${fresh.length} job steps failed with no failing test to explain them, more than ${limit}: one issue for all of them.`,
    "",
    ...fresh
      .slice(0, maxListed)
      .map(({ job, url, step, why }) => `- [${job}](${url}): ${code(step)} ${why}`),
  ];
  const openSummary = open.get(stepsKey);

  return [
    ...comments,
    openSummary === undefined
      ? {
          type: "create",
          title: `Nightly: ${fresh.length} job steps fail at once`,
          body: bodyOf([`<!-- nightly:${stepsKey} -->`, "", ...header, ...summary], end(stepsKey)),
          labels: ["bug", "nightly"],
        }
      : { type: "comment", issue: openSummary, body: bodyOf(summary, end(stepsKey)) },
  ];
}

/**
 * The key of the summary issue of failed steps.
 */
const stepsKey = "steps";

/**
 * A failed mutation job: its step that failed or timed out, and that step's output (CircleCI keeps
 * its end only, past 400,000 characters).
 */
export interface MutationJob {
  readonly name: string;
  readonly url: string;
  readonly status: string;
  readonly step: {
    readonly name: string;
    readonly timedout?: boolean | null;
    readonly run_time_millis?: number | null;
  } | null;
  readonly output: string;
}

/**
 * What a mutation job's output says of it: nothing it can't read.
 */
export function mutationFailure(job: MutationJob) {
  // eslint-disable-next-line no-control-regex
  const output = job.output.replaceAll(/\u001B\[[\d;]*[A-Za-z]/g, "");
  const initial = /failed in the initial test run:\n([\s\S]*?)\n(?:If this is|.*\bERROR\b)/.exec(
    output
  );
  const tests: { name: string; error: string[] }[] = [];

  // NOTE: Stryker indents a test's name once, and its error's lines twice.
  for (const line of initial?.[1]?.split("\n") ?? []) {
    if (/^\t[^\t]/.test(line)) tests.push({ name: line.slice(1), error: [] });
    else tests.at(-1)?.error.push(line.replace(/^\t\t/, ""));
  }

  const progress = [...output.matchAll(/(\d+)\/(\d+) (?:Mutants )?tested \((\d+) survived/g)].at(
    -1
  );
  const replay = /Replay: (pnpm \S+ --mutate '[^'\n]*')/.exec(output)?.[1] ?? null;
  const millis = job.step?.run_time_millis;
  const reason: keyof typeof reasons = initial
    ? "initial"
    : job.step?.timedout
      ? "time"
      : "unknown";

  return {
    name: job.name,
    url: job.url,
    reason,
    tested: progress ? `${progress[1]} of ${progress[2]}` : null,
    survived: progress?.[3] ?? null,
    minutes: millis ? Math.round(millis / 60_000) : null,
    tests,
    replay,
    files: replay ? /--mutate '([^']*)'/.exec(replay)![1]!.split(",") : null,
    // NOTE: The end of the output, when it says no reason itself.
    log: output.split("\n").slice(-30).join("\n").trim() || `The job's status is ${job.status}.`,
  };
}

const reasons = {
  time: ["ran into the time limit", "ran into CircleCI's time limit"],
  initial: ["failed the first test run", "failed Stryker's first test run"],
  unknown: ["failed for an unknown reason", "failed for an unknown reason"],
} as const;

const details = (summary: string, text: string) => [
  `<details><summary>${summary}</summary>`,
  "",
  "```",
  text,
  "```",
  "",
  "</details>",
  "",
];

/**
 * The issue of a failed mutation run.
 */
export function mutationIssue(run: {
  readonly workflow: string;
  readonly pipeline: number;
  readonly commit: string;
  readonly total: number;
  readonly jobs: ReadonlyArray<MutationJob>;
}): Action {
  const failed = run.jobs.map(mutationFailure);
  const counts = (["time", "initial", "unknown"] as const)
    .map((reason) => ({ reason, count: failed.filter((part) => part.reason === reason).length }))
    .filter(({ count }) => count > 0);
  const known = counts.some(({ reason }) => reason !== "unknown");
  const sentence = (long: 0 | 1) =>
    counts
      .map(({ reason, count }, index) =>
        index
          ? `${count} ${reasons[reason][long]}`
          : `${count} of ${run.total} parts ${reasons[reason][long]}`
      )
      .join(", ");

  return {
    type: "create",
    title: known
      ? `Mutation: ${sentence(0)} (${run.workflow})`
      : `Mutation: the ${run.workflow} run failed`,
    body: bodyOf(
      [
        `Stryker didn't finish in ${run.jobs.length} of ${run.total} job(s) of the \`${run.workflow}\` workflow (a low score doesn't fail it).`,
        "",
        `**Cause:** ${known ? `${sentence(1)}.` : "unknown"}`,
        "",
        `**Found by:** the ${run.workflow} run`,
        "",
        "| Part | What happened | Mutants tested | Time | Survived |",
        "| --- | --- | --- | --- | --- |",
        ...failed.map(
          (part) =>
            `| [${part.name}](${part.url}) | ${reasons[part.reason][0]} | ${part.tested ?? ""} | ${part.minutes === null ? "" : `${part.minutes} min`} | ${part.survived ?? ""} |`
        ),
        "",
        ...failed.flatMap((part) =>
          part.tests.flatMap(({ name, error }) => [
            `**${part.name}**, failing test ${code(name)}:`,
            "",
            fence(error.join("\n")),
            "",
          ])
        ),
        ...failed.flatMap((part) =>
          part.replay ? details(`${part.name}: replay`, part.replay) : []
        ),
        ...failed.flatMap((part) =>
          part.reason === "unknown"
            ? [`**${part.name}**, the end of its output:`, "", fence(part.log), ""]
            : []
        ),
        ...failed.flatMap((part) =>
          part.files
            ? details(
                `${part.name}: its ${part.files.length} files${part.tested ? ", not tested in full" : ", not tested"}`,
                part.files.join("\n")
              )
            : []
        ),
      ],
      [
        `Commit ${run.commit}, CircleCI pipeline ${run.pipeline}.`,
        doneMarker(run.pipeline, `mutation:${run.workflow}`),
      ]
    ),
    labels: ["bug", "mutation"],
  };
}

/**
 * The numbers of a version, in a milestone's title.
 */
const version = (title: string) => (title.match(/\d+/g) ?? []).map(Number);

/**
 * Two milestones' titles, by version.
 */
const compare = (a: string, b: string) => {
  const [x, y] = [version(a), version(b)];

  for (let index = 0; index < Math.max(x.length, y.length); index++)
    if ((x[index] ?? -1) !== (y[index] ?? -1)) return (x[index] ?? -1) - (y[index] ?? -1);

  return 0;
};

/**
 * The milestone of new issues: of yugajs's open ones (a title that is a version, `v0.5.1`, not
 * another package's `codemod v0.2.0`) the one due first, or, when none is due, the lowest version.
 * Pre-releases (`v0.1.0-alpha.0`) are skipped. Every issue the script files is yugajs's: the
 * nightly and the mutation runs test no other package.
 */
export function pickMilestone<T extends { readonly title: string; readonly due_on: string | null }>(
  all: ReadonlyArray<T>
): T | null {
  const milestones = all.filter(({ title }) => /^v\d+(\.\d+)*$/.test(title));
  const due = milestones
    .filter(({ due_on: on }) => on !== null)
    .toSorted((a, b) => Date.parse(a.due_on!) - Date.parse(b.due_on!));

  return due[0] ?? milestones.toSorted((a, b) => compare(a.title, b.title))[0] ?? null;
}

// NOTE: The rest reads CircleCI and GitHub, and writes to GitHub.

const repository = process.env["REPOSITORY"] ?? "igan-project/yuga";
const slug = `gh/${repository}`;
const circleci = "https://circleci.com/api/v2";

export async function get<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, { headers });

  // NOTE: Without the query: a step's output has a token there, and this log is public.
  if (!response.ok)
    throw new Error(`${url.split("?")[0]!}: ${response.status} ${await response.text()}`);

  return response.json();
}

/**
 * Every page of a CircleCI list.
 */
async function pages<T>(url: string, until: (item: T) => boolean = () => false): Promise<T[]> {
  const items: T[] = [];
  let token: string | null = null;

  do {
    const page: { items: T[]; next_page_token: string | null } = await get(
      token ? `${url}${url.includes("?") ? "&" : "?"}page-token=${token}` : url
    );

    for (const item of page.items) {
      if (until(item)) return items;

      items.push(item);
    }

    token = page.next_page_token;
  } while (token);

  return items;
}

function github(token: string | undefined) {
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
  const api = `https://api.github.com/repos/${repository}`;

  return {
    get: <T>(path: string) => get<T>(`${api}${path}`, headers),
    async post(
      path: string,
      body: Record<string, string | number | readonly string[] | undefined>
    ) {
      const response = await fetch(`${api}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);

      return response.json();
    },
    /**
     * The marks of what was posted for a pipeline: in the issues that name it, and their comments.
     */
    async posted(pipeline: number) {
      const query = encodeURIComponent(
        `repo:${repository} is:issue "CircleCI pipeline ${pipeline}"`
      );
      const { items }: { items: { number: number; body: string | null }[] } = await get(
        `https://api.github.com/search/issues?q=${query}&per_page=100`,
        headers
      );
      const marks = new Set<string>();

      for (const issue of items) {
        for (const mark of doneOf(issue.body ?? "")) marks.add(mark);

        for (let page = 1; ; page++) {
          const comments: { body: string }[] = await get(
            `${api}/issues/${issue.number}/comments?per_page=100&page=${page}`,
            headers
          );

          for (const comment of comments) for (const mark of doneOf(comment.body)) marks.add(mark);

          if (comments.length < 100) break;
        }
      }

      return marks;
    },
  };
}

/**
 * The keys of the open issues' markers (labeled `nightly`), and their numbers.
 */
async function openIssues(client: ReturnType<typeof github>): Promise<Map<string, number>> {
  const open = new Map<string, number>();

  for (let page = 1; ; page++) {
    const issues: { number: number; body: string | null }[] = await client.get(
      `/issues?state=open&labels=nightly&per_page=100&page=${page}`
    );

    for (const issue of issues)
      for (const key of markersOf(issue.body ?? "")) open.set(key, issue.number);

    if (issues.length < 100) return open;
  }
}

/**
 * The commit a pipeline ran, null when it names none. A GitHub App's pipelines (and the schedules)
 * have no `vcs`, their commit is in the trigger's parameters.
 */
export function commitOf(pipeline: {
  vcs?: { revision?: string };
  trigger_parameters?: { git?: { checkout_sha?: string } };
}): string | null {
  return pipeline.vcs?.revision ?? pipeline.trigger_parameters?.git?.checkout_sha ?? null;
}

/**
 * The nightly and mutation runs of the last 2 days on `main` that finished.
 */
export async function runs() {
  const since = Date.now() - 2 * 24 * 3_600_000;
  const pipelines = await pages<{
    id: string;
    number: number;
    created_at: string;
    vcs?: { revision?: string };
    trigger_parameters?: { git?: { checkout_sha?: string } };
  }>(
    `${circleci}/project/${slug}/pipeline?branch=main`,
    (pipeline) => Date.parse(pipeline.created_at) < since
  );
  const finished = new Set(["success", "failed", "error", "canceled"]);
  const found = [];
  let unread = 0;

  for (const pipeline of pipelines) {
    const commit = commitOf(pipeline);

    // NOTE: An issue names the commit it saw, a run of none can't be reported.
    if (commit === null) {
      console.log(`Pipeline ${pipeline.number}: no commit, skipped`);
      continue;
    }

    let workflows: { id: string; name: string; status: string }[] = [];

    try {
      workflows = await pages(`${circleci}/pipeline/${pipeline.id}/workflow`);
    } catch (error) {
      unread++;
      console.error(`Couldn't read the workflows of pipeline ${pipeline.number}:`, error);
    }

    for (const workflow of workflows)
      if (
        ["nightly", "mutation", "mutation-static"].includes(workflow.name) &&
        finished.has(workflow.status)
      )
        found.push({ pipeline: { ...pipeline, commit }, workflow });
  }

  return { found, unread };
}

/**
 * The steps of a job that failed or timed out (API v1.1, public for a public project), with their
 * output.
 */
async function failedSteps(number: number): Promise<FailedStep[]> {
  const job: {
    steps: { actions: (Omit<FailedStep, "output"> & { output_url?: string })[] }[];
  } = await get(`https://circleci.com/api/v1.1/project/github/${repository}/${number}`);
  const failed = job.steps
    .flatMap(({ actions }) => actions)
    .filter((action) => action.failed || action.timedout || action.infrastructure_fail);
  const steps: FailedStep[] = [];

  for (const action of failed) {
    const output: { message: string }[] = action.output_url ? await get(action.output_url) : [];

    steps.push({ ...action, output: output.map(({ message }) => message).join("") });
  }

  return steps;
}

/**
 * A nightly run's failing tests and steps, and how many of its jobs couldn't be read: one that
 * can't is logged and doesn't stop the others, and keeps the tests read of it.
 */
export async function nightlyRun(
  pipeline: { number: number; commit: string },
  workflow: { id: string }
) {
  const jobs: { job_number?: number; name: string; status: string }[] = await pages(
    `${circleci}/workflow/${workflow.id}/job`
  );
  const failures: Failure[] = [];
  const steps: StepFailure[] = [];
  let unread = 0;

  for (const { job_number: number, name, status } of jobs) {
    if (number === undefined) continue;

    try {
      const url = `https://app.circleci.com/pipelines/${slug}/${pipeline.number}/workflows/${workflow.id}/jobs/${number}`;
      const artifacts: { path: string; url: string }[] = await pages(
        `${circleci}/project/${slug}/${number}/artifacts`
      );
      const reports = artifacts.filter(({ path }) => path.startsWith("test-results/"));
      const metaFile = reports.find(({ path }) => path.endsWith(".json"));

      // NOTE: Reports without the run's facts are the old `ci.yml` nightly's. A job of this one
      // writes its facts before its first report, and one that stopped before has neither.
      if (!metaFile && reports.length > 0) {
        console.log(`${name}: no test-results/*.json, skipped`);
        continue;
      }

      let found: Failure[] = [];

      if (metaFile) {
        const tests: { classname: string; name: string; result: string; message: string }[] =
          await pages(`${circleci}/project/${slug}/${number}/tests`);

        found = failuresOf(tests, {
          meta: await get(metaFile.url),
          url,
          commit: pipeline.commit,
          pipeline: pipeline.number,
        });
        failures.push(...found);
        console.log(`${name}: ${tests.length} test results`);
      }

      if (failedStatuses.has(status))
        steps.push(...stepFailures({ name, url, status, steps: await failedSteps(number) }, found));
    } catch (error) {
      unread++;
      console.error(`Couldn't read the job ${name}:`, error);
    }
  }

  return { failures, steps, unread };
}

/**
 * A mutation run's failed jobs. One whose steps can't be read is logged, and reported with that as
 * its output.
 */
export async function mutationRun(
  pipeline: { number: number; commit: string },
  workflow: { id: string; name: string }
) {
  const jobs: { job_number?: number; name: string; status: string }[] = await pages(
    `${circleci}/workflow/${workflow.id}/job`
  );
  const failed = [];
  let unread = 0;

  for (const { job_number: number, name, status } of jobs) {
    if (status === "success" || number === undefined) continue;

    let step: FailedStep | null = null;
    let lost = "";

    try {
      step = (await failedSteps(number)).find(({ output }) => output) ?? null;
    } catch (error) {
      unread++;
      lost = "Its steps couldn't be read, see the job.";
      console.error(`Couldn't read the job ${name}:`, error);
    }

    failed.push({
      name,
      url: `https://app.circleci.com/pipelines/${slug}/${pipeline.number}/workflows/${workflow.id}/jobs/${number}`,
      status,
      step,
      output: step?.output ?? lost,
    });
  }

  return { jobs: failed, total: jobs.length, unread };
}

const area = (file: string) => areaOf(file, (path) => existsSync(`packages/yugajs/${path}`));

async function main(args: string[]) {
  const dryRun = args.includes("--dry-run");
  const option = (name: string) => {
    const index = args.indexOf(name);

    return index === -1 ? undefined : args[index + 1];
  };
  const client = github(process.env["GH_TOKEN"]);
  const open = await openIssues(client);
  let milestone: number | null = null;
  let opened = 0;

  if (!dryRun) {
    const found = pickMilestone(
      await client.get<{ number: number; title: string; due_on: string | null }[]>(
        "/milestones?state=open"
      )
    );

    if (found) milestone = found.number;
    else console.warn("No open milestone: the issues get none.");

    for (const label of ["nightly", "mutation"])
      await client.get(`/labels/${label}`).catch(() =>
        client.post("/labels", {
          name: label,
          color: "d93f0b",
          description: `Found by the scheduled ${label} run on CircleCI`,
        })
      );
  }

  // NOTE: In a dry run, a new issue's number is negative: a later comment on it says so.
  const write = async (action: Action): Promise<number> => {
    if (dryRun) {
      console.log(
        action.type === "create"
          ? `\n=== Would open (new issue ${++opened}): ${action.title} [${action.labels.join(", ")}]\n${action.body}`
          : `\n=== Would comment on ${action.issue < 0 ? `new issue ${-action.issue}` : `#${action.issue}`}:\n${action.body}`
      );

      return -opened;
    }

    if (action.type === "comment") {
      await client.post(`/issues/${action.issue}/comments`, { body: action.body });
      console.log(`Commented on #${action.issue}`);

      return action.issue;
    }

    const { number }: { number: number } = await client.post("/issues", {
      title: action.title,
      body: action.body,
      labels: action.labels,
      ...(milestone === null ? {} : { milestone }),
    });

    console.log(`Opened #${number}: ${action.title}`);

    return number;
  };
  let failed = 0;
  let unread = 0;
  const junit = option("--junit");

  if (junit) {
    const metaFile = option("--meta");
    const failures = failuresOf(parseJUnit(readFileSync(junit, "utf8")), {
      meta: metaFile ? JSON.parse(readFileSync(metaFile, "utf8")) : null,
      url: "(local)",
      commit: "(local)",
      pipeline: 0,
    });

    failed += await post(plan(failures, open, area), open, new Set(), write);
  } else {
    const { found, unread: lost } = await runs();

    unread += lost;

    for (const { pipeline, workflow } of found) {
      if (workflow.name !== "nightly" && workflow.status === "success") continue;

      try {
        let actions: Action[];

        if (workflow.name === "nightly") {
          const run = await nightlyRun(pipeline, workflow);

          unread += run.unread;
          actions = [
            ...plan(run.failures, open, area),
            ...planSteps(run.steps, { commit: pipeline.commit, pipeline: pipeline.number }, open),
          ];
        } else {
          const run = await mutationRun(pipeline, workflow);

          unread += run.unread;
          actions = [
            mutationIssue({
              workflow: workflow.name,
              pipeline: pipeline.number,
              commit: pipeline.commit,
              ...run,
            }),
          ];
        }

        if (actions.length > 0)
          failed += await post(actions, open, await client.posted(pipeline.number), write);
      } catch (error) {
        unread++;
        console.error(`Couldn't read pipeline ${pipeline.number}'s ${workflow.name} run:`, error);
      }
    }
  }

  if (dryRun) console.log("\nNothing posted (--dry-run).");

  if (failed > 0) {
    console.error(`${failed} issue(s) or comment(s) failed, the next run retries them.`);
    process.exitCode = 1;
  }

  if (unread > 0) {
    console.error(`${unread} job(s) or run(s) couldn't be read, see above.`);
    process.exitCode = 1;
  }
}

if (import.meta.main) await main(process.argv.slice(2));
