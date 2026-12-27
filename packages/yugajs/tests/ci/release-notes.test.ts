import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import {
  collapse,
  collapseSections,
  HEADER,
  insertNotes,
  notesOf,
  run,
} from "../../../../.github/release-notes.ts";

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
  it("keeps the header constant the same as the file's comment", () => {
    // NOTE: The notes of the next release are written below the comment, so only the start is its.
    const file = readFileSync("RELEASE_NOTES.md", "utf8");
    expect(file.slice(0, HEADER.length + 1)).toBe(`${HEADER}\n`);
    expect(notesOf(`${HEADER}\n`)).toEqual({ notes: "", demoted: false });
  });

  it("reads the notes without the HTML comments outside code blocks", () => {
    expect(notesOf(`${header}\n\nIntro\n`).notes).toBe("Intro");
    expect(notesOf(`Above\n${header}\n\nBelow\n`).notes).toBe("Above\n\n\nBelow");
    expect(notesOf("Intro\n").notes).toBe("Intro");
    expect(notesOf("<!-- a --> x <!-- b\n--> y\n<!-- open\nrest").notes).toBe(
      "x  y\n<!-- open\nrest"
    );
    expect(notesOf("<!-- a -->--> text\n").notes).toBe("--> text");
    expect(notesOf("<!-- only -->\n\n  \n").notes).toBe("");
    expect(notesOf("```html\n<!-- kept -->\n```\n").notes).toBe("```html\n<!-- kept -->\n```");
    expect(notesOf("a\r\nb\r\n").notes).toBe("a\nb");
  });

  it("demotes # and ## headings outside code blocks to ###", () => {
    expect(notesOf("# One\n## Two\n### Three\n#### Four\n#tag\n")).toEqual({
      notes: "### One\n### Two\n### Three\n#### Four\n#tag",
      demoted: true,
    });
    const fenced = "```sh\n# comment\n## code\n```\n   ~~~\n# in\n   ~~~\n";
    expect(notesOf(fenced)).toEqual({ notes: fenced.trim(), demoted: false });
    expect(notesOf("   ## Indented\n").notes).toBe("### Indented");
  });

  it("inserts the notes under the newest version heading only", () => {
    expect(insertNotes(changelog, "Intro")).toBe(
      "# yugajs\n\n## 0.5.0\n\nIntro\n\n### Minor Changes\n\n- a: one\n\n## 0.4.0\n\n### Minor Changes\n"
    );
  });

  it("uses the line endings of the changelog, and skips headings in indented fences", () => {
    expect(insertNotes("# y\r\n\r\n## 1.0.0\r\n\r\n### Minor\r\n", "A\n\nB")).toBe(
      "# y\r\n\r\n## 1.0.0\r\n\r\nA\r\n\r\nB\r\n\r\n### Minor\r\n"
    );
    expect(insertNotes("# x\n\n   ```md\n## 9.9.9\n   ```\n\n## 1.0.0\n", "N")).toBe(
      "# x\n\n   ```md\n## 9.9.9\n   ```\n\n## 1.0.0\n\nN\n"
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
      "## 0.5.0\n\n### Breaking\n\nText\n\n### Minor Changes\n\n<details>\n<summary>1 change</summary>"
    );
    expect(readFileSync(notesPath, "utf8")).toBe(`${HEADER}\n`);
    expect(run(notesPath, changelogPath)).toContain("no notes");
  });

  it("resets to the header however the file looked, and says it demoted headings", () => {
    const { notesPath, changelogPath } = scratch("Above\n\n# Big\n\ntext --> more\n", changelog);
    expect(run(notesPath, changelogPath)).toContain("# and ## headings became ###");
    expect(readFileSync(notesPath, "utf8")).toBe(`${HEADER}\n`);
    expect(readFileSync(changelogPath, "utf8")).toContain(
      "## 0.5.0\n\nAbove\n\n### Big\n\ntext --> more\n\n### Minor Changes\n\n<details>\n<summary>1 change</summary>"
    );
  });

  const log =
    "# y\n\n## 0.5.0\n\nIntro\n\n### Faster\n\ntext\n\n### Major Changes\n\n- a: one\n- b: two\n\n  more\n\n### Minor Changes\n\n- c: three\n  - nested\n\n```md\n- not an item\n### Patch Changes\n```\n\n### Patch Changes\n\n1. d\n* e\n+ f\n\n## 0.4.0\n\n### Minor Changes\n\n- old\n";

  it("wraps each changesets section of the newest version, with its item count", () => {
    const wrapped = collapseSections(log);
    expect(wrapped).toContain(
      "### Faster\n\ntext\n\n<details>\n<summary>Major Changes (2)</summary>\n\n- a: one\n- b: two\n\n  more\n\n</details>\n\n<details>\n<summary>Minor Changes (1)</summary>\n\n- c: three\n  - nested\n\n```md\n- not an item\n### Patch Changes\n```\n\n</details>\n\n<details>\n<summary>Patch Changes (3)</summary>\n\n1. d\n* e\n+ f\n\n</details>\n\n<!-- -->\n\n## 0.4.0\n\n"
    );
    expect(wrapped).toContain("Intro\n\n### Faster");
  });

  it("ends a version so that a heading right under it is one", () => {
    // NOTE: As changesets/action joins the entries of two packages. An HTML block that starts with
    // `</details>` only ends at an empty line, a comment ends with its own line.
    const entry = collapseSections("# a\n\n## 0.1.1\n\n### Patch Changes\n\n- one\n").trim();
    expect(`${entry}\n## b@0.1.1`).toMatch(/<\/details>\n\n<!-- -->\n## b@0\.1\.1$/);
  });

  it("leaves older versions alone, and wraps every version on request", () => {
    expect(collapseSections(log)).toContain("## 0.4.0\n\n### Minor Changes\n\n- old\n");
    expect(collapseSections(log, true)).toContain(
      "## 0.4.0\n\n<details>\n<summary>Minor Changes (1)</summary>\n\n- old\n\n</details>\n"
    );
  });

  it("keeps the headings on request, and does not wrap under them twice", () => {
    const once = collapseSections(log, false, true);
    expect(once).toContain(
      "### Major Changes\n\n<details>\n<summary>2 changes</summary>\n\n- a: one"
    );
    expect(once).toContain("### Minor Changes\n\n<details>\n<summary>1 change</summary>");
    expect(collapseSections(once, false, true)).toBe(once);
    expect(collapseSections(once)).toBe(once);
  });

  it("wraps another package's changelog without headings", () => {
    const { changelogPath } = scratch(null, changelog);
    expect(collapse(changelogPath)).toContain("Wrapped");
    expect(readFileSync(changelogPath, "utf8")).toContain(
      "## 0.5.0\n\n<details>\n<summary>Minor Changes (1)</summary>"
    );
    expect(collapse("/nonexistent/dir/c.md")).toContain("nothing to wrap");
  });

  it("does not wrap twice, and keeps the line endings", () => {
    const once = collapseSections(log);
    expect(collapseSections(once)).toBe(once);
    const crlf = collapseSections(log.replaceAll("\n", "\r\n"));
    expect(crlf).toBe(once.replaceAll("\n", "\r\n"));
  });

  it("wraps the sections when it moves the notes, and when there are none", () => {
    const withNotes = scratch(`${header}\n\n# Big\n\ntext\n`, changelog);
    run(withNotes.notesPath, withNotes.changelogPath);
    const text = readFileSync(withNotes.changelogPath, "utf8");
    expect(text).toContain(
      "## 0.5.0\n\n### Big\n\ntext\n\n### Minor Changes\n\n<details>\n<summary>1 change</summary>"
    );
    expect(text).toContain("## 0.4.0\n\n### Minor Changes\n");
    run(withNotes.notesPath, withNotes.changelogPath);
    expect(readFileSync(withNotes.changelogPath, "utf8")).toBe(text);
    const none = scratch(`${header}\n`, changelog);
    expect(run(none.notesPath, none.changelogPath)).toContain("Wrapped");
    expect(readFileSync(none.changelogPath, "utf8")).toContain(
      "### Minor Changes\n\n<details>\n<summary>1 change</summary>"
    );
  });

  it("leaves a heading of the notes named as a section open", () => {
    const { notesPath, changelogPath } = scratch(`${header}\n\n# Patch Changes\n\nhi\n`, changelog);
    run(notesPath, changelogPath);
    expect(readFileSync(changelogPath, "utf8")).toContain(
      "## 0.5.0\n\n### Patch Changes\n\nhi\n\n### Minor Changes\n\n<details>\n<summary>1 change</summary>"
    );
  });

  it("never throws, and leaves the files as they are", () => {
    const missing = scratch(null, changelog);
    expect(run(missing.notesPath, missing.changelogPath)).toContain("No ");
    const comment = scratch("<!-- only a comment -->\n", changelog);
    expect(run(comment.notesPath, comment.changelogPath)).toContain("no notes");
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
