/**
 * Packs the built package once for the whole run of the bundle tests, before any test file starts:
 * the files that need it share the tarball (`inject("tarball")`).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { root } from "./helpers.js";

declare module "vitest" {
  interface ProvidedContext {
    /**
     * What `npm publish` would upload.
     */
    tarball: string;
  }
}

export default (project: TestProject) => {
  const folder = mkdtempSync(join(tmpdir(), "yuga-pack-"));
  const remove = () => rmSync(folder, { recursive: true, force: true });

  try {
    // NOTE: `--ignore-scripts` keeps `npm` from building or running anything. Its own error is in
    // the message of a pack that fails.
    const output = execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", folder], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });

    project.provide("tarball", join(folder, output.trim().split("\n").at(-1)!));
  } catch (error) {
    remove();
    throw error;
  }

  return remove;
};
