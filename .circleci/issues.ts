// NOTE: Opens GitHub issues for the scheduled CircleCI runs (`.github/workflows/ci-issues.yaml`):
//
// - The nightly (`nightly.yml`): one issue per failing test, failed after its retries or flaky
//   (passed on a retry), from the test results of every job. A test that already has an open issue
//   (its marker, `<!-- nightly:<file>::<test> -->`, in the body) gets a comment instead. Past
//   `limit` new issues in a run (a broken `main`), one summary issue lists them instead.
// - Mutation testing (`mutation.yml`, `mutation-static.yml`): one issue per failed run, a job that
//   failed (Stryker couldn't run). A low score isn't a failure.
//
// It reads CircleCI's public API (the project is public, no token) and writes with the workflow's
// `GITHUB_TOKEN`. A run is handled once: its issues and comments name its pipeline ("CircleCI
// pipeline 123"), which a search finds. Issues are never closed here.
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
 * The marker of a failing test's issue, in its body.
 */
export const marker = (file: string, test: string): string => `<!-- nightly:${file}::${test} -->`;

/**
 * The marker of the summary issue, when a run has more new failures than its limit.
 */
export const summaryMarker = "<!-- nightly:summary -->";

/**
 * The markers in an issue's body.
 */
export const markersOf = (body: string): string[] => body.match(/<!-- nightly:[^\n]*? -->/g) ?? [];

const flakyMessage = /^Failed, then passed on retry/;

/**
 * The area label of a test file: the extension or plugin it tests, or core.
 */
