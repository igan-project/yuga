// NOTE: Puts the notes in `RELEASE_NOTES.md` on top of the newest version of `CHANGELOG.md`, run by
// the release workflow after `changeset version` (`pnpm release:version`). The notes land right under the
// `## x.y.z` heading, before `### Minor Changes`, so the "Version packages" pull request's body and
// the GitHub release (both taken from the changelog's entry) have them. The notes file is then
// reset to its comment header, in the same commit: it is cleared when the version pull request
// merges, and not before.
//
// It then wraps each changesets section (`### Major Changes`, `### Minor Changes`, `### Patch
// Changes`) of the newest version in a closed `<details>`, so the pull request body, the release and
// the changelog stay short until opened. The notes stay open above them. This happens without notes
// too.
//
// yugajs keeps each section's `###` heading above its `<details>`, the codemod's changelog (the
// second public package) gets none. changesets/action orders the packages of the pull request body by
// the bump level it reads from those headings, so yugajs stays first.
//
// It never throws: no notes file or notes below the header only skips the notes, and no changelog
// or no `## x.y.z` heading in it is a message and an exit code of 0, with the files untouched.
//
//   node .github/release-notes.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";

/**
 * The comment at the top of `RELEASE_NOTES.md`, which the file is always reset to. It is the same
 * text as in the file.
 */
export const HEADER = `<!--
Notes for the next release, in Markdown. Write what the changesets can't say: an intro paragraph and
\`###\` sections ("### Breaking", "### Faster", ...). Commit them to \`main\` any time before the release.

When the "Version packages" pull request is built, \`.github/release-notes.ts\` moves everything under
this comment into the top of the new version in \`CHANGELOG.md\` (above "### Minor Changes"), where the
pull request body and the GitHub release get it, and clears this file. Merging that pull request
keeps the clearing. Leave this comment in place.
-->`;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * The lines in blocks of the same kind: `fenced` for a code block (its fences included), or not.
 */
function blocks(text: string): { fenced: boolean; lines: string[] }[] {
  const result: { fenced: boolean; lines: string[] }[] = [];
  let fence: string | null = null;
  for (const line of text.split("\n")) {
    const mark = FENCE.exec(line)?.[1] ?? null;
    let fenced = fence !== null;
    if (fence === null && mark !== null) {
      fence = mark;
      fenced = true;
    } else if (
      fence !== null &&
      mark !== null &&
      mark[0] === fence[0] &&
      mark.length >= fence.length
    ) {
      fence = null;
    }
    const last = result.at(-1);
    if (last?.fenced === fenced) last.lines.push(line);
    else result.push({ fenced, lines: [line] });
  }
  return result;
}

/**
 * The text without its closed HTML comments; an unclosed `<!--` and what follows it stay.
 */
function withoutComments(text: string): string {
  let out = "";
  let from = 0;
  for (;;) {
    const open = text.indexOf("<!--", from);
    const close = open < 0 ? -1 : text.indexOf("-->", open + 4);
    if (close < 0) return out + text.slice(from);
    out += text.slice(from, open);
    from = close + 3;
  }
}

/**
 * The notes of `RELEASE_NOTES.md`, trimmed, with `\n` line endings: its text without the HTML
 * comments (the header's one too) outside code blocks. An empty string is none. A `#` or `##`
 * heading outside a code block becomes a `###` one (`demoted`), as changesets/action ends a
 * changelog entry at a heading of the version's depth or a higher one.
 */
export function notesOf(file: string): { notes: string; demoted: boolean } {
  let demoted = false;
  const text = blocks(file.replaceAll("\r\n", "\n"))
    .map(({ fenced, lines }) => {
      if (fenced) return lines.join("\n");
      return withoutComments(lines.join("\n"))
        .split("\n")
        .map((line) => {
          const heading = /^ {0,3}#{1,2}(?=\s|$)/.exec(line);
          if (heading === null) return line;
          demoted = true;
          return `###${line.slice(heading[0].length)}`;
        })
        .join("\n");
    })
    .join("\n");
  return { notes: text.trim(), demoted };
}

/**
 * The changelog with the notes under its first `## x.y.z` heading, or `null` without that heading.
 * A heading inside a code block is not one. The notes get the changelog's line endings.
 */
