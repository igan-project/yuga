import customParseFormat from "dayjs/plugin/customParseFormat.js";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { customParseFormat as yugaCustomParseFormat } from "yugajs/extension/custom-parse-format";
import { describe, test } from "vitest";
import { plainDateSupport } from "yugajs/extension/plain-date-support";
import { batch, compare, dateFns, fixtures, libraries, settle } from "./libraries.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const { TZDate, fr, fromUnixTime, parse, parseISO, toDate, tz } = dateFns;
const { date, iso, zone } = fixtures;

for (const plugin of [customParseFormat, utc, timezone]) dayjs.extend(plugin);
// NOTE: The same as Day.js, yugajs reads formats with its `custom-parse-format` extension.
yuga.extend(yugaCustomParseFormat);

describe("Parsing", () => {
  test("now", async ({ bench }) => {
    await bench.compare(
      bench("yugajs", () => settle(yuga())),
      bench("dayjs", () => settle(dayjs())),
      bench("luxon", () => settle(DateTime.now())),
      bench("moment", () => settle(moment())),
      // NOTE: date-fns has no function for this, its dates are native `Date`s.
      bench("date-fns", () => settle(new Date()))
    );
  });

  test(
    "Date (×100)",
    batch({
      yugajs: () => yuga(date),
      dayjs: () => dayjs(date),
      luxon: () => DateTime.fromJSDate(date),
      moment: () => moment(date),
      // NOTE: `toDate` copies a `Date`.
      "date-fns": () => toDate(date),
    })
  );

  const timestamp = +date;

  test(
    "timestamp (×100)",
    batch({
      yugajs: () => yuga(timestamp),
      dayjs: () => dayjs(timestamp),
      luxon: () => DateTime.fromMillis(timestamp),
      moment: () => moment(timestamp),
      "date-fns": () => toDate(timestamp),
    })
  );

  test("ISO 8601 string", async ({ bench }) => {
    await bench.compare(
      bench("yugajs", () => settle(yuga(iso))),
      bench("dayjs", () => settle(dayjs(iso))),
      bench("luxon", () => settle(DateTime.fromISO(iso))),
      bench("moment", () => settle(moment(iso))),
      bench("date-fns", () => settle(parseISO(iso)))
    );
  });

  test("custom format", async ({ bench }) => {
    const value = "2024-05-15 03:15 PM";

    await bench.compare(
      bench("yugajs", () => settle(yuga(value, "YYYY-MM-DD hh:mm A"))),
      bench("dayjs", () => settle(dayjs(value, "YYYY-MM-DD hh:mm A"))),
      bench("luxon", () => settle(DateTime.fromFormat(value, "yyyy-MM-dd hh:mm a"))),
      bench("moment", () => settle(moment(value, "YYYY-MM-DD hh:mm A"))),
      // NOTE: date-fns takes the fields missing from the string from a reference date (none here).
      bench("date-fns", () => settle(parse(value, "yyyy-MM-dd hh:mm a", date)))
    );
  });

  const offset = "2024-05-15T12:20:30.000+02:00";
  const local = "2024-05-15 10:20:30";
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30+02:00[Europe/Berlin]");
  // NOTE: date-fns's `in` option, the time zone its functions return and read dates in.
  const inUTC = tz("UTC");
  const inZone = tz(zone);

  test(
    "ISO 8601 string in UTC",
    compare({
      yugajs: () => yuga(iso, { utc: true }),
      dayjs: () => dayjs.utc(iso),
      luxon: () => DateTime.fromISO(iso, { zone: "utc" }),
      moment: () => moment.utc(iso),
      "date-fns": () => parseISO(iso, { in: inUTC }),
    })
  );

  test(
    "offset string",
    compare({
      yugajs: () => yuga(offset),
      dayjs: () => dayjs(offset),
      luxon: () => DateTime.fromISO(offset),
      moment: () => moment(offset),
      "date-fns": () => parseISO(offset),
    })
  );

  test(
    "local string",
    compare({
      yugajs: () => yuga(local),
      dayjs: () => dayjs(local),
      luxon: () => DateTime.fromSQL(local),
      moment: () => moment(local),
      "date-fns": () => parseISO(local),
    })
  );

  test(
    "local string in a time zone",
    compare({
      yugajs: () => yuga.tz(local, zone),
      dayjs: () => dayjs.tz(local, zone),
      luxon: () => DateTime.fromSQL(local, { zone }),
      "date-fns": () => parseISO(local, { in: inZone }),
    })
  );

  test(
    "invalid string",
    compare({
      yugajs: () => yuga("not a date"),
      dayjs: () => dayjs("not a date"),
      luxon: () => DateTime.fromISO("not a date"),
      "date-fns": () => parseISO("not a date"),
    })
  );

  const yugaDate = yuga(date);
  const dayjsDate = dayjs(date);
  const momentDate = moment(date);

  // NOTE: luxon is left out, its instances are immutable and there's no copy to make, rebuilding
  // one out of its epoch and zone would charge it for work its users don't do.
  test(
    "instance",
    compare({
      yugajs: () => yuga(yugaDate),
      dayjs: () => dayjs(dayjsDate),
      moment: () => moment(momentDate),
    })
  );

  test(
    "null (invalid) (×100)",
    batch({
      yugajs: () => yuga(null),
      dayjs: () => dayjs(null),
      luxon: () => DateTime.invalid("null"),
      moment: () => moment.invalid(),
    })
  );

  test(
    "unix seconds (×100)",
    batch({
      yugajs: () => yuga.unix(1715767230),
      dayjs: () => dayjs.unix(1715767230),
      luxon: () => DateTime.fromSeconds(1715767230),
      moment: () => moment.unix(1715767230),
      "date-fns": () => fromUnixTime(1715767230),
    })
  );

  test(
    "Temporal.ZonedDateTime",
    compare({
      yugajs: () => yuga(zoned),
      luxon: () => DateTime.fromMillis(zoned.epochMilliseconds, { zone: zoned.timeZoneId }),
      "date-fns": () => new TZDate(zoned.epochMilliseconds, zoned.timeZoneId),
    })
  );

  // NOTE: Since #128 Temporal plain dates are read by an extension, without it they are invalid.
  yuga.extend(plainDateSupport);

  const plainDate = Temporal.PlainDate.from("2024-05-15");

  test(
    "Temporal.PlainDate",
    compare({
      yugajs: () => yuga(plainDate),
      luxon: () => DateTime.fromObject({ year: 2024, month: 5, day: 15 }),
    })
  );

  // NOTE: Three names of the locale (the weekday, the month and the meridiem).
  test(
    "parse a format of names in a locale",
    compare({
      yugajs: () => yuga("mercredi 15 mai 2024 10:20 PM", "dddd D MMMM YYYY hh:mm A", "fr"),
    })
  );

  test(
    "custom format with month names",
    compare({
      yugajs: () => yuga("15 May 2024", "D MMM YYYY"),
      dayjs: () => dayjs("15 May 2024", "D MMM YYYY"),
      luxon: () => DateTime.fromFormat("15 May 2024", "d MMM yyyy"),
      moment: () => moment("15 May 2024", "D MMM YYYY"),
      "date-fns": () => parse("15 May 2024", "d MMM yyyy", date),
    })
  );

  test(
    "custom format with an offset",
    compare({
      yugajs: () => yuga(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      dayjs: () => dayjs(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      luxon: () => DateTime.fromFormat(offset, "yyyy-MM-dd'T'HH:mm:ss.SSSZZ"),
      moment: () => moment(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      "date-fns": () => parse(offset, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX", date),
    })
  );

  test(
    "custom format in a locale (fr)",
    compare({
      yugajs: () => yuga("15 mai 2024", "D MMMM YYYY", "fr"),
      dayjs: () => dayjs("15 mai 2024", "D MMMM YYYY", "fr"),
      luxon: () => DateTime.fromFormat("15 mai 2024", "d MMMM yyyy", { locale: "fr" }),
      moment: () => moment("15 mai 2024", "D MMMM YYYY", "fr"),
      "date-fns": () => parse("15 mai 2024", "d MMMM yyyy", date, { locale: fr }),
    })
  );

  test(
    "custom format with missing fields",
    compare({
      yugajs: () => yuga("10:20", "HH:mm"),
      dayjs: () => dayjs("10:20", "HH:mm"),
      luxon: () => DateTime.fromFormat("10:20", "HH:mm"),
      moment: () => moment("10:20", "HH:mm"),
      // NOTE: The others take the missing date from today.
      "date-fns": () => parse("10:20", "HH:mm", new Date()),
    })
  );
});
