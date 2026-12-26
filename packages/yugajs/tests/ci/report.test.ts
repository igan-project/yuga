import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { failedJobs, testJobs } from "../report/jobs.ts";

const root = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const config = readFileSync(join(root, ".circleci/ci.yml"), "utf8");

describe("the report's test jobs", () => {
  it("are all jobs that leave a marker in the CircleCI config", () => {
    const marked = [...config.matchAll(/- passed:\n\s+job: (.+)/g)].flatMap(([, job = ""]) =>
      ["chromium", "firefox", "webkit"].map((browser) =>
        job.replace("<< parameters.browser >>", browser)
      )
    );

    expect([...new Set(marked)].toSorted()).toEqual(testJobs.toSorted());
  });

  it("fail without their marker", () => {
    const dir = mkdtempSync(join(tmpdir(), "jobs-"));

    for (const job of testJobs.filter((name) => name !== "test-browser-firefox"))
      writeFileSync(join(dir, job), "");

    expect(failedJobs(dir)).toEqual(["test-browser-firefox"]);
    expect(failedJobs(join(dir, "none"))).toEqual(testJobs);

    rmSync(dir, { recursive: true });
  });
});

describe("report-blobs.ts", () => {
  it("moves another machine's paths to this checkout", () => {
    const dir = mkdtempSync(join(tmpdir(), "blobs-"));
    const file = join(dir, "browser.json");

    writeFileSync(
      file,
      '["/root/project/packages/yugajs/a.test.ts","at /root/project/node_modules/x.js"]'
    );
    execFileSync(process.execPath, [join(root, ".circleci/report-blobs.ts"), dir]);

    expect(readFileSync(file, "utf8")).toBe(
      `["${root}/packages/yugajs/a.test.ts","at ${root}/node_modules/x.js"]`
    );
    rmSync(dir, { recursive: true });
  });
});
