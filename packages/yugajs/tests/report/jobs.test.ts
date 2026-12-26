import { expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { failedJobs } from "./jobs.ts";

// NOTE: Run by CI's `reports` job, and only when a job didn't pass (see `vitest.config.ts`): these
// always fail, so the report's banner can't say that all passed.
it.each(failedJobs(fileURLToPath(new URL("../../.job-passed", import.meta.url))))(
  "the job %s didn't pass",
  (job) => {
    expect.fail(
      `The CircleCI job ${job} didn't pass. Its results may be missing from this report: it can have ` +
        "failed, crashed or timed out before writing them, see its log."
    );
  }
);
