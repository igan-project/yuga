// NOTE: Every locale CLDR has and Node.js supports writes CLDR's text with its packs loaded, not
// only the ones the engine comparison (`engine-text.test.ts`) samples: a region (`en-KE`, `es-GT`,
// `pt-AO`) follows CLDR's parent locale (`en-001`, `es-419`, `pt-PT`) and not its language's
// packs (#444). The oracle is Node.js's own `Intl` for the texts it writes (the dates and the
// day periods, the relative times, the durations, the ranges), what yuga writes without packs
// (built out of `Intl`): a pack that isn't the locale's own changes it. Node.js only, the
// engines are compared with the fixtures.
import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import available from "cldr-core/availableLocales.json" with { type: "json" };
import { engine } from "./exceptions.js";
import type { Api, Entry } from "./samples.js";

// NOTE: The APIs whose text is `Intl`'s without a pack (the others are written out of the words of a pack).
const intlApis: Api[] = ["format", "relative-time", "duration-format", "interval"];
const tags = Intl.DateTimeFormat.supportedLocalesOf(available.availableLocales.full);
const chunk = 80;

/**
 * The locales whose text differs from `Intl`'s, one reason for each (the text yuga writes is
 * CLDR's, the oracle isn't).
 */
// cspell:disable
const exceptions: Record<string, string> = {
  ha: "yuga writes the plain relative time (`minti 1`) out of the pack's words, Node's own text for it (` 1minti`) has no space and a leading one",
  "ha-GH": "the same as `ha`",
  "ha-NE": "the same as `ha`",
};
// cspell:enable

/**
 * What differs from `Intl`'s text with the packs loaded, by API and tag: the labels.
 */
const differences = async (some: string[]): Promise<[api: Api, tag: string, label: string][]> => {
  // NOTE: Locales built out of `Intl` are limited (512 a library), a copy of it for each chunk.
  vi.resetModules();

  const [{ load, sample }, { yuga: core }, { format }, { locales }] = await Promise.all([
    import("./samples.js"),
    import("@/index.js"),
    import("@/addons/format/index.js"),
    import("@/addons/locales/index.js"),
  ]);
  // NOTE: The same locales as the samples' (the modules are the ones of this copy of the library).
  const yuga = core.with(locales, format);
  const raw = new Map<string, Entry[]>();

  for (const api of intlApis) for (const tag of some) raw.set(`${api} ${tag}`, sample(api, tag));
  await Promise.all(some.map(load));

  // NOTE: The day periods of `Intl` itself, which yuga writes out of a table for some locales.
  const periods = some.flatMap((tag): [Api, string, string][] =>
    [3, 15].flatMap((hour) => {
      const date = new Date(Date.UTC(2000, 0, 1, hour));
      const native = new Intl.DateTimeFormat(tag, {
        hour: "numeric",
        hour12: true,
        timeZone: "UTC",
      })
        .formatToParts(date)
        .find((part) => part.type === "dayPeriod")?.value;
      const own = yuga.utc(date).locale(tag).format("a");

      // NOTE: A locale with no day period writes none.
      return native === undefined || own === native.toLowerCase()
        ? []
        : [["format", tag, `${hour}h a`]];
    })
  );

  return [
    ...periods,
    ...intlApis.flatMap((api) =>
      some.flatMap((tag) => {
        const native = raw.get(`${api} ${tag}`)!;

        return sample(api, tag)
          .filter(([, text], at) => text !== native[at]![1])
          .map(([label]): [Api, string, string] => [api, tag, label]);
      })
    ),
  ];
};

describe.skipIf(engine !== "node")("every locale of CLDR", () => {
  it("has the text of Intl with its packs loaded", { timeout: 600_000 }, async () => {
    const found: [Api, string, string][] = [];

    for (let at = 0; at < tags.length; at += chunk)
      // oxlint-disable-next-line no-await-in-loop -- a copy of the library at a time (`vi.resetModules`).
      found.push(...(await differences(tags.slice(at, at + chunk))));

    const differing = [...new Set(found.map(([, tag]) => tag))];

    if (process.env["PARENT_REPORT"])
      writeFileSync(
        process.env["PARENT_REPORT"],
        JSON.stringify({ tags: tags.length, count: differing.length, found })
      );

    expect(
      differing.filter((tag) => !(tag in exceptions)),
      "differs from Intl's text"
    ).toEqual([]);
    expect(
      Object.keys(exceptions).filter((tag) => !differing.includes(tag)),
      "fixed, remove this exception"
    ).toEqual([]);
  });
});
