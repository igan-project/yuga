// NOTE: The Flakiness.io report of CI (`--reporter=./.circleci/flakiness.ts`), uploaded after the run.
// `@flakiness/vitest` with this project's settings: the project, and the token from the `igaide`
// context's `IGAIDE_ACCESS_TOKEN`. The run's title is `FLAKINESS_TITLE` (`unit`, `browser (chromium)`,
// `nightly (<zone>)`), set by each job's command. A test that fails and then passes on a retry (the
// nightly run) is a flaky one there.
//
// Without the token (a run of a forked pull request, a job without the context) the upload is
// skipped, the report stays in `flakiness-report/`, and the run is unaffected: the reporter never
// fails it. Only CI passes this reporter, `pnpm test` doesn't upload or write anything.
import FlakinessReporter from "@flakiness/vitest";

export default class Reporter extends FlakinessReporter {
  constructor() {
    super({
      flakinessProject: "Igan/yuga",
      token: process.env["IGAIDE_ACCESS_TOKEN"] || undefined,
    });
  }
}
