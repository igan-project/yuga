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
 * The part of `RELEASE_NOTES.md` that stays: its comment (`<!-- ... -->`) at the top.
 */
export function headerOf(file: string): string {
  const end = file.indexOf("-->");
  return end === -1 || !file.trimStart().startsWith("<!--") ? "" : file.slice(0, end + 3);
}

/**
 * The notes of `RELEASE_NOTES.md`, the text under its header, trimmed. An empty string is none.
 */
export function notesOf(file: string): string {
  return file.slice(headerOf(file).length).trim();
}

/**
 * The changelog with the notes under its first `## x.y.z` heading, or `null` without that heading.
 * A heading inside a code block is not one.
 */
export function insertNotes(changelog: string, notes: string): string | null {
  const heading = /^(`{3,}|~{3,}).*$|^## \S.*$/gm;
  let fence: string | null = null;
  for (const match of changelog.matchAll(heading)) {
    if (match[1]) {
      if (fence === null) fence = match[1];
      else if (match[1][0] === fence[0] && match[1].length >= fence.length) fence = null;
    } else if (fence === null && /^## v?\d+\.\d+\.\d+\S*\s*$/.test(match[0])) {
      const at = match.index + match[0].length;
      const rest = changelog.slice(at).replace(/^\n+/, "");
      return `${changelog.slice(0, at)}\n\n${notes}\n${rest === "" ? "" : `\n${rest}`}`;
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
    const notes = notesOf(file);
    if (notes === "") return `${notesPath} has no notes, nothing to add.`;
    if (!existsSync(changelogPath)) return `No ${changelogPath}, the notes stay in ${notesPath}.`;
    const next = insertNotes(readFileSync(changelogPath, "utf8"), notes);
    if (next === null) {
      return `${changelogPath} has no "## x.y.z" heading, the notes stay in ${notesPath}.`;
    }
    writeFileSync(changelogPath, next);
    writeFileSync(notesPath, `${headerOf(file)}\n`);
    return `Added the notes of ${notesPath} to ${changelogPath}, and cleared them.`;
  } catch (error) {
    return `Could not add the notes: ${error instanceof Error ? error.message : String(error)}.`;
  }
}

if (import.meta.main) console.log(run());
