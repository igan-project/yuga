import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// NOTE: A blob report holds the absolute paths of the machine that wrote it, and the browser jobs
// check out elsewhere (Playwright's image in `/root/project`, macOS in `/Users/distiller/project`).
// Merged as they are, their files show as `../../root/project/...`, apart from the other projects'
// folders. This moves every blob of the folder to this checkout.
const root = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const [dir = ""] = process.argv.slice(2);

for (const name of readdirSync(resolve(dir))) {
  const file = join(resolve(dir), name);
  const blob = readFileSync(file, "utf8");
  // NOTE: The other checkout's root, from the path of any file of the package.
  const from = /"(\/[^"]*?)\/packages\/yugajs\//.exec(blob)?.[1];

  if (from !== undefined && from !== root) {
    writeFileSync(
      file,
      blob.replaceAll(`${from}/`, () => `${root}/`)
    );
    console.log(`${name}: ${from} → ${root}`);
  }
}
