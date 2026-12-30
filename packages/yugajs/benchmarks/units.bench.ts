import { weeks } from "yugajs/addons/weeks";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import quarterOfYear from "dayjs/plugin/quarterOfYear.js";
import { get as getAddon } from "yugajs/addons/get";
import { setters } from "yugajs/addons/setters";
import { describe, test } from "vitest";
import {
  batch,
  compare,
  compile,
  dateFns,
  fixtures,
  inUTC,
  instances,
  libraries,
  sameResults,
} from "./libraries.js";
import { read, valid } from "../tests/shared/valid.js";

const { yuga: base, DateTime, dayjs, moment } = libraries;
// NOTE: The setters, `get()` and the ISO string are addons, core has none of them.
const yuga = valid(base.with(getAddon, setters, weeks));
const {
  TZDate,
  getDate,
  getDay,
  getDaysInMonth,
  getHours,
  getISOWeek,
  getMilliseconds,
  getMinutes,
  getMonth,
  getQuarter,
  getSeconds,
  getYear,
  isValid,
  set,
  setDate,
  setDay,
  setHours,
  setISOWeek,
  setMilliseconds,
  setMinutes,
  setMonth,
  setQuarter,
  setSeconds,
  setYear,
} = dateFns;
const { date, later, monthEnd, zone } = fixtures;

for (const plugin of [utc, timezone, isoWeek, quarterOfYear]) dayjs.extend(plugin);

// NOTE: The libraries' results must be the same (see `sameResults`), except where they differ by
// design: each instance of the alternating days is called once by another library, Day.js keeps the
// offset of May when it sets January in a time zone, and yugajs's `set` constrains an overflowing
// value where the others roll over.
sameResults(
  "toISOString on alternating days",
  "set in a time zone",
  "month(1) in a time zone",
  "date(32) (overflow)",
  "hour(25) (overflow)"
);

