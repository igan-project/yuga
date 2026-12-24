// NOTE: Makes `src/shared/parent-locales.ts`, CLDR's parent locales (`supplemental/parentLocales.json` of
// `cldr-core`, the version of the CLDR in Node.js) that aren't a truncation of the locale: `en-AU` is
// `en-001`'s child, not `en`'s (`yuga.locale(tag)` and the range packs follow the chain, see
// `src/shared/locale-chain.ts`).
//
//   pnpm parent-locales:update   writes the file, leaves `git diff` empty when the data is the same
//
// Not shipped: the locales whose parent is root (`und`: a script that isn't the language's, the chain
// stops there, `chainOf` does it by the script) and `ht` (`fr-HT`'s child, no pack of its own).
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { parentLocale }: { parentLocale: Record<string, string> } =
  require("cldr-core/supplemental/parentLocales.json").supplemental.parentLocales;
const children: Record<string, string[]> = {};

for (const [child, parent] of Object.entries(parentLocale))
  if (parent !== "und" && child !== "ht") (children[parent] ??= []).push(child);

const lines = Object.entries(children)
  .toSorted(([a], [b]) => (a < b ? -1 : 1))
  .map(
    ([parent, list]) =>
      `  ${/^[a-z]+$/.test(parent) ? parent : JSON.stringify(parent)}: ${JSON.stringify(list.toSorted().join(" "))},`
  );

writeFileSync(
  new URL("../src/shared/parent-locales.ts", import.meta.url),
  `// NOTE: Made by \`scripts/parent-locales.ts\` from CLDR's \`supplemental/parentLocales.json\`, do not edit it.
/**
 * The locales whose parent in CLDR isn't the locale they truncate to, by parent (the locales that
 * inherit from \`en-001\`, not from \`en\`): the children are separated by spaces.
 */
const parents: Record<string, string> = {
${lines.join("\n")}
};

export default parents;
`
);

execFileSync("pnpm", ["exec", "oxfmt", "packages/yugajs/src/shared/parent-locales.ts"], {
  cwd: new URL("../../../", import.meta.url),
  stdio: "inherit",
});
