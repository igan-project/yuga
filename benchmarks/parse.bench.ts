import customParseFormat from "dayjs/plugin/customParseFormat.js";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { customParseFormat as yugaCustomParseFormat } from "yugajs/extension/custom-parse-format";
import { describe, test } from "vitest";
import { plainDateSupport } from "yugajs/extension/plain-date-support";
import { batch, compare, dateFns, fixtures, libraries, settle } from "./libraries.js";
import { jsJoda } from "./js-joda.js";

const { yuga, DateTime, dayjs, moment } = libraries;
// NOTE: Bound once, the import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const read = settle;
const { TZDate, fr, fromUnixTime, parse, parseISO, toDate, tz } = dateFns;
const { date, iso, zone } = fixtures;
const {
  DateTimeFormatter,
  Instant,
  LocalDate,
  LocalDateTime,
  LocalTime,
  Locale,
  OffsetDateTime,
  ZoneId,
  ZonedDateTime,
} = jsJoda;
const { SYSTEM } = ZoneId;
// NOTE: js-joda's formatters, built once (see `jsJoda`). Names need a locale.
const ofPattern = (pattern: string, locale = Locale.US) =>
  DateTimeFormatter.ofPattern(pattern).withLocale(locale);

for (const plugin of [customParseFormat, utc, timezone]) dayjs.extend(plugin);
// NOTE: The same as Day.js, yugajs reads formats with its `custom-parse-format` extension.
yuga.extend(yugaCustomParseFormat);

