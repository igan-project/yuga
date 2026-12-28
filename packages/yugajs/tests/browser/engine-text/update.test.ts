// NOTE: Writes the fixtures (`pnpm engine-text:update`), Node.js only: its ICU is CLDR, what every other
// engine's text is made to match (#444). Skipped in every other run.
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apis, load, locales, sample } from "./samples.js";

const directory = new URL("./fixtures/", import.meta.url);

describe.skipIf(!process.env["ENGINE_TEXT_UPDATE"])("engine text fixtures", () => {
  it.each(apis)("writes the %s fixture", async (api) => {
    const lines: string[] = [];

    // NOTE: One locale at a time, as the comparison does: with all of them loaded it takes minutes.
    for (const tag of locales) {
      // oxlint-disable-next-line no-await-in-loop -- the samples use the one factory `load` makes.
      await load(tag);
      lines.push(
        `${JSON.stringify(tag)}:${JSON.stringify(sample(api, tag).map(([, text]) => text))}`
      );
    }

    mkdirSync(directory, { recursive: true });
    writeFileSync(new URL(`${api}.json`, directory), `{\n${lines.join(",\n")}\n}\n`);
    expect(lines).toHaveLength(locales.length);
  });
});