describe("Units", () => {
  const dateInstances = instances(date, (value) => yuga(value));
  const [yugaDate, dayjsDate, luxonDate, momentDate] = dateInstances;

  test(
    "get (×100)",
    batch({
      yugajs: () => read(yugaDate).year + (read(yugaDate).month - 1) + read(yugaDate).day,
      dayjs: () => dayjsDate.year() + dayjsDate.month() + dayjsDate.date(),
      luxon: () => luxonDate.year + luxonDate.month + luxonDate.day,
      moment: () => momentDate.year() + momentDate.month() + momentDate.date(),
      "date-fns": () => getYear(date) + getMonth(date) + getDate(date),
    })
  );

  test(
    "set",
    compare(
      {
        yugajs: () => read(yugaDate).set("month", 1),
        dayjs: () => dayjsDate.month(0),
        luxon: () => luxonDate.set({ month: 1 }),
        // NOTE: moment is mutable, clone to match the immutable libraries.
        moment: () => momentDate.clone().month(0),
        "date-fns": () => setMonth(date, 0),
      },
      1000
    )
  );

  // NOTE: luxon is left out, it has no `clone` (its instances are immutable, there's nothing to
  // copy), and `set({})` would charge it for a whole `set`.
  test(
    "clone (×100)",
    batch({
      yugajs: () => read(yugaDate).clone(),
      dayjs: () => dayjsDate.clone(),
      moment: () => momentDate.clone(),
    })
  );

  test(
    "toISOString",
    compare(
      {
        yugajs: () => read(yugaDate).toISOString(),
        dayjs: () => dayjsDate.toISOString(),
        luxon: () => luxonDate.toUTC().toISO(),
        moment: () => momentDate.toISOString(),
        // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
        "date-fns": () => date.toISOString(),
      },
      1000
    )
  );

  // NOTE: yugajs caches the date of the last day it wrote, the case above always hits it. Two
  // instances a day apart miss it on every call.
  test(
    "toISOString on alternating days",
    (() => {
      const yugaDates = [yuga(date), yuga(later)];
      const dayjsDates = [dayjs(date), dayjs(later)];
      const luxonDates = [DateTime.fromJSDate(date), DateTime.fromJSDate(later)];
      const momentDates = [moment(date), moment(later)];
      const dates = [date, later];
      let index = 0;

      return compare({
        yugajs: () => yugaDates[(index ^= 1)]!.toISOString(),
        dayjs: () => dayjsDates[(index ^= 1)]!.toISOString(),
        luxon: () => luxonDates[(index ^= 1)]!.toUTC().toISO(),
        moment: () => momentDates[(index ^= 1)]!.toISOString(),
        "date-fns": () => dates[(index ^= 1)]!.toISOString(),
      });
    })()
  );

  const timestamp = +date;
  const yugaZoned = yuga.tz(date, zone);
  const dayjsZoned = dayjs(date).tz(zone);
  const luxonZoned = luxonDate.setZone(zone);
  const [yugaUTC, dayjsUTC, luxonUTC, momentUTC] = inUTC(dateInstances);
  const [yugaEnd, dayjsEnd, luxonEnd, momentEnd] = instances(monthEnd, (value) => yuga(value));
  const yugaInvalid = yuga(null);
  const dayjsInvalid = dayjs(null);
  const momentInvalid = moment.invalid();
  const dateFnsZoned = new TZDate(timestamp, zone);
  const dateFnsUTC = new TZDate(timestamp, "UTC");
  // NOTE: date-fns's invalid date is a native invalid `Date`.
  const dateFnsInvalid = new Date(Number.NaN);

  // NOTE: The first read of a field computes them all (yugajs is lazy, the others eager).
  test(
    "get cold",
    compare({
      yugajs: () => yuga(timestamp).hour,
      dayjs: () => dayjs(timestamp).hour(),
      luxon: () => DateTime.fromMillis(timestamp).hour,
      moment: () => moment(timestamp).hour(),
      "date-fns": () => getHours(timestamp),
    })
  );

  test(
    "get cold in a time zone",
    compare({
      yugajs: () => yuga.tz(timestamp, zone).hour,
      dayjs: () => dayjs(timestamp).tz(zone).hour(),
      luxon: () => DateTime.fromMillis(timestamp, { zone }).hour,
      "date-fns": () => getHours(new TZDate(timestamp, zone)),
    })
  );

  test(
    "get in UTC (×100)",
    batch({
      yugajs: () => yugaUTC.hour + yugaUTC.day,
      dayjs: () => dayjsUTC.hour() + dayjsUTC.date(),
      luxon: () => luxonUTC.hour + luxonUTC.day,
      moment: () => momentUTC.hour() + momentUTC.date(),
      "date-fns": () => getHours(dateFnsUTC) + getDate(dateFnsUTC),
    })
  );

  test(
    "get in a time zone (×100)",
    batch({
      yugajs: () => yugaZoned.hour + yugaZoned.day,
      dayjs: () => dayjsZoned.hour() + dayjsZoned.date(),
      luxon: () => luxonZoned.hour + luxonZoned.day,
      "date-fns": () => getHours(dateFnsZoned) + getDate(dateFnsZoned),
    })
  );

  test(
    "get with a unit (×100)",
    batch({
      yugajs: () => read(yugaDate).get("hours"),
      dayjs: () => dayjsDate.get("hour"),
      luxon: () => luxonDate.get("hour"),
      moment: () => momentDate.get("hours"),
    })
  );

  // NOTE: A new instance for each read, the week is not cached on the instance (a cold read).
  test(
    "week of a new instance (×100)",
    batch({
      yugajs: () => yuga(date).weekOfYear,
      dayjs: () => dayjs(date).isoWeek(),
      luxon: () => DateTime.fromJSDate(date).weekNumber,
      moment: () => moment(date).isoWeek(),
      "date-fns": () => getISOWeek(date),
    })
  );

  test(
    "week and quarter (×100)",
    batch({
      yugajs: () => read(yugaDate).weekOfYear + read(yugaDate).quarter,
      dayjs: () => dayjsDate.isoWeek() + dayjsDate.quarter(),
      luxon: () => luxonDate.weekNumber + luxonDate.quarter,
      moment: () => momentDate.isoWeek() + momentDate.quarter(),
      "date-fns": () => getISOWeek(date) + getQuarter(date),
    })
  );

  test(
    "set the hour",
    compare({
      yugajs: () => read(yugaDate).set("hour", 5),
      dayjs: () => dayjsDate.hour(5),
      luxon: () => luxonDate.set({ hour: 5 }),
      moment: () => momentDate.clone().hour(5),
      "date-fns": () => setHours(date, 5),
    })
  );

  // NOTE: date-fns's `setYear` doesn't clamp the day (February 29th, 2024 becomes March 1st, 2023),
  // it's left out.
  test(
    "set the year at the end of February",
    compare({
      yugajs: () => read(yugaEnd).set("month", 2).set("year", 2023),
      dayjs: () => dayjsEnd.month(1).year(2023),
      luxon: () => luxonEnd.set({ month: 2 }).set({ year: 2023 }),
      moment: () => momentEnd.clone().month(1).year(2023),
    })
  );

  test(
    "set with a unit",
    compare({
      yugajs: () => read(yugaDate).set("day", 1),
      dayjs: () => dayjsDate.set("date", 1),
      luxon: () => luxonDate.set({ day: 1 }),
      moment: () => momentDate.clone().set("date", 1),
      // NOTE: date-fns's `set` takes an object of fields, the same as luxon's.
      "date-fns": () => set(date, { date: 1 }),
    })
  );

  test(
    "set in UTC",
    compare({
      yugajs: () => yugaUTC.set("month", 1),
      dayjs: () => dayjsUTC.month(0),
      luxon: () => luxonUTC.set({ month: 1 }),
      moment: () => momentUTC.clone().month(0),
      "date-fns": () => setMonth(dateFnsUTC, 0),
    })
  );

  test(
    "set in a time zone",
    compare({
      yugajs: () => yugaZoned.set("month", 1),
      dayjs: () => dayjsZoned.month(0),
      luxon: () => luxonZoned.set({ month: 1 }),
      "date-fns": () => setMonth(dateFnsZoned, 0),
    })
  );

  test(
    "set the hour across a DST change",
    (() => {
      // NOTE: 01:50 on the day Berlin springs forward, 02:50 is skipped (03:50 +02:00): the new wall
      // clock is in another offset window, it's resolved with the offsets around the transition.
      const yugaTransition = yuga.tz("2024-03-31 01:50", zone);
      const luxonTransition = DateTime.fromISO("2024-03-31T01:50", { zone });
      const temporalTransition = yugaTransition.toTemporal();

      return compare({
        yugajs: () => yugaTransition.set("hour", 2),
        luxon: () => luxonTransition.set({ hour: 2 }),
        temporal: () => temporalTransition.with({ hour: 2 }),
      });
    })()
  );

  test(
    "set the week",
    compare({
      yugajs: () => read(yugaDate).set("weekOfYear", 2),
      dayjs: () => dayjsDate.isoWeek(2),
      luxon: () => luxonDate.set({ weekNumber: 2 }),
      moment: () => momentDate.clone().isoWeek(2),
      "date-fns": () => setISOWeek(date, 2),
    })
  );

  test(
    "set invalid (×100)",
    batch({
      yugajs: () => yugaInvalid.set("month", 1),
      dayjs: () => dayjsInvalid.month(0),
      moment: () => momentInvalid.clone().month(0),
      "date-fns": () => setMonth(dateFnsInvalid, 0),
    })
  );

  test(
    "isValid (×100)",
    batch({
      yugajs: () => yugaDate.isValid(),
      dayjs: () => dayjsDate.isValid(),
      luxon: () => luxonDate.isValid,
      moment: () => momentDate.isValid(),
      "date-fns": () => isValid(date),
    })
  );

  test(
    "daysInMonth (×100)",
    batch({
      yugajs: () => read(yugaDate).daysInMonth,
      dayjs: () => dayjsDate.daysInMonth(),
      luxon: () => luxonDate.daysInMonth,
      moment: () => momentDate.daysInMonth(),
      "date-fns": () => getDaysInMonth(date),
    })
  );

  test(
    "utcOffset (×100)",
    batch({
      yugajs: () => read(yugaDate).offset,
      dayjs: () => dayjsDate.utcOffset(),
      luxon: () => luxonDate.offset,
      moment: () => momentDate.utcOffset(),
      // NOTE: date-fns has no function for this, a `Date` has its own (a `TZDate`'s is its zone's).
      "date-fns": () => -date.getTimezoneOffset(),
    })
  );

  test(
    "utcOffset in a time zone (×100)",
    batch({
      yugajs: () => yugaZoned.offset,
      dayjs: () => dayjsZoned.utcOffset(),
      luxon: () => luxonZoned.offset,
      "date-fns": () => -dateFnsZoned.getTimezoneOffset(),
    })
  );

  // NOTE: Every unit on its own, read and set (Day.js's `week()` is the locale week, its
  // `isoWeek()` is the equivalent of yugajs's `weekOfYear`). yugajs's month counts from 1, it takes
  // one more than Day.js's to set the same month, its `dayOfWeek` 2 is Tuesday as theirs is.
  const accessors = [
    [
      "millisecond",
      "millisecond",
      "millisecond",
      "millisecond",
      5,
      getMilliseconds,
      setMilliseconds,
    ],
    ["second", "second", "second", "second", 5, getSeconds, setSeconds],
    ["minute", "minute", "minute", "minute", 5, getMinutes, setMinutes],
    ["hour", "hour", "hour", "hour", 5, getHours, setHours],
    ["day", "dayOfWeek", "day", "weekday", 2, getDay, setDay],
    ["week", "weekOfYear", "isoWeek", "weekNumber", 2, getISOWeek, setISOWeek],
    ["date", "day", "date", "day", 5, getDate, setDate],
    ["month", "month", "month", "month", 5, getMonth, setMonth],
    ["quarter", "quarter", "quarter", "quarter", 3, getQuarter, setQuarter],
    ["year", "year", "year", "year", 2020, getYear, setYear],
  ] as const;

  // NOTE: Each case is compiled on its own (see `compile`), closures of the loop would share their
  // feedback and slow each other down.
  for (const [name, field, other, luxonName, value, get, setter] of accessors) {
    test(
      `${name}() (×100)`,
      batch({
        yugajs: compile(`$.${field}`, yugaDate),
        dayjs: compile(`$.${other}()`, dayjsDate),
        luxon: compile(`$.${luxonName}`, luxonDate),
        moment: compile(`$.${other}()`, momentDate),
        "date-fns": compile("$.get($.date)", { get, date }),
      })
    );

    test(
      `${name}(${value})`,
      compare(
        {
          yugajs: compile(`$.set("${field}", ${field === "month" ? value + 1 : value})`, yugaDate),
          dayjs: compile(`$.${other}(${value})`, dayjsDate),
          // NOTE: Luxon's weekday is 1 (Monday) to 7, the same day for 2 (Tuesday). Its month is
          // 1-indexed, it sets the same month as the others. Its `set` ignores `quarter`, it moves
          // the month within the quarter the same as the others.
          luxon: compile(
            luxonName === "quarter"
              ? `$.set({ month: ${(value - 1) * 3 + 1} + (($.month - 1) % 3) })`
              : `$.set({ ${luxonName}: ${luxonName === "month" ? value + 1 : value} })`,
            luxonDate
          ),
          moment: compile(`$.clone().${other}(${value})`, momentDate),
          "date-fns": compile(`$.set($.date, ${value})`, { set: setter, date }),
        },
        25
      )
    );
  }

  // NOTE: Milliseconds (absolute), dates and months (wall clock) in UTC and another time zone, the
  // system's is above.
  for (const [zoneName, yugaValue, dayjsValue, luxonValue, momentValue, dateFnsValue] of [
    ["UTC", yugaUTC, dayjsUTC, luxonUTC, momentUTC, dateFnsUTC],
    ["a time zone", yugaZoned, dayjsZoned, luxonZoned, undefined, dateFnsZoned],
  ] as const) {
    for (const [name, field, get, setter] of [
      // NOTE: `field` is yugajs's and luxon's name.
      ["millisecond", "millisecond", getMilliseconds, setMilliseconds],
      ["date", "day", getDate, setDate],
      ["month", "month", getMonth, setMonth],
    ] as const) {
      test(
        `${name}() in ${zoneName} (×100)`,
        batch({
          yugajs: compile(`$.${field}`, yugaValue),
          dayjs: compile(`$.${name}()`, dayjsValue),
          luxon: compile(`$.${field}`, luxonValue),
          ...(momentValue && { moment: compile(`$.${name}()`, momentValue) }),
          "date-fns": compile("$.get($.date)", { get, date: dateFnsValue }),
        })
      );

      test(
        `${name}(1) in ${zoneName}`,
        compare(
          {
            yugajs: compile(`$.set("${field}", ${name === "month" ? 2 : 1})`, yugaValue),
            dayjs: compile(`$.${name}(1)`, dayjsValue),
            // NOTE: Luxon's month is 1-indexed, it sets the same month as the others.
            luxon: compile(`$.set({ ${field}: ${name === "month" ? 2 : 1} })`, luxonValue),
            ...(momentValue && { moment: compile(`$.clone().${name}(1)`, momentValue) }),
            "date-fns": compile("$.set($.date, 1)", { set: setter, date: dateFnsValue }),
          },
          25
        )
      );
    }
  }

  test(
    "date(32) (overflow)",
    compare(
      {
        yugajs: () => read(yugaDate).set("day", 32),
        dayjs: () => dayjsDate.date(32),
        moment: () => momentDate.clone().date(32),
        "date-fns": () => setDate(date, 32),
      },
      25
    )
  );

  test(
    "hour(25) (overflow)",
    compare(
      {
        yugajs: () => read(yugaDate).set("hour", 25),
        dayjs: () => dayjsDate.hour(25),
        moment: () => momentDate.clone().hour(25),
        "date-fns": () => setHours(date, 25),
      },
      25
    )
  );

  test(
    "month(1) on January 31st (clamp)",
    compare(
      {
        yugajs: () => read(yugaEnd).set("month", 2),
        dayjs: () => dayjsEnd.month(1),
        luxon: () => luxonEnd.set({ month: 2 }),
        moment: () => momentEnd.clone().month(1),
        "date-fns": () => setMonth(monthEnd, 1),
      },
      25
    )
  );

  // NOTE: Units are short (`D` and `M` are case-sensitive), long, plural or capitalized.
  for (const unit of ["h", "hour", "hours", "Hour", "M"] as const) {
    test(
      `get("${unit}") (×100)`,
      batch({
        yugajs: compile(`$.get("${unit}")`, yugaDate),
        dayjs: compile(`$.get("${unit}")`, dayjsDate),
        moment: compile(`$.get("${unit}")`, momentDate),
      })
    );

    test(
      `set("${unit}", 1)`,
      compare(
        {
          // NOTE: yugajs's month counts from 1, 2 is the month the others set.
          yugajs: compile(`$.set("${unit}", ${unit === "M" ? 2 : 1})`, yugaDate),
          dayjs: compile(`$.set("${unit}", 1)`, dayjsDate),
          moment: compile(`$.clone().set("${unit}", 1)`, momentDate),
        },
        25
      )
    );
  }
});