export function insertNotes(changelog: string, notes: string): string | null {
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  const heading = /^ {0,3}(`{3,}|~{3,}).*$|^## \S.*$/gm;
  let fence: string | null = null;
  for (const match of changelog.matchAll(heading)) {
    const mark = match[1]?.trim();
    if (mark) {
      if (fence === null) fence = mark;
      else if (mark[0] === fence[0] && mark.length >= fence.length) fence = null;
    } else if (fence === null && /^## v?\d+\.\d+\.\d+\S*\s*$/.test(match[0])) {
      const at = match.index + match[0].trimEnd().length;
      const rest = changelog.slice(at).replace(/^(\r?\n)+/, "");
      const body = notes.replaceAll("\n", eol);
      return `${changelog.slice(0, at)}${eol}${eol}${body}${eol}${rest === "" ? "" : `${eol}${rest}`}`;
    }
  }
  return null;
}

const SECTION = /^ {0,3}###\s+(Major|Minor|Patch) Changes\s*$/;
const VERSION = /^ {0,3}## v?\d+\.\d+\.\d+\S*\s*$/;

/**
 * The changelog with each `### Major Changes`, `### Minor Changes` and `### Patch Changes` section
 * of the newest version (every version with `all`) in a closed `<details>`, titled with the number
 * of its top-level list items. The blank lines around the body are what makes GitHub render the
 * Markdown in it. Headings in code blocks are not sections, and a section that is wrapped has no
 * heading left, so a second run changes nothing. The notes' own `###` headings are not wrapped:
 * only the three names of the changesets are. With `headings`, the `###` heading stays above the
 * `<details>`, which a second run finds and leaves as it is.
 */
export function collapseSections(changelog: string, all = false, headings = false): string {
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  const lines = blocks(changelog.replaceAll("\r\n", "\n")).flatMap(({ fenced, lines: group }) =>
    group.map((text) => ({ text, fenced }))
  );
  const out: string[] = [];
  let versions = 0;
  for (let i = 0; i < lines.length;) {
    const { text, fenced } = lines[i]!;
    if (!fenced && VERSION.test(text)) versions++;
    const kind = fenced ? null : SECTION.exec(text)?.[1];
    if (!kind || (!all && versions !== 1)) {
      out.push(text);
      i++;
      continue;
    }
    let end = i + 1;
    while (
      end < lines.length &&
      (lines[end]!.fenced || !/^ {0,3}#{1,3}(?=\s|$)/.test(lines[end]!.text))
    ) {
      end++;
    }
    const body = lines.slice(i + 1, end);
    if (body.find((l) => l.text.trim() !== "")?.text === "<details>") {
      out.push(text);
      i++;
      continue;
    }
    const count = body.filter((l) => !l.fenced && /^(?:[-*+]|\d+[.)])\s/.test(l.text)).length;
    const eof = end === lines.length && body.at(-1)?.text === "";
    while (body.length > 0 && body.at(-1)!.text.trim() === "") body.pop();
    while (body.length > 0 && body[0]!.text.trim() === "") body.shift();
    if (headings) out.push(text, "");
    out.push(
      "<details>",
      headings
        ? `<summary>${count} ${count === 1 ? "change" : "changes"}</summary>`
        : `<summary>${kind} Changes (${count})</summary>`,
      "",
      ...body.map((l) => l.text),
      "",
      "</details>"
    );
    // NOTE: changesets/action trims a version's entry and puts the next package's `##` right under
    // it. Under `</details>` that is still HTML and shows as text, under a closed comment it's a
    // heading.
    if (end === lines.length || VERSION.test(lines[end]!.text)) out.push("", "<!-- -->");
    if (end < lines.length || eof) out.push("");
    i = end;
  }
  return out.join("\n").replaceAll("\n", eol);
}

/**
 * Moves the notes into the changelog, wraps the sections of the newest version, and resets the
 * notes file. Returns what it did.
 */
export function run(notesPath = "RELEASE_NOTES.md", changelogPath = "CHANGELOG.md"): string {
  try {
    const parsed = existsSync(notesPath) ? notesOf(readFileSync(notesPath, "utf8")) : null;
    const notes = parsed?.notes ?? "";
    const demoted = parsed?.demoted ?? false;
    const said = !existsSync(notesPath)
      ? `No ${notesPath}, nothing to add.`
      : notes === ""
        ? `${notesPath} has no notes, nothing to add.`
        : "";
    if (!existsSync(changelogPath)) return `No ${changelogPath}, the notes stay in ${notesPath}.`;
    const original = readFileSync(changelogPath, "utf8");
    // NOTE: The sections are wrapped before the notes go in, so a heading of the notes named as one
    // of them ("### Patch Changes") stays open.
    let next = collapseSections(original, false, true);
    if (notes !== "") {
      const inserted = insertNotes(next, notes);
      if (inserted === null) {
        return `${changelogPath} has no "## x.y.z" heading, the notes stay in ${notesPath}.`;
      }
      next = inserted;
    }
    if (next !== original) writeFileSync(changelogPath, next);
    if (notes === "") return `${said} Wrapped the sections of the newest version.`;
    writeFileSync(notesPath, `${HEADER}\n`);
    const note = demoted ? " Its # and ## headings became ### ones." : "";
    return `Added the notes of ${notesPath} to ${changelogPath}, and cleared them.${note}`;
  } catch (error) {
    return `Could not add the notes: ${error instanceof Error ? error.message : String(error)}.`;
  }
}

/**
 * Wraps the sections of the newest version of another package's changelog, without headings.
 * Returns what it did.
 */
export function collapse(changelogPath: string): string {
  try {
    if (!existsSync(changelogPath)) return `No ${changelogPath}, nothing to wrap.`;
    const original = readFileSync(changelogPath, "utf8");
    const next = collapseSections(original);
    if (next !== original) writeFileSync(changelogPath, next);
    return `Wrapped the sections of ${changelogPath}.`;
  } catch (error) {
    return `Could not wrap the sections: ${error instanceof Error ? error.message : String(error)}.`;
  }
}

if (import.meta.main) {
  console.log(run());
  console.log(collapse("../codemod/CHANGELOG.md"));
}
