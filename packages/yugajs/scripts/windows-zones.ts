// NOTE: Makes `src/zones/windows.ts`, CLDR's Windows time zone names with the IANA zone of each
// (`supplemental/windowsZones.json` of `cldr-core`, the territory `001`, the default of a name).
//
//   pnpm windows-zones:update   writes the file, leaves `git diff` empty when the data is the same
//
// The names are joined into one string, `|` between the zones and `~` for " Standard Time". The
// zones stay as CLDR writes them (`Asia/Calcutta`, `Europe/Kiev`): every engine knows those, and
// not yet all of them the names that replaced them.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { mapTimezones }: { mapTimezones: { mapZone: Record<string, string> }[] } =
  require("cldr-core/supplemental/windowsZones.json").supplemental.windowsZones;

const data = mapTimezones
  .filter(({ mapZone }) => mapZone["_territory"] === "001")
  .map(({ mapZone }) => `${mapZone["_other"]!.replace(" Standard Time", "~")}>${mapZone["_type"]}`)
  .join("|");

writeFileSync(
  new URL("../src/zones/windows.ts", import.meta.url),
  `// cspell:disable (names of time zones)
// NOTE: Made by \`scripts/windows-zones.ts\` from CLDR's \`supplemental/windowsZones.json\`, do not edit it.
/**
 * The IANA zone of each Windows time zone name (\`"Pacific Standard Time"\` is
 * \`"America/Los_Angeles"\`), for the calendar files of Outlook and Exchange, from CLDR.
 * \`yugajs/zones/windows\`.
 *
 * @example
 *   import windows from "yugajs/zones/windows";
 *
 *   const factory = yuga.with(recurrence);
 *   factory.define({ zones: windows }); // for every factory with the addon
 *   factory.recurrence("DTSTART;TZID=Pacific Standard Time:20240515T100000\\\\nRRULE:FREQ=DAILY");
 */
const zones: Readonly<Record<string, string>> = Object.fromEntries(
  ${JSON.stringify(data)}
    .split("|")
    .map((entry) => entry.replace("~", " Standard Time").split(">"))
);

export default zones;
`
);

execFileSync("pnpm", ["exec", "oxfmt", "packages/yugajs/src/zones/windows.ts"], {
  cwd: new URL("../../../", import.meta.url),
  stdio: "inherit",
});
