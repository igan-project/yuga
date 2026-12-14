import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore.js";
import isSameOrAfter from "dayjs/plugin/isSameOrAfter.js";
import { describe, test } from "vitest";
import {
  batch,
  compare,
  dateFns,
  fixtures,
  inFrench,
  instances,
  libraries,
  settle,
} from "./libraries.js";

const { yuga, DateTime, dayjs } = libraries;
// NOTE: Bound once, the import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const read = settle;
const {
  TZDate,
  endOfMonth,
  fr,
  isAfter,
  isBefore,
  isEqual,
  isSameDay,
  isSameHour,
  isSameISOWeek,
  isSameMonth,
  isSameWeek,
  isSameYear,
  parseISO,
  startOfDay,
} = dateFns;
const { date, later, zone } = fixtures;

for (const plugin of [utc, timezone, isoWeek, isSameOrBefore, isSameOrAfter]) dayjs.extend(plugin);

describe("Comparison", () => {
  const dates = instances(date);
  const [yugaDate, dayjsDate, luxonDate, momentDate] = dates;
  const [yugaLater, dayjsLater, luxonLater, momentLater] = instances(later);

  test(
    "isBefore (×100)",
    batch({
      yugajs: () => yugaDate.isBefore(yugaLater),
      dayjs: () => dayjsDate.isBefore(dayjsLater),
      luxon: () => luxonDate < luxonLater,
      moment: () => momentDate.isBefore(momentLater),
      "date-fns": () => isBefore(date, later),
    })
  );

  test("isSame by unit", async ({ bench }) => {
    await bench.compare(
      bench("yugajs", () => read(yugaDate.isSame(yugaLater, "month"))),
      bench("dayjs", () => read(dayjsDate.isSame(dayjsLater, "month"))),
      bench("luxon", () => read(luxonDate.hasSame(luxonLater, "month"))),
      bench("moment", () => read(momentDate.isSame(momentLater, "month"))),
      bench("date-fns", () => read(isSameMonth(date, later)))
    );
  });

  const yugaZoned = yuga.tz(date, zone);
  const dayjsZoned = dayjs(date).tz(zone);
  const luxonZoned = luxonDate.setZone(zone);
  const [yugaFrench, dayjsFrench, luxonFrench, momentFrench] = inFrench(dates);
  const dateFnsZoned = new TZDate(+date, zone);

  test(
    "isAfter (×100)",
    batch({
      yugajs: () => yugaDate.isAfter(yugaLater),
      dayjs: () => dayjsDate.isAfter(dayjsLater),
      luxon: () => luxonDate > luxonLater,
      moment: () => momentDate.isAfter(momentLater),
      "date-fns": () => isAfter(date, later),
    })
  );

  test(
    "isSame (×100)",
    batch({
      yugajs: () => yugaDate.isSame(yugaLater),
      dayjs: () => dayjsDate.isSame(dayjsLater),
      luxon: () => +luxonDate === +luxonLater,
      moment: () => momentDate.isSame(momentLater),
      "date-fns": () => isEqual(date, later),
    })
  );

  for (const [unit, isSameUnit] of [
    ["hour", isSameHour],
    ["day", isSameDay],
    ["week", isSameWeek],
    ["year", isSameYear],
  ] as const) {
    test(
      `isSame by ${unit}`,
      compare({
        yugajs: () => yugaDate.isSame(yugaLater, unit),
        dayjs: () => dayjsDate.isSame(dayjsLater, unit),
        luxon: () => luxonDate.hasSame(luxonLater, unit),
        moment: () => momentDate.isSame(momentLater, unit),
        "date-fns": () => isSameUnit(date, later),
      })
    );
  }

  test(
    "isSame by week in a locale (fr)",
    compare({
      yugajs: () => yugaFrench.isSame(yugaLater, "week"),
      dayjs: () => dayjsFrench.isSame(dayjsLater, "week"),
      luxon: () => luxonFrench.hasSame(luxonLater, "week"),
      moment: () => momentFrench.isSame(momentLater, "week"),
      "date-fns": () => isSameWeek(date, later, { locale: fr }),
    })
  );

  test(
    "isSame by ISO week",
    compare({
      yugajs: () => yugaDate.isSame(yugaLater, "isoWeek"),
      dayjs: () => dayjsDate.isSame(dayjsLater, "isoWeek"),
      moment: () => momentDate.isSame(momentLater, "isoWeek"),
      "date-fns": () => isSameISOWeek(date, later),
    })
  );

  test(
    "isSame by day in a time zone",
    compare({
      yugajs: () => yugaZoned.isSame(yugaLater, "day"),
      dayjs: () => dayjsZoned.isSame(dayjsLater, "day"),
      luxon: () => luxonZoned.hasSame(luxonLater, "day"),
      // NOTE: date-fns reads both dates in the time zone of the first `TZDate`.
      "date-fns": () => isSameDay(dateFnsZoned, later),
    })
  );

  test(
    "isBefore by month",
    compare({
      yugajs: () => yugaDate.isBefore(yugaLater, "month"),
      dayjs: () => dayjsDate.isBefore(dayjsLater, "month"),
      // NOTE: luxon has no comparisons by unit, this is what Day.js does (the end of the unit).
      luxon: () => luxonDate.endOf("month") < luxonLater,
      moment: () => momentDate.isBefore(momentLater, "month"),
      // NOTE: date-fns has no comparisons by unit, this is what Day.js does (the end of the unit).
      "date-fns": () => isBefore(endOfMonth(date), later),
    })
  );

  test(
    "isSameOrBefore by day",
    compare({
      yugajs: () => yugaDate.isSameOrBefore(yugaLater, "day"),
      dayjs: () => dayjsDate.isSameOrBefore(dayjsLater, "day"),
      luxon: () => luxonDate.startOf("day") <= luxonLater,
      moment: () => momentDate.isSameOrBefore(momentLater, "day"),
      "date-fns": () => !isAfter(startOfDay(date), later),
    })
  );

  test(
    "isSameOrAfter by day",
    compare({
      yugajs: () => yugaDate.isSameOrAfter(yugaLater, "day"),
      dayjs: () => dayjsDate.isSameOrAfter(dayjsLater, "day"),
      luxon: () => luxonDate >= luxonLater.startOf("day"),
      moment: () => momentDate.isSameOrAfter(momentLater, "day"),
      "date-fns": () => !isBefore(date, startOfDay(later)),
    })
  );

  test(
    "isBefore a Date (×100)",
    batch({
      yugajs: () => yugaDate.isBefore(later),
      dayjs: () => dayjsDate.isBefore(later),
      // NOTE: luxon compares `DateTime`s only, a `Date` is compared by its value (no new instance).
      luxon: () => luxonDate.toMillis() < later.getTime(),
      moment: () => momentDate.isBefore(later),
      "date-fns": () => isBefore(date, later),
    })
  );

  test(
    "isBefore a string",
    compare({
      yugajs: () => yugaDate.isBefore("2024-05-16 10:20"),
      dayjs: () => dayjsDate.isBefore("2024-05-16 10:20"),
      luxon: () => luxonDate < DateTime.fromSQL("2024-05-16 10:20"),
      moment: () => momentDate.isBefore("2024-05-16 10:20"),
      "date-fns": () => isBefore(date, parseISO("2024-05-16 10:20")),
    })
  );

  test(
    "isBefore invalid (×100)",
    batch({
      yugajs: () => yugaDate.isBefore(null),
      dayjs: () => dayjsDate.isBefore(null),
      moment: () => momentDate.isBefore(null),
    })
  );
});
