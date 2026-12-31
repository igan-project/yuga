// NOTE: CLDR's text, written by Node.js (`update.test.ts`): the labels of a locale's samples are
// `samples.ts`'s, in the grid's order.
import datePatternsFixture from "./fixtures/date-patterns.json" with { type: "json" };
import calendarFixture from "./fixtures/calendar.json" with { type: "json" };
import durationFixture from "./fixtures/duration.json" with { type: "json" };
import durationFormatFixture from "./fixtures/duration-format.json" with { type: "json" };
import engineRangesFixture from "./fixtures/engine-ranges.json" with { type: "json" };
import formatFixture from "./fixtures/format.json" with { type: "json" };
import intervalFixture from "./fixtures/interval.json" with { type: "json" };
import localeStringFixture from "./fixtures/to-locale-string.json" with { type: "json" };
import recurrenceFixture from "./fixtures/recurrence.json" with { type: "json" };
import relativeTimeFixture from "./fixtures/relative-time.json" with { type: "json" };
import type { Api } from "./samples.js";

export const fixtures: Record<Api, Record<string, string[]>> = {
  format: formatFixture,
  "relative-time": relativeTimeFixture,
  calendar: calendarFixture,
  duration: durationFixture,
  "duration-format": durationFormatFixture,
  "to-locale-string": localeStringFixture,
  interval: intervalFixture,
  "engine-ranges": engineRangesFixture,
  recurrence: recurrenceFixture,
  "date-patterns": datePatternsFixture,
};
