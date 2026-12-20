import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { headerOf, insertNotes, notesOf, run } from "../../.github/release-notes.ts";

const header = "<!--\nhow to\n-->";
const changelog =
  "# yugajs\n\n## 0.5.0\n\n### Minor Changes\n\n- a: one\n\n## 0.4.0\n\n### Minor Changes\n";

function scratch(notes: string | null, log: string | null) {
  const dir = mkdtempSync(join(tmpdir(), "release-notes-"));
  onTestFinished(() => rmSync(dir, { recursive: true }));
  const notesPath = join(dir, "RELEASE_NOTES.md");
  const changelogPath = join(dir, "CHANGELOG.md");
  if (notes !== null) writeFileSync(notesPath, notes);
  if (log !== null) writeFileSync(changelogPath, log);
  return { notesPath, changelogPath };
}

describe("release notes", () => {
  it("reads the header and the notes of the notes file", () => {
    expect(headerOf(`${header}\n\nIntro\n`)).toBe(header);
    expect(notesOf(`${header}\n\nIntro\n`)).toBe("Intro");
    expect(notesOf(`${header}\n\n`)).toBe("");
    expect(headerOf("no header")).toBe("");
    expect(notesOf("no header\n")).toBe("no header");
    expect(headerOf("<!-- open")).toBe("");
  });

  it("inserts the notes under the newest version heading only", () => {
    expect(insertNotes(changelog, "Intro")).toBe(
      "# yugajs\n\n## 0.5.0\n\nIntro\n\n### Minor Changes\n\n- a: one\n\n## 0.4.0\n\n### Minor Changes\n"
    );
  });

  it("skips a heading inside a code block, and finds none in a changelog without one", () => {
    const fenced = "# x\n\n```md\n## 9.9.9\n```\n\n## 1.0.0\n";
    expect(insertNotes(fenced, "N")).toBe("# x\n\n```md\n## 9.9.9\n```\n\n## 1.0.0\n\nN\n");
    expect(insertNotes("# x\n\n## Unreleased\n", "N")).toBeNull();
    expect(insertNotes("", "N")).toBeNull();
  });

  it("moves the notes into the changelog and resets the file", () => {
    const { notesPath, changelogPath } = scratch(`${header}\n\n### Breaking\n\nText\n`, changelog);
    expect(run(notesPath, changelogPath)).toContain("Added the notes");
    expect(readFileSync(changelogPath, "utf8")).toContain(
      "## 0.5.0\n\n### Breaking\n\nText\n\n### Minor"
    );
    expect(readFileSync(notesPath, "utf8")).toBe(`${header}\n`);
    expect(run(notesPath, changelogPath)).toContain("no notes");
  });

  it("never throws, and leaves the files as they are", () => {
    const missing = scratch(null, changelog);
    expect(run(missing.notesPath, missing.changelogPath)).toContain("No ");
    const empty = scratch(`${header}\n`, changelog);
    expect(run(empty.notesPath, empty.changelogPath)).toContain("no notes");
    const noLog = scratch(`${header}\n\nN\n`, null);
    expect(run(noLog.notesPath, noLog.changelogPath)).toContain("stay in");
    const noHeading = scratch(`${header}\n\nN\n`, "# yugajs\n");
    expect(run(noHeading.notesPath, noHeading.changelogPath)).toContain('no "## x.y.z"');
    expect(readFileSync(noHeading.notesPath, "utf8")).toBe(`${header}\n\nN\n`);
    expect(readFileSync(noHeading.changelogPath, "utf8")).toBe("# yugajs\n");
    expect(run("/nonexistent/dir/n.md", "/nonexistent/dir/c.md")).toContain("No ");
    const bad = scratch(`${header}\n\nN\n`, changelog);
    expect(run(bad.notesPath, bad.notesPath.replace("RELEASE_NOTES.md", ""))).toContain(
      "Could not"
    );
  });
});
