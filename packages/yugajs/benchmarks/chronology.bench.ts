import { bounds } from "yugajs/addons/bounds";
import { format } from "yugajs/addons/format";
import jalaliday from "jalali-plugin-dayjs";
import { describe, test } from "vitest";
import { chronology } from "yugajs/addons/chronology";
import { compare, fixtures, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base, dayjs } = libraries;
const { date, zone } = fixtures;

// NOTE: yugajs's `chronology` extension against Temporal's `withCalendar` (the same results)
// and the Persian plugin of Day.js (it has the tables of one calendar). Each library does the same
// work in a row: the first creates the date, the others start from dates created beforehand.
// The extension computes the Persian and Hebrew calendars (others, such as the Chinese, are
// Temporal's), an ISO instance only pays a check of its chronology (`$k`, the last one read is
// cached) when the extension is installed: the ISO benchmarks below (same as `display` and
// `manipulate` without it) don't move.
const yuga = valid(base.with(chronology, bounds, format));
dayjs.extend(jalaliday);

describe("Calendar systems", () => {
  const persian = yuga(date).chronology("persian");
  const persianZoned = yuga.tz(date, zone).chronology("persian");
  const hebrew = yuga(date).chronology("hebrew");
  const jalali = (<ReturnType<typeof dayjs> & { calendar(id: string): ReturnType<typeof dayjs> }>(
    dayjs(date)
  )).calendar("jalali");
  const temporal = persian.toTemporal()!.withCalendar("persian");
  const temporalZoned = persianZoned.toTemporal()!.withCalendar("persian");
  const temporalHebrew = hebrew.toTemporal()!.withCalendar("hebrew");
  const systemZone = Temporal.Now.timeZoneId();
  const iso = yuga(date);

  test(
    "the year of a Persian date, creating the date",
    compare({
      yugajs: () => yuga(date).chronology("persian").year,
      dayjs: () =>
        (<ReturnType<typeof dayjs> & { calendar(id: string): ReturnType<typeof dayjs> }>dayjs(date))
          .calendar("jalali")
          .year(),
      temporal: () =>
        Temporal.Instant.fromEpochMilliseconds(date.getTime())
          .toZonedDateTimeISO(systemZone)
          .withCalendar("persian").year,
    })
  );

  test(
    "the month of a Persian date, fields cached",
    compare({
      yugajs: () => persian.month - 1,
      dayjs: () => jalali.month(),
      temporal: () => temporal.month - 1,
    })
  );

  test(
    "add a month to a Persian date",
    compare({
      yugajs: () => persian.add(1, "month"),
      dayjs: () => jalali.add(1, "month"),
      temporal: () => temporal.add({ months: 1 }),
    })
  );

  test(
    "the start of a Persian month in a time zone",
    compare({
      yugajs: () => persianZoned.startOf("month"),
      temporal: () => temporalZoned.with({ day: 1 }).startOfDay(),
    })
  );

  test(
    "format a Persian date",
    compare({
      yugajs: () => persian.format("YYYY/MM/DD MMMM"),
      dayjs: () => jalali.format("YYYY/MM/DD MMMM"),
    })
  );

  test(
    "add a month to a Hebrew date",
    compare({
      yugajs: () => hebrew.add(1, "month"),
      temporal: () => temporalHebrew.add({ months: 1 }),
    })
  );

  test(
    "ISO: the year, add a month and the start of a month, with the extension installed",
    compare({
      yugajs: () => iso.add(1, "month").startOf("month").year,
    })
  );
});
