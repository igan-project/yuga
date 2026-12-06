import dayjsDuration from "dayjs/plugin/duration.js";
import dayjsRelativeTime from "dayjs/plugin/relativeTime.js";
import { Duration } from "luxon";
// NOTE: The source, not the package path: the types of `dist` would declare the plugin twice. It
// imports `yugajs` (the built bundle here), the same instance as `libraries`.
import { duration } from "../src/plugin/duration/index.js";
import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, libraries } from "./libraries.js";

const { yuga, dayjs } = libraries;
const { add } = dateFns;
const { date } = fixtures;

yuga.plug(duration);
dayjs.extend(dayjsDuration);
dayjs.extend(dayjsRelativeTime);

describe("Duration", () => {
  const yugaDuration = yuga.duration({ hours: 1, minutes: 30 });
  const dayjsValue = dayjs.duration({ hours: 1, minutes: 30 });
  const luxonDuration = Duration.fromObject({ hours: 1, minutes: 30 });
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
      luxon: () => Duration.fromMillis(90_061_001),
    })
  );

  test(
    "from an object",
    compare({
      yugajs: () => yuga.duration({ hours: 1, minutes: 30 }),
      dayjs: () => dayjs.duration({ hours: 1, minutes: 30 }),
      luxon: () => Duration.fromObject({ hours: 1, minutes: 30 }),
    })
  );

  test(
    "from an ISO string",
    compare({
      yugajs: () => yuga.duration("P1DT2H"),
      dayjs: () => dayjs.duration("P1DT2H"),
      luxon: () => Duration.fromISO("P1DT2H"),
    })
  );

  test(
    "hours() (×100)",
    batch({
      yugajs: () => yugaDuration.hours(),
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

  test(
    "format",
    compare({
      yugajs: () => yugaDuration.format("HH:mm:ss"),
      dayjs: () => dayjsValue.format("HH:mm:ss"),
      luxon: () => luxonDuration.toFormat("hh:mm:ss"),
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
