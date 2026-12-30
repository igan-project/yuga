import { diff } from "yugajs/addons/diff";
import { preciseDiff } from "yugajs/addons/precise-diff";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, instances, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base, DateTime, dayjs, moment } = libraries;
const yuga = valid(base.with(diff, preciseDiff));
const {
  TZDate,
  differenceInDays,
  differenceInHours,
  differenceInMilliseconds,
  differenceInMonths,
  differenceInWeeks,
  differenceInYears,
  parseISO,
} = dateFns;
const { date, monthEnd, zone } = fixtures;

for (const plugin of [utc, timezone]) dayjs.extend(plugin);

describe("Diff", () => {
  // NOTE: `instances` builds yugajs from the factory without the `diff` addon, these two come from `yuga`.
  const [, dayjsDate, luxonDate, momentDate] = instances(date);
  const [, dayjsEnd, luxonEnd, momentEnd] = instances(monthEnd);
  const yugaDate = yuga(date);
  const yugaEnd = yuga(monthEnd);

  test(
    "milliseconds (×100)",
    batch({
      yugajs: () => yugaDate.diff(yugaEnd),
      dayjs: () => dayjsDate.diff(dayjsEnd),
      luxon: () => luxonDate.diff(luxonEnd).milliseconds,
      moment: () => momentDate.diff(momentEnd),
      "date-fns": () => differenceInMilliseconds(date, monthEnd),
    })
  );

  for (const [unit, luxonUnit, differenceIn] of [
    ["h", "hours", differenceInHours],
    ["d", "days", differenceInDays],
    ["w", "weeks", differenceInWeeks],
    ["M", "months", differenceInMonths],
    ["y", "years", differenceInYears],
  ] as const) {
    test(
      `in ${unit}`,
      compare({
        yugajs: () => yugaDate.diff(yugaEnd, unit),
        dayjs: () => dayjsDate.diff(dayjsEnd, unit),
        luxon: () => Math.trunc(luxonDate.diff(luxonEnd, luxonUnit).get(luxonUnit)),
        moment: () => momentDate.diff(momentEnd, unit),
        "date-fns": () => differenceIn(date, monthEnd),
      })
    );
  }

  test(
    "months with the fraction",
    compare({
      yugajs: () => yugaDate.diff(yugaEnd, "M", true),
      dayjs: () => dayjsDate.diff(dayjsEnd, "M", true),
      luxon: () => luxonDate.diff(luxonEnd, "months").months,
      moment: () => momentDate.diff(momentEnd, "M", true),
    })
  );

  test(
    "exact months (Temporal)",
    compare({
      yugajs: () => yugaDate.diff(yugaEnd, "M", { exact: true, float: true }),
      luxon: () => luxonDate.diff(luxonEnd, "months").months,
    })
  );

  test(
    "days from a string",
    compare({
      yugajs: () => yugaDate.diff("2024-01-31 10:20", "d"),
      dayjs: () => dayjsDate.diff("2024-01-31 10:20", "d"),
      luxon: () => luxonDate.diff(DateTime.fromSQL("2024-01-31 10:20"), "days").days,
      moment: () => momentDate.diff("2024-01-31 10:20", "d"),
      "date-fns": () => differenceInDays(date, parseISO("2024-01-31 10:20")),
    })
  );

  test(
    "days in a time zone",
    (() => {
      const yugaZoned = yuga.tz(date, zone);
      const yugaZonedEnd = yuga.tz(monthEnd, zone);
      const dayjsZoned = dayjs(date).tz(zone);
      const dayjsZonedEnd = dayjs(monthEnd).tz(zone);
      const luxonZoned = luxonDate.setZone(zone);
      const luxonZonedEnd = luxonEnd.setZone(zone);
      const dateFnsZoned = new TZDate(+date, zone);
      const dateFnsZonedEnd = new TZDate(+monthEnd, zone);

      return compare({
        yugajs: () => yugaZoned.diff(yugaZonedEnd, "d"),
        dayjs: () => dayjsZoned.diff(dayjsZonedEnd, "d"),
        luxon: () => luxonZoned.diff(luxonZonedEnd, "days").days,
        "date-fns": () => differenceInDays(dateFnsZoned, dateFnsZonedEnd),
      });
    })()
  );

  test(
    "months across time zones",
    (() => {
      const yugaZoned = yuga.tz(monthEnd, zone);
      const dayjsZoned = dayjs(monthEnd).tz(zone);
      const luxonZoned = luxonEnd.setZone(zone);
      const dateFnsZoned = new TZDate(+monthEnd, zone);

      return compare({
        yugajs: () => yugaDate.diff(yugaZoned, "M"),
        dayjs: () => dayjsDate.diff(dayjsZoned, "M"),
        luxon: () => luxonDate.diff(luxonZoned, "months").months,
        // NOTE: date-fns reads both dates in the time zone of the first (the system's here).
        "date-fns": () => differenceInMonths(date, dateFnsZoned),
      });
    })()
  );

  test(
    "invalid (×100)",
    (() => {
      const yugaInvalid = yuga(null);
      const dayjsInvalid = dayjs(null);
      const momentInvalid = moment.invalid();
      // NOTE: date-fns's invalid date is a native invalid `Date`.
      const dateFnsInvalid = new Date(Number.NaN);

      return batch({
        yugajs: () => yugaDate.diff(yugaInvalid, "d"),
        dayjs: () => dayjsDate.diff(dayjsInvalid, "d"),
        moment: () => momentDate.diff(momentInvalid, "d"),
        "date-fns": () => differenceInDays(date, dateFnsInvalid),
      });
    })()
  );
});
