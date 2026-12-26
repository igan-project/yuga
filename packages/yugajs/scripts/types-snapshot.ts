/**
 * The public types as one file, `types-snapshot.txt`, so a pull request shows what it changes in
 * them: `pnpm --filter yugajs types:snapshot` builds and writes it. A test fails while it's out of
 * date.
 */
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript-6.0";

// NOTE: The locale packs are generated data of one type each, listed by name only.
const isPack = (file: string) => file.startsWith("dist/locale/");

/**
 * The declarations of the package in `folder`, without comments and the hashes of the chunks.
 */
export const typesSnapshot = (folder: string) => {
  const printer = ts.createPrinter({ removeComments: true, newLine: ts.NewLineKind.LineFeed });
  const hash = /-[0-9a-f]{8}(?=\.(?:d\.ts|js))/g;
  const files = globSync("dist/**/*.d.ts", { cwd: folder })
    .map((file) => file.replaceAll("\\", "/"))
    .toSorted();
  const declarations = files
    .filter((file) => !isPack(file))
    .map((file) => {
      const text = readFileSync(join(folder, file), "utf8");
      const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
      const references = text.split("\n").filter((line) => line.startsWith("/// <reference"));
      // NOTE: The build orders the imports for their side effects as its files finish, sorted here.
      const lines = printer.printFile(source).split("\n");
      const imports = lines.filter((line) => line.startsWith("import "));
      const printed = [
        ...new Set(references),
        ...new Set(imports.toSorted()),
        ...lines.filter((line) => !/^(import |\/\/\/ <reference)/.test(line)),
      ].join("\n");

      return `// ${file}\n${printed}`.replaceAll(hash, "").trimEnd();
    });

  return `${[...declarations, `// locale packs\n${files.filter(isPack).join("\n")}`].join("\n\n")}\n`;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = fileURLToPath(new URL("..", import.meta.url));

  writeFileSync(join(folder, "types-snapshot.txt"), typesSnapshot(folder));
}
