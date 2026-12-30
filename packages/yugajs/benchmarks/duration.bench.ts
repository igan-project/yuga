import dayjsDuration from "dayjs/plugin/duration.js";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { Duration } from "luxon";
import { duration } from "yugajs/addons/duration";
import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base, dayjs } = libraries;
// NOTE: Bound once, an import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const LuxonDuration = Duration;
const { add } = dateFns;
const { date } = fixtures;

const yuga = valid(base.with(duration));
dayjs.extend(dayjsDuration);
dayjs.extend(dayjsRelativeTime);

describe("Duration", () => {
  const yugaDuration = yuga.duration({ hours: 1, minutes: 30 });
  const dayjsValue = dayjs.duration({ hours: 1, minutes: 30 });
  const luxonDuration = LuxonDuration.fromObject({ hours: 1, minutes: 30 });
  const yugaDate = yuga(date);
  const dayjsDate = dayjs(date);
  // NOTE: date-fns's durations are plain objects, it has no functions on them that match these
  // (`formatDuration` and `formatISODuration` write every unit, in another format), it only adds
  // them to dates.
  const dateFnsDuration = { hours: 1, minutes: 30 };

  test(
    "from milliseconds (×100)",
    batch({
      yugajs: () => yuga.duration(90_061_001),
      dayjs: () => dayjs.duration(90_061_001),
      luxon: () => LuxonDuration.fromMillis(90_061_001),
    })
  );

  test(
    "from an object",
    compare({
      yugajs: () => yuga.duration({ hours: 1, minutes: 30 }),
      dayjs: () => dayjs.duration({ hours: 1, minutes: 30 }),
      luxon: () => LuxonDuration.fromObject({ hours: 1, minutes: 30 }),
    })
  );

  test(
    "from an ISO string",
    compare({
      yugajs: () => yuga.duration("P1DT2H"),
      dayjs: () => dayjs.duration("P1DT2H"),
      luxon: () => LuxonDuration.fromISO("P1DT2H"),
    })
  );

  test(
    "hours() (×100)",
    batch({
      yugajs: () => yugaDuration.hours,
      dayjs: () => dayjsValue.hours(),
      luxon: () => luxonDuration.hours,
    })
  );

  test(
    "asMinutes() (×100)",
    batch({
      yugajs: () => yugaDuration.asMinutes(),
      dayjs: () => dayjsValue.asMinutes(),
      luxon: () => luxonDuration.as("minutes"),
    })
  );

  test(
    "add",
    compare({
      yugajs: () => yugaDuration.add(5, "minutes"),
      dayjs: () => dayjsValue.add(5, "minutes"),
      luxon: () => luxonDuration.plus({ minutes: 5 }),
    })
  );

  // NOTE: Day.js writes `undefined` for a part the duration was made without (`"01:30:undefined"`,
  // it has less to write), so these have every part of the pattern and every library writes the
  // same text.
  const yugaFormatted = yuga.duration({ hours: 1, minutes: 30, seconds: 0 });
  const dayjsFormatted = dayjs.duration({ hours: 1, minutes: 30, seconds: 0 });
  const luxonFormatted = LuxonDuration.fromObject({ hours: 1, minutes: 30, seconds: 0 });

  for (const text of [
    yugaFormatted.format("HH:mm:ss"),
    dayjsFormatted.format("HH:mm:ss"),
    luxonFormatted.toFormat("hh:mm:ss"),
  ]) {
    if (text !== "01:30:00") throw new Error(`format: ${text}`);
  }

  test(
    "format",
    compare({
      yugajs: () => yugaFormatted.format("HH:mm:ss"),
      dayjs: () => dayjsFormatted.format("HH:mm:ss"),
      luxon: () => luxonFormatted.toFormat("hh:mm:ss"),
    })
  );

  test(
    "toISOString (×100)",
    batch({
      yugajs: () => yugaDuration.toISOString(),
      dayjs: () => dayjsValue.toISOString(),
      luxon: () => luxonDuration.toISO(),
    })
  );

  // NOTE: luxon is left out, its `toHuman` writes every unit ("1 hour, 30 minutes") with
  // `Intl.NumberFormat` and `Intl.ListFormat`, not a relative time ("in 2 hours").
  test(
    "humanize",
    compare({
      yugajs: () => yugaDuration.humanize(true),
      dayjs: () => dayjsValue.humanize(true),
    })
  );

  // NOTE: Luxon adds durations with `DateTime#plus` (a date, not comparable with a duration here).
  test(
    "instance.add(duration)",
    compare({
      yugajs: () => yugaDate.add(yugaDuration),
      dayjs: () => dayjsDate.add(dayjsValue),
      "date-fns": () => add(date, dateFnsDuration),
    })
  );
});
