import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import quarterOfYear from "dayjs/plugin/quarterOfYear.js";
import { describe, test } from "vitest";
import { compare, dateFns, fixtures, libraries } from "./libraries.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const {
  TZDate,
  addDays,
  addHours,
  addMilliseconds,
  addMonths,
  addQuarters,
  addYears,
  endOfHour,
  endOfMonth,
  fr,
  startOfDay,
  startOfHour,
  startOfISOWeek,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
} = dateFns;
const { date, dstDay, monthEnd, zone } = fixtures;

for (const plugin of [utc, timezone, isoWeek, quarterOfYear]) dayjs.extend(plugin);

describe("Manipulate", () => {
  const yugaDate = yuga(date);
  const dayjsDate = dayjs(date);
  const luxonDate = DateTime.fromJSDate(date);
  const momentDate = moment(date);
  const yugaUTC = yugaDate.utc();
  const dayjsUTC = dayjsDate.utc();
  const luxonUTC = luxonDate.toUTC();
  const momentUTC = momentDate.clone().utc();
  const yugaZoned = yuga.tz(date, zone);
  const dayjsZoned = dayjsDate.tz(zone);
  const luxonZoned = luxonDate.setZone(zone);
  const yugaFrench = yugaDate.locale("fr");
  const dayjsFrench = dayjsDate.locale("fr");
  const luxonFrench = luxonDate.setLocale("fr");
  const momentFrench = momentDate.clone().locale("fr");
  const dateFnsUTC = new TZDate(+date, "UTC");
  const dateFnsZoned = new TZDate(+date, zone);

  // NOTE: Milliseconds and hours are absolute time, days, months and years move the wall clock.
  for (const [unit, luxonUnit, addUnit] of [
    ["ms", "milliseconds", addMilliseconds],
    ["h", "hours", addHours],
    ["d", "days", addDays],
    ["M", "months", addMonths],
    ["y", "years", addYears],
  ] as const) {
    test(
      `add ${unit}`,
      compare({
        yugajs: () => yugaDate.add(1, unit),
        dayjs: () => dayjsDate.add(1, unit),
        luxon: () => luxonDate.plus({ [luxonUnit]: 1 }),
        moment: () => momentDate.clone().add(1, unit),
        "date-fns": () => addUnit(date, 1),
      })
    );
  }

  test(
    "add a month at the end of the month",
    (() => {
      const yugaEnd = yuga(monthEnd);
      const dayjsEnd = dayjs(monthEnd);
      const luxonEnd = DateTime.fromJSDate(monthEnd);
      const momentEnd = moment(monthEnd);

      return compare({
        yugajs: () => yugaEnd.add(1, "M"),
        dayjs: () => dayjsEnd.add(1, "M"),
        luxon: () => luxonEnd.plus({ months: 1 }),
        moment: () => momentEnd.clone().add(1, "M"),
        "date-fns": () => addMonths(monthEnd, 1),
      });
    })()
  );

  test(
    "add a day across DST",
    (() => {
      const yugaDST = yuga(dstDay);
      const dayjsDST = dayjs(dstDay);
      const luxonDST = DateTime.fromJSDate(dstDay);
      const momentDST = moment(dstDay);

      return compare({
        yugajs: () => yugaDST.add(1, "d"),
        dayjs: () => dayjsDST.add(1, "d"),
        luxon: () => luxonDST.plus({ days: 1 }),
        moment: () => momentDST.clone().add(1, "d"),
        "date-fns": () => addDays(dstDay, 1),
      });
    })()
  );

  test(
    "add a day in UTC",
    compare({
      yugajs: () => yugaUTC.add(1, "d"),
      dayjs: () => dayjsUTC.add(1, "d"),
      luxon: () => luxonUTC.plus({ days: 1 }),
      moment: () => momentUTC.clone().add(1, "d"),
      "date-fns": () => addDays(dateFnsUTC, 1),
    })
  );

  test(
    "add a day in a time zone",
    compare({
      yugajs: () => yugaZoned.add(1, "d"),
      dayjs: () => dayjsZoned.add(1, "d"),
      luxon: () => luxonZoned.plus({ days: 1 }),
      "date-fns": () => addDays(dateFnsZoned, 1),
    })
  );

  test(
    "add a quarter",
    compare({
      yugajs: () => yugaDate.add(1, "Q"),
      dayjs: () => dayjsDate.add(1, "Q"),
      luxon: () => luxonDate.plus({ quarters: 1 }),
      moment: () => momentDate.clone().add(1, "Q"),
      "date-fns": () => addQuarters(date, 1),
    })
  );

  test(
    "subtract a month",
    compare({
      yugajs: () => yugaDate.subtract(1, "M"),
      dayjs: () => dayjsDate.subtract(1, "M"),
      luxon: () => luxonDate.minus({ months: 1 }),
      moment: () => momentDate.clone().subtract(1, "M"),
      "date-fns": () => subMonths(date, 1),
    })
  );

  test(
    "add to invalid",
    (() => {
      const yugaInvalid = yuga(null);
      const dayjsInvalid = dayjs(null);
      const momentInvalid = moment.invalid();
      // NOTE: date-fns's invalid date is a native invalid `Date`.
      const dateFnsInvalid = new Date(Number.NaN);

      return compare({
        yugajs: () => yugaInvalid.add(1, "M"),
        dayjs: () => dayjsInvalid.add(1, "M"),
        moment: () => momentInvalid.clone().add(1, "M"),
        "date-fns": () => addMonths(dateFnsInvalid, 1),
      });
    })()
  );

  for (const [unit, startOfUnit] of [
    ["hour", startOfHour],
    ["day", startOfDay],
    ["week", startOfWeek],
    ["month", startOfMonth],
    ["year", startOfYear],
  ] as const) {
    test(
      `startOf ${unit}`,
      compare({
        yugajs: () => yugaDate.startOf(unit),
        dayjs: () => dayjsDate.startOf(unit),
        luxon: () => luxonDate.startOf(unit),
        moment: () => momentDate.clone().startOf(unit),
        "date-fns": () => startOfUnit(date),
      })
    );
  }

  test(
    "startOf isoWeek",
    compare({
      yugajs: () => yugaDate.startOf("isoWeek"),
      dayjs: () => dayjsDate.startOf("isoWeek"),
      luxon: () => luxonDate.startOf("week"),
      moment: () => momentDate.clone().startOf("isoWeek"),
      "date-fns": () => startOfISOWeek(date),
    })
  );

  test(
    "startOf week in a locale (fr)",
    compare({
      yugajs: () => yugaFrench.startOf("week"),
      dayjs: () => dayjsFrench.startOf("week"),
      luxon: () => luxonFrench.startOf("week", { useLocaleWeeks: true }),
      moment: () => momentFrench.clone().startOf("week"),
      "date-fns": () => startOfWeek(date, { locale: fr }),
    })
  );

  test(
    "startOf day in UTC",
    compare({
      yugajs: () => yugaUTC.startOf("day"),
      dayjs: () => dayjsUTC.startOf("day"),
      luxon: () => luxonUTC.startOf("day"),
      moment: () => momentUTC.clone().startOf("day"),
      "date-fns": () => startOfDay(dateFnsUTC),
    })
  );

  test(
    "startOf day in a time zone",
    compare({
      yugajs: () => yugaZoned.startOf("day"),
      dayjs: () => dayjsZoned.startOf("day"),
      luxon: () => luxonZoned.startOf("day"),
      "date-fns": () => startOfDay(dateFnsZoned),
    })
  );

  test(
    "endOf month",
    compare({
      yugajs: () => yugaDate.endOf("month"),
      dayjs: () => dayjsDate.endOf("month"),
      luxon: () => luxonDate.endOf("month"),
      moment: () => momentDate.clone().endOf("month"),
      "date-fns": () => endOfMonth(date),
    })
  );

  test(
    "endOf hour",
    compare({
      yugajs: () => yugaDate.endOf("hour"),
      dayjs: () => dayjsDate.endOf("hour"),
      luxon: () => luxonDate.endOf("hour"),
      moment: () => momentDate.clone().endOf("hour"),
      "date-fns": () => endOfHour(date),
    })
  );
});