export function areaOf(file: string, exists: (path: string) => boolean = existsSync): string {
  const name = basename(file).replace(/\.test\.ts$/, "");

  if (exists(`src/extension/${name}`)) return "extension";

  if (exists(`src/plugin/${name}`)) return "plugin";

  return "core";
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

const fence = (text: string) => `\`\`\`\n${text.replaceAll("```", "'''")}\n\`\`\``;

/**
 * The lines that tell where each failure happened, the same in an issue and a comment.
 */
function occurrences(failures: ReadonlyArray<Failure>): string {
  const first = failures[0]!;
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
    fence(first.message || "(no message)"),
    "",
    `Commit ${first.commit}, CircleCI pipeline ${first.pipeline}.`,
  ].join("\n");
}

/**
 * The body of a failing test's new issue.
 */
function issueBody(failures: ReadonlyArray<Failure>): string {
  const first = failures[0]!;

  return [
    marker(first.file, first.test),
    "",
    fence(first.replay),
    "",
    "**Cause:** unknown",
    "",
    "**Found by:** the nightly",
    "",
    occurrences(failures),
  ].join("\n");
}

/**
 * The title of a failing test's issue.
 */
function titleOf(failures: ReadonlyArray<Failure>): string {
  const first = failures[0]!;
  const test = first.test.length > 120 ? `${first.test.slice(0, 119)}…` : first.test;
  const verb = failures.every(({ kind }) => kind === "flaky") ? "is flaky" : "fails";

  return `Nightly: ${basename(first.file)} › ${test} ${verb} in ${first.zone}`;
}

/**
 * What a nightly run does: a comment on each failing test's open issue, a new issue for each other
 * one, or one summary issue (a new one, or a comment on the open one) when they're more than
 * `limit`. `open` maps the markers of the open issues to their numbers.
 */
export function plan(
  failures: ReadonlyArray<Failure>,
  open: ReadonlyMap<string, number>,
  area: (file: string) => string,
  limit = 10
): Action[] {
  const groups = new Map<string, Failure[]>();

  for (const failure of failures) {
    const key = marker(failure.file, failure.test);

    groups.set(key, [...(groups.get(key) ?? []), failure]);
  }

  const sorted = [...groups].toSorted(([a], [b]) => a.localeCompare(b));
  const recurring = sorted.filter(([key]) => open.has(key));
  const fresh = sorted.filter(([key]) => !open.has(key));
  const actions: Action[] = recurring.map(([key, group]) => ({
    type: "comment",
    issue: open.get(key)!,
    body: `Again in the nightly:\n\n${occurrences(group)}`,
  }));

  if (fresh.length <= limit)
    return [
      ...actions,
      ...fresh.map(([, group]): Action => ({
        type: "create",
        title: titleOf(group),
        body: issueBody(group),
        labels: ["bug", area(group[0]!.file), "nightly"],
      })),
    ];

  const first = fresh[0]![1][0]!;
  const list = fresh.map(
    ([, group]) =>
      `- ${titleOf(group)}: \`${group[0]!.replay}\`\n  ${group[0]!.message.split("\n")[0]}`
  );
  const summary = [
    `${fresh.length} tests failed or were flaky in the nightly for the first time, more than ${limit}: one issue for all of them (\`main\` may be broken).`,
    "",
    ...list,
    "",
    `Commit ${first.commit}, CircleCI pipeline ${first.pipeline}.`,
  ].join("\n");
  const openSummary = open.get(summaryMarker);

  return [
    ...actions,
    openSummary === undefined
      ? {
          type: "create",
          title: `Nightly: ${fresh.length} tests fail at once`,
          body: [
            summaryMarker,
            "",
            "**Cause:** unknown",
            "",
            "**Found by:** the nightly",
            "",
            summary,
          ].join("\n"),
          labels: ["bug", "nightly"],
        }
      : { type: "comment", issue: openSummary, body: summary },
  ];
}

/**
 * The issue of a failed mutation run.
 */
export function mutationIssue(run: {
  readonly workflow: string;
  readonly pipeline: number;
  readonly commit: string;
  readonly jobs: ReadonlyArray<{
    readonly name: string;
    readonly url: string;
    readonly error: string;
  }>;
}): Action {
  return {
    type: "create",
    title: `Mutation: the ${run.workflow} run failed`,
    body: [
      `Stryker couldn't run in ${run.jobs.length} job(s) of the \`${run.workflow}\` workflow (a low score doesn't fail it).`,
      "",
      "**Cause:** unknown",
      "",
      `**Found by:** the ${run.workflow} run`,
      "",
      ...run.jobs.flatMap(({ name, url, error }) => [`[${name}](${url}):`, "", fence(error), ""]),
      `Commit ${run.commit}, CircleCI pipeline ${run.pipeline}.`,
    ].join("\n"),
    labels: ["bug", "mutation"],
  };
}

// NOTE: The rest reads CircleCI and GitHub, and writes to GitHub.

const repository = process.env["REPOSITORY"] ?? "igan-project/yuga";
const slug = `gh/${repository}`;
const circleci = "https://circleci.com/api/v2";

async function get<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, { headers });

  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);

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
    async post(path: string, body: unknown) {
      const response = await fetch(`${api}${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });

      if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);

      return response.json();
    },
    async reported(pipeline: number) {
      const query = encodeURIComponent(`repo:${repository} "CircleCI pipeline ${pipeline}"`);
      const { total_count: count }: { total_count: number } = await get(
        `https://api.github.com/search/issues?q=${query}`,
        headers
      );

      return count > 0;
    },
  };
}

/**
 * The open issues' markers (labeled `nightly`), and their numbers.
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
 * The nightly and mutation runs of the last 2 days on `main` that finished.
 */
async function runs() {
  const since = Date.now() - 2 * 24 * 3_600_000;
  const pipelines = await pages<{
    id: string;
    number: number;
    created_at: string;
    vcs: { revision: string };
  }>(
    `${circleci}/project/${slug}/pipeline?branch=main`,
    (pipeline) => Date.parse(pipeline.created_at) < since
  );
  const finished = new Set(["success", "failed", "error", "canceled"]);
  const result = [];

  for (const pipeline of pipelines) {
    const workflows: { id: string; name: string; status: string }[] = await pages(
      `${circleci}/pipeline/${pipeline.id}/workflow`
    );

    for (const workflow of workflows)
      if (
        ["nightly", "mutation", "mutation-static"].includes(workflow.name) &&
        finished.has(workflow.status)
      )
        result.push({ pipeline, workflow });
  }

  return result;
}

async function nightlyFailures(
  pipeline: { number: number; vcs: { revision: string } },
  workflow: { id: string }
) {
  const jobs: { job_number?: number; name: string }[] = await pages(
    `${circleci}/workflow/${workflow.id}/job`
  );
  const failures: Failure[] = [];

  for (const { job_number: number, name } of jobs) {
    if (number === undefined) continue;

    const artifacts: { path: string; url: string }[] = await pages(
      `${circleci}/project/${slug}/${number}/artifacts`
    );
    const metaFile = artifacts.find(
      ({ path }) => path.endsWith(".json") && path.startsWith("test-results/")
    );
    const tests: { classname: string; name: string; result: string; message: string }[] =
      await pages(`${circleci}/project/${slug}/${number}/tests`);

    failures.push(
      ...failuresOf(tests, {
        meta: metaFile ? await get(metaFile.url) : null,
        url: `https://app.circleci.com/pipelines/${slug}/${pipeline.number}/workflows/${workflow.id}/jobs/${number}`,
        commit: pipeline.vcs.revision,
        pipeline: pipeline.number,
      })
    );
    console.log(`${name}: ${tests.length} test results`);
  }

  return failures;
}

async function mutationRun(
  pipeline: { number: number; vcs: { revision: string } },
  workflow: { id: string; name: string }
) {
  const jobs: { job_number?: number; name: string; status: string }[] = await pages(
    `${circleci}/workflow/${workflow.id}/job`
  );
  const failed = [];

  for (const { job_number: number, name, status } of jobs) {
    if (status === "success" || number === undefined) continue;

    // NOTE: The end of the step that failed (API v1.1, public for a public project).
    const job: { steps: { actions: { failed: boolean | null; output_url?: string }[] }[] } =
      await get(`https://circleci.com/api/v1.1/project/github/${repository}/${number}`);
    const step = job.steps
      .flatMap(({ actions }) => actions)
      .find((action) => action.failed && action.output_url);
    const output: { message: string }[] = step?.output_url ? await get(step.output_url) : [];
    const lines = output
      .map(({ message }) => message)
      .join("")
      .split("\n");

    failed.push({
      name,
      url: `https://app.circleci.com/pipelines/${slug}/${pipeline.number}/workflows/${workflow.id}/jobs/${number}`,
      error: lines.slice(-30).join("\n") || `The job's status is ${status}.`,
    });
  }

  return failed;
}

async function main(args: string[]) {
  const dryRun = args.includes("--dry-run");
  const option = (name: string) => {
    const index = args.indexOf(name);

    return index === -1 ? undefined : args[index + 1];
  };
  const client = github(process.env["GH_TOKEN"]);
  const actions: Action[] = [];
  const junit = option("--junit");

  if (junit) {
    const metaFile = option("--meta");

    actions.push(
      ...plan(
        failuresOf(parseJUnit(readFileSync(junit, "utf8")), {
          meta: metaFile ? JSON.parse(readFileSync(metaFile, "utf8")) : null,
          url: "(local)",
          commit: "(local)",
          pipeline: 0,
        }),
        await openIssues(client),
        (file) => areaOf(file)
      )
    );
  } else {
    const open = await openIssues(client);

    for (const { pipeline, workflow } of await runs()) {
      if (workflow.name !== "nightly" && workflow.status === "success") continue;

      if (await client.reported(pipeline.number)) continue;

      if (workflow.name === "nightly")
        actions.push(
          ...plan(await nightlyFailures(pipeline, workflow), open, (file) => areaOf(file))
        );
      else
        actions.push(
          mutationIssue({
            workflow: workflow.name,
            pipeline: pipeline.number,
            commit: pipeline.vcs.revision,
            jobs: await mutationRun(pipeline, workflow),
          })
        );
    }
  }

  if (dryRun) {
    for (const action of actions)
      console.log(
        action.type === "create"
          ? `\n=== Would open: ${action.title} [${action.labels.join(", ")}]\n${action.body}`
          : `\n=== Would comment on #${action.issue}:\n${action.body}`
      );

    console.log(`\n${actions.length} action(s), none taken (--dry-run).`);

    return;
  }

  const milestones: { number: number; title: string }[] =
    await client.get("/milestones?state=open");
  const milestone = milestones.find(
    ({ title }) => title === (process.env["MILESTONE"] ?? "v0.4.0")
  );

  for (const label of ["nightly", "mutation"])
    await client.get(`/labels/${label}`).catch(() =>
      client.post("/labels", {
        name: label,
        color: "d93f0b",
        description: `Found by the scheduled ${label} run on CircleCI`,
      })
    );

  for (const action of actions)
    if (action.type === "create") {
      const { number }: { number: number } = await client.post("/issues", {
        title: action.title,
        body: action.body,
        labels: action.labels,
        ...(milestone ? { milestone: milestone.number } : {}),
      });

      console.log(`Opened #${number}: ${action.title}`);
    } else {
      await client.post(`/issues/${action.issue}/comments`, { body: action.body });
      console.log(`Commented on #${action.issue}`);
    }
}

if (import.meta.main) await main(process.argv.slice(2));
