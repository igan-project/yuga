// NOTE: Puts the notes in `RELEASE_NOTES.md` on top of the newest version of `CHANGELOG.md`, run by
// the release workflow after `changeset version` (`pnpm release:version`). The notes land right under the
// `## x.y.z` heading, before `### Minor Changes`, so the "Version packages" pull request's body and
// the GitHub release (both taken from the changelog's entry) have them. The notes file is then
// reset to its comment header, in the same commit: it is cleared when the version pull request
// merges, and not before.
//
// It never throws: no notes file, no notes below the header, or no `## x.y.z` heading in the
// changelog is a message and an exit code of 0, with both files untouched.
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

/**
 * Moves the notes into the changelog and resets the notes file. Returns what it did.
 */
export function run(notesPath = "RELEASE_NOTES.md", changelogPath = "CHANGELOG.md"): string {
  try {
    if (!existsSync(notesPath)) return `No ${notesPath}, nothing to add.`;
    const file = readFileSync(notesPath, "utf8");
    const { notes, demoted } = notesOf(file);
    if (notes === "") return `${notesPath} has no notes, nothing to add.`;
    if (!existsSync(changelogPath)) return `No ${changelogPath}, the notes stay in ${notesPath}.`;
    const next = insertNotes(readFileSync(changelogPath, "utf8"), notes);
    if (next === null) {
      return `${changelogPath} has no "## x.y.z" heading, the notes stay in ${notesPath}.`;
    }
    writeFileSync(changelogPath, next);
    writeFileSync(notesPath, `${HEADER}\n`);
    const note = demoted ? " Its # and ## headings became ### ones." : "";
    return `Added the notes of ${notesPath} to ${changelogPath}, and cleared them.${note}`;
  } catch (error) {
    return `Could not add the notes: ${error instanceof Error ? error.message : String(error)}.`;
  }
}

if (import.meta.main) console.log(run());