describe("Parsing", () => {
  test("now", async ({ bench }) => {
    await bench.compare(
      bench("yugajs", () => read(yuga())),
      bench("dayjs", () => read(dayjs())),
      bench("luxon", () => read(DateTime.now())),
      bench("moment", () => read(moment())),
      // NOTE: date-fns has no function for this, its dates are native `Date`s.
      bench("date-fns", () => read(new Date())),
      bench("js-joda", () => read(ZonedDateTime.now()))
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
      "js-joda": () => ZonedDateTime.ofInstant(Instant.ofEpochMilli(date.getTime()), SYSTEM),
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
      "js-joda": () => ZonedDateTime.ofInstant(Instant.ofEpochMilli(timestamp), SYSTEM),
    })
  );

  test("ISO 8601 string", async ({ bench }) => {
    await bench.compare(
      bench("yugajs", () => read(yuga(iso))),
      bench("dayjs", () => read(dayjs(iso))),
      bench("luxon", () => read(DateTime.fromISO(iso))),
      bench("moment", () => read(moment(iso))),
      bench("date-fns", () => read(parseISO(iso))),
      bench("js-joda", () => read(Instant.parse(iso).atZone(SYSTEM)))
    );
  });

  test("custom format", async ({ bench }) => {
    const value = "2024-05-15 03:15 PM";
    const formatter = ofPattern("yyyy-MM-dd hh:mm a");

    await bench.compare(
      bench("yugajs", () => read(yuga(value, "YYYY-MM-DD hh:mm A"))),
      bench("dayjs", () => read(dayjs(value, "YYYY-MM-DD hh:mm A"))),
      bench("luxon", () => read(DateTime.fromFormat(value, "yyyy-MM-dd hh:mm a"))),
      bench("moment", () => read(moment(value, "YYYY-MM-DD hh:mm A"))),
      // NOTE: date-fns takes the fields missing from the string from a reference date (none here).
      bench("date-fns", () => read(parse(value, "yyyy-MM-dd hh:mm a", date))),
      bench("js-joda", () => read(LocalDateTime.parse(value, formatter).atZone(SYSTEM)))
    );
  });

  const offset = "2024-05-15T12:20:30.000+02:00";
  const local = "2024-05-15 10:20:30";
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30+02:00[Europe/Berlin]");
  // NOTE: date-fns's `in` option, the time zone its functions return and read dates in.
  const inUTC = tz("UTC");
  const inZone = tz(zone);
  const zoneId = ZoneId.of(zone);
  const localFormatter = ofPattern("yyyy-MM-dd HH:mm:ss");

  test(
    "ISO 8601 string in UTC",
    compare({
      yugajs: () => yuga(iso, { utc: true }),
      dayjs: () => dayjs.utc(iso),
      luxon: () => DateTime.fromISO(iso, { zone: "utc" }),
      moment: () => moment.utc(iso),
      "date-fns": () => parseISO(iso, { in: inUTC }),
      "js-joda": () => ZonedDateTime.parse(iso),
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
      "js-joda": () => OffsetDateTime.parse(offset).atZoneSameInstant(SYSTEM),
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
      "js-joda": () => LocalDateTime.parse(local, localFormatter).atZone(SYSTEM),
    })
  );

  test(
    "local string in a time zone",
    compare({
      yugajs: () => yuga.tz(local, zone),
      dayjs: () => dayjs.tz(local, zone),
      luxon: () => DateTime.fromSQL(local, { zone }),
      "date-fns": () => parseISO(local, { in: inZone }),
      "js-joda": () => LocalDateTime.parse(local, localFormatter).atZone(zoneId),
    })
  );

  // NOTE: js-joda is left out, it throws on an invalid string and has no invalid instance.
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

  // NOTE: luxon and js-joda are left out, their instances are immutable and there's no copy to make,
  // rebuilding one out of its epoch and zone would charge it for work its users don't do.
  test(
    "instance",
    compare({
      yugajs: () => yuga(yugaDate),
      dayjs: () => dayjs(dayjsDate),
      moment: () => moment(momentDate),
    })
  );

  // NOTE: js-joda is left out, it has no invalid instance.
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
      "js-joda": () => Instant.ofEpochSecond(1715767230).atZone(SYSTEM),
    })
  );

  test(
    "Temporal.ZonedDateTime",
    compare({
      yugajs: () => yuga(zoned),
      luxon: () => DateTime.fromMillis(zoned.epochMilliseconds, { zone: zoned.timeZoneId }),
      "date-fns": () => new TZDate(zoned.epochMilliseconds, zoned.timeZoneId),
      "js-joda": () =>
        ZonedDateTime.ofInstant(
          Instant.ofEpochMilli(zoned.epochMilliseconds),
          ZoneId.of(zoned.timeZoneId)
        ),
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
      // NOTE: The start of the day in the system's time zone, the date-time the others build.
      "js-joda": () =>
        LocalDate.of(plainDate.year, plainDate.month, plainDate.day).atStartOfDay(SYSTEM),
    })
  );

  // NOTE: Three names of the locale (the weekday, the month and the meridiem).
  test(
    "parse a format of names in a locale",
    (() => {
      const formatter = ofPattern("EEEE d MMMM yyyy hh:mm a", Locale.FRENCH);

      return compare({
        yugajs: () => yuga("mercredi 15 mai 2024 10:20 PM", "dddd D MMMM YYYY hh:mm A", "fr"),
        "js-joda": () =>
          LocalDateTime.parse("mercredi 15 mai 2024 10:20 PM", formatter).atZone(SYSTEM),
      });
    })()
  );

  const monthNameFormatter = ofPattern("d MMM yyyy");

  test(
    "custom format with month names",
    compare({
      yugajs: () => yuga("15 May 2024", "D MMM YYYY"),
      dayjs: () => dayjs("15 May 2024", "D MMM YYYY"),
      luxon: () => DateTime.fromFormat("15 May 2024", "d MMM yyyy"),
      moment: () => moment("15 May 2024", "D MMM YYYY"),
      "date-fns": () => parse("15 May 2024", "d MMM yyyy", date),
      "js-joda": () => LocalDate.parse("15 May 2024", monthNameFormatter).atStartOfDay(SYSTEM),
    })
  );

  const offsetFormatter = ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSXXX");

  test(
    "custom format with an offset",
    compare({
      yugajs: () => yuga(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      dayjs: () => dayjs(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      luxon: () => DateTime.fromFormat(offset, "yyyy-MM-dd'T'HH:mm:ss.SSSZZ"),
      moment: () => moment(offset, "YYYY-MM-DDTHH:mm:ss.SSSZ"),
      "date-fns": () => parse(offset, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX", date),
      "js-joda": () => OffsetDateTime.parse(offset, offsetFormatter).atZoneSameInstant(SYSTEM),
    })
  );

  const frenchFormatter = ofPattern("d MMMM yyyy", Locale.FRENCH);

  test(
    "custom format in a locale (fr)",
    compare({
      yugajs: () => yuga("15 mai 2024", "D MMMM YYYY", "fr"),
      dayjs: () => dayjs("15 mai 2024", "D MMMM YYYY", "fr"),
      luxon: () => DateTime.fromFormat("15 mai 2024", "d MMMM yyyy", { locale: "fr" }),
      moment: () => moment("15 mai 2024", "D MMMM YYYY", "fr"),
      "date-fns": () => parse("15 mai 2024", "d MMMM yyyy", date, { locale: fr }),
      "js-joda": () => LocalDate.parse("15 mai 2024", frenchFormatter).atStartOfDay(SYSTEM),
    })
  );

  const timeFormatter = ofPattern("HH:mm");

  test(
    "custom format with missing fields",
    compare({
      yugajs: () => yuga("10:20", "HH:mm"),
      dayjs: () => dayjs("10:20", "HH:mm"),
      luxon: () => DateTime.fromFormat("10:20", "HH:mm"),
      moment: () => moment("10:20", "HH:mm"),
      // NOTE: The others take the missing date from today.
      "date-fns": () => parse("10:20", "HH:mm", new Date()),
      "js-joda": () =>
        LocalTime.parse("10:20", timeFormatter).atDate(LocalDate.now()).atZone(SYSTEM),
    })
  );
});
