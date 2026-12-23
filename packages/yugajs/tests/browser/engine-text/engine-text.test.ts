// NOTE: The nightly engine comparison (`vitest.engines.config.ts`): in every engine, every locale
// of yuga writes the text of the fixtures (CLDR's, see `samples.ts` and `update.test.ts`) for every
// text-producing API. Safari on macOS has Apple's ICU data, Chromium has none for some locales:
// yuga's packs and its normalization make them print what Node.js does (#444), and a difference
// here is a bug in yuga, or an engine's behavior listed in `exceptions` with its reason.
import calendarFixture from "./fixtures/calendar.json" with { type: "json" };
import durationFixture from "./fixtures/duration.json" with { type: "json" };
import durationFormatFixture from "./fixtures/duration-format.json" with { type: "json" };
import formatFixture from "./fixtures/format.json" with { type: "json" };
import intervalFixture from "./fixtures/interval.json" with { type: "json" };
import recurrenceFixture from "./fixtures/recurrence.json" with { type: "json" };
import relativeTimeFixture from "./fixtures/relative-time.json" with { type: "json" };
import { describe, expect, it } from "vitest";

import { skipped, skippedRange } from "./exceptions.js";
import { apis, engineRanges, load, locales, sample, spaces, type Api } from "./samples.js";

const fixtures: Record<Api, Record<string, string[]>> = {
  format: formatFixture,
  "relative-time": relativeTimeFixture,
  calendar: calendarFixture,
  duration: durationFixture,
  "duration-format": durationFormatFixture,
  interval: intervalFixture,
  recurrence: recurrenceFixture,
};

describe("engine text", () => {
  for (const api of apis) {
    describe(`${api}`, () => {
      for (const tag of locales) {
        it.skipIf(skipped(api, tag))(`${tag} is CLDR's text`, async () => {
          await load(tag);

          const expected = fixtures[api][tag]!;
          const entries = sample(api, tag);

          expect(entries).toHaveLength(expected.length);
          expect(Object.fromEntries(entries.map(([label, text]) => [label, spaces(text)]))).toEqual(
            Object.fromEntries(entries.map(([label], index) => [label, spaces(expected[index]!)]))
          );
        });
      }
    });
  }

  describe("interval, the engine's options", () => {
    for (const tag of locales)
      it.skipIf(skippedRange(tag))(`${tag} is the engine's own range text`, async () => {
        await load(tag);

        const ranges = engineRanges(tag);

        expect(Object.fromEntries(ranges.map(([label, text]) => [label, spaces(text)]))).toEqual(
          Object.fromEntries(ranges.map(([label, , native]) => [label, spaces(native)]))
        );
      });
  });
});
