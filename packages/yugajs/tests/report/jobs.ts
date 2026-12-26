import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The test jobs of `.circleci/ci.yml` whose results the report has.
 */
export const testJobs: string[] = [
  "test",
  "test-browser-chromium",
  "test-browser-firefox",
  "test-browser-webkit",
  "test-browser-webkit-macos",
];

/**
 * The test jobs without a marker in `dir`: each leaves one only when it passed, so a failed,
 * crashed or timed out job is here, whether or not it wrote its blob report.
 */
export const failedJobs = (dir: string): string[] =>
  testJobs.filter((job) => !existsSync(join(dir, job)));
