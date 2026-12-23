// NOTE: The nightly engine comparison (`vitest.engines.config.ts`): in every engine, every locale
// of yuga writes the text of the fixtures (CLDR's, see `samples.ts` and `update.test.ts`) for every
// text-producing API, character for character (a thin, narrow or no-break space is not a space).
// Safari on macOS has Apple's ICU data, Chromium has none for some locales: yuga's packs and its
// normalization make them print what Node.js does (#444). A difference is a bug in yuga: the ones
// not fixed yet are listed by text (`known-differences.ts`), the test expects exactly that text for
// them, and fails when one is fixed, or when any other text differs.
import { describe, expect, it } from "vitest";

import { engine, skipped } from "./exceptions.js";
import { fixtures } from "./fixtures.js";
import { listed, listedTags } from "./known-differences.js";
import { apis, covers, engineRanges, load, locales, sample } from "./samples.js";

describe("engine text", () => {
  it("lists only locales it compares", () => {
    const unchecked = listedTags(engine).filter(
      ([api, tag]) =>
        !locales.includes(tag) ||
        !covers(api, tag) ||
        (api !== "engine-ranges" && skipped(api, tag))
    );

    expect(unchecked, "never compared, remove this entry").toEqual([]);
  });

  for (const api of apis) {
    describe(`${api}`, () => {
      for (const tag of locales.filter((own) => covers(api, own))) {
        it.skipIf(skipped(api, tag))(`${tag} is CLDR's text`, async () => {
          await load(tag);

          const expected = fixtures[api][tag]!;
          const entries = sample(api, tag);

          expect(entries).toHaveLength(expected.length);

          const cldr = Object.fromEntries(
            entries.map(([label], index) => [label, expected[index]!])
          );
          const actual = Object.fromEntries(entries);
          const differing = listed(engine, api, tag);
          const fixed = Object.keys(differing).filter((label) => actual[label] === cldr[label]);
          const gone = Object.keys(differing).filter((label) => !(label in cldr));

          expect(fixed, "fixed, remove this entry").toEqual([]);
          expect(gone, "not a sample of the grid, remove this entry").toEqual([]);
          expect(actual).toEqual({ ...cldr, ...differing });
        });
      }
    });
  }

  describe("interval, the engine's options", () => {
    for (const tag of locales.filter((own) => covers("engine-ranges", own)))
      it(`${tag} is the engine's own range text`, async () => {
        await load(tag);

        const ranges = engineRanges(tag);
        const native = Object.fromEntries(ranges.map(([label, , text]) => [label, text]));
        const actual = Object.fromEntries(ranges.map(([label, text]) => [label, text]));
        const differing = listed(engine, "engine-ranges", tag);
        const fixed = Object.keys(differing).filter((label) => actual[label] === native[label]);
        const gone = Object.keys(differing).filter((label) => !(label in native));

        expect(fixed, "fixed, remove this entry").toEqual([]);
        expect(gone, "not a sample of the grid, remove this entry").toEqual([]);
        expect(actual).toEqual({ ...native, ...differing });
      });
  });
});
