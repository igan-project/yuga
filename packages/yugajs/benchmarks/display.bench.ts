import { conversions } from "yugajs/addons/conversions";
import { format as formatAddon } from "yugajs/addons/format";
import { get } from "yugajs/addons/get";
import { zoneNames } from "yugajs/addons/zone-names";
import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, inFrench, instances, libraries } from "./libraries.js";
import { jsJoda, jsJodaInstance } from "./js-joda.js";
import { read, valid } from "../tests/shared/valid.js";

const { yuga: base, DateTime, dayjs, moment } = libraries;
const yuga = valid(base.with(formatAddon, get, zoneNames, conversions));
const { format, fr, getTime, getUnixTime, toDate } = dateFns;
const { date } = fixtures;
const { DateTimeFormatter, Instant, Locale, ZoneId, ZonedDateTime, convert } = jsJoda;
// NOTE: js-joda's formatters, built once (see `jsJoda`). Names need a locale.
const ofPattern = (pattern: string, locale = Locale.US) =>
  DateTimeFormatter.ofPattern(pattern).withLocale(locale);

// NOTE: Day.js core formats every case here, the cases that need its plugins (`advancedFormat`,
// `utc`, `timezone`) are in `display-plugins.bench.ts`: a plugin wraps `format`, it would slow the
// Day.js cases of this whole file.
describe("Display", () => {
  const dates = instances(date, yuga);
  const [yugaDate, dayjsDate, luxonDate, momentDate] = dates;
  const timestamp = +date;
  // NOTE: `xxx` is the offset as `+00:00` (yugajs's in the system's time zone, even at UTC).
  const isoFormat = "yyyy-MM-dd'T'HH:mm:ssxxx";
  const jsJodaDate = jsJodaInstance(date);

  const isoFormatter = ofPattern(isoFormat);

  test(
    "format default",
    compare({
      yugajs: () => read(yugaDate).format(),
      dayjs: () => dayjsDate.format(),
      luxon: () => luxonDate.toISO({ suppressMilliseconds: true }),
      moment: () => momentDate.format(),
      "date-fns": () => format(date, isoFormat),
      "js-joda": () => jsJodaDate.format(isoFormatter),
    })
  );

  const numbersFormatter = ofPattern("yyyy-MM-dd HH:mm:ss.SSS");

  test(
    "format numbers",
    compare({
      yugajs: () => read(yugaDate).format("YYYY-MM-DD HH:mm:ss.SSS"),
      dayjs: () => dayjsDate.format("YYYY-MM-DD HH:mm:ss.SSS"),
      luxon: () => luxonDate.toFormat("yyyy-MM-dd HH:mm:ss.SSS"),
      moment: () => momentDate.format("YYYY-MM-DD HH:mm:ss.SSS"),
      "date-fns": () => format(date, "yyyy-MM-dd HH:mm:ss.SSS"),
      "js-joda": () => jsJodaDate.format(numbersFormatter),
    })
  );

  const namesFormatter = ofPattern("EEEE, MMMM d yyyy h:mm a");

  test(
    "format names",
    compare({
      yugajs: () => read(yugaDate).format("dddd, MMMM D YYYY h:mm A"),
      dayjs: () => dayjsDate.format("dddd, MMMM D YYYY h:mm A"),
      luxon: () => luxonDate.toFormat("cccc, MMMM d yyyy h:mm a"),
      moment: () => momentDate.format("dddd, MMMM D YYYY h:mm A"),
      "date-fns": () => format(date, "EEEE, MMMM d yyyy h:mm a"),
      "js-joda": () => jsJodaDate.format(namesFormatter),
    })
  );

  test(
    "format names in a locale (fr)",
    (() => {
      const [yugaFrench, dayjsFrench, luxonFrench, momentFrench] = inFrench(
        dates,
        read(dates[0]).locale("fr")
      );
      const frenchFormatter = ofPattern("EEEE d MMMM yyyy", Locale.FRENCH);

      return compare({
        yugajs: () => read(yugaFrench).format("dddd D MMMM YYYY"),
        dayjs: () => dayjsFrench.format("dddd D MMMM YYYY"),
        luxon: () => luxonFrench.toFormat("cccc d MMMM yyyy"),
        moment: () => momentFrench.format("dddd D MMMM YYYY"),
        "date-fns": () => format(date, "EEEE d MMMM yyyy", { locale: fr }),
        "js-joda": () => jsJodaDate.format(frenchFormatter),
      });
    })()
  );

  const escapedFormatter = ofPattern("'Today is' EEEE");

  test(
    "format escaped text",
    compare({
      yugajs: () => read(yugaDate).format("[Today is] dddd"),
      dayjs: () => dayjsDate.format("[Today is] dddd"),
      luxon: () => luxonDate.toFormat("'Today is' cccc"),
      moment: () => momentDate.format("[Today is] dddd"),
      "date-fns": () => format(date, "'Today is' EEEE"),
      "js-joda": () => jsJodaDate.format(escapedFormatter),
    })
  );

  const dayFormatter = ofPattern("yyyy-MM-dd");

  test(
    "format a new instance",
    compare({
      yugajs: () => yuga(timestamp).format("YYYY-MM-DD"),
      dayjs: () => dayjs(timestamp).format("YYYY-MM-DD"),
      luxon: () => DateTime.fromMillis(timestamp).toFormat("yyyy-MM-dd"),
      moment: () => moment(timestamp).format("YYYY-MM-DD"),
      "date-fns": () => format(timestamp, "yyyy-MM-dd"),
      "js-joda": () =>
        ZonedDateTime.ofInstant(Instant.ofEpochMilli(timestamp), ZoneId.SYSTEM).format(
          dayFormatter
        ),
    })
  );

  // NOTE: date-fns's `format` throws on an invalid date (the others write "Invalid Date"), it's left
  // out. js-joda is left out too, it has no invalid instance.
  test(
    "format invalid (×100)",
    (() => {
      const yugaInvalid = yuga(null);
      const dayjsInvalid = dayjs(null);
      const luxonInvalid = DateTime.invalid("null");
      const momentInvalid = moment.invalid();

      return batch({
        yugajs: () => yugaInvalid.format("YYYY"),
        dayjs: () => dayjsInvalid.format("YYYY"),
        luxon: () => luxonInvalid.toFormat("yyyy"),
        moment: () => momentInvalid.format("YYYY"),
      });
    })()
  );

  // NOTE: Only yugajs (with `zone-names`) and native `Date` write the time zone's name, which costs
  // the most: they are the rivals for the same text. date-fns has no function for this, its dates
  // are native `Date`s with their own, made from the timestamp as yugajs's instance (an epoch)
  // makes the `Date` it writes. The ISO 8601 strings of luxon and js-joda are the next test, Day.js's
  // `toString` is `toUTCString`'s.
  test(
    "toString",
    compare({
      yugajs: () => yugaDate.toString(),
      "date-fns": () => new Date(timestamp).toString(),
    })
  );

  // NOTE: luxon's `toString()` is ISO 8601 with the offset, js-joda's adds the time zone's id
  // (`[Asia/Jerusalem]`) after it.
  test(
    "toString as ISO 8601",
    compare({
      yugajs: () => read(yugaDate).toISOString(true),
      luxon: () => luxonDate.toString(),
      "js-joda": () => jsJodaDate.toString(),
    })
  );

  test(
    "toUTCString",
    compare({
      yugajs: () => read(yugaDate).toUTCString(),
      dayjs: () => dayjsDate.toString(),
      luxon: () => luxonDate.toHTTP(),
      moment: () => momentDate.toDate().toUTCString(),
      // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
      "date-fns": () => date.toUTCString(),
      // NOTE: js-joda's `RFC_1123_DATE_TIME` writes UTC as `Z`, not `GMT`, it goes through `Date`.
      "js-joda": () => convert(jsJodaDate).toDate().toUTCString(),
    })
  );

  test(
    "toJSON",
    compare({
      yugajs: () => read(yugaDate).toJSON(),
      dayjs: () => dayjsDate.toJSON(),
      luxon: () => luxonDate.toJSON(),
      moment: () => momentDate.toJSON(),
      // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
      "date-fns": () => date.toJSON(),
      // NOTE: js-joda's own `toJSON` is its `toString`, the instant's is the same as the others'.
      "js-joda": () => jsJodaDate.toInstant().toJSON(),
    })
  );

  test(
    "toDate",
    compare({
      yugajs: () => read(yugaDate).toDate(),
      dayjs: () => dayjsDate.toDate(),
      luxon: () => luxonDate.toJSDate(),
      moment: () => momentDate.toDate(),
      // NOTE: `toDate` copies a `Date`.
      "date-fns": () => toDate(date),
      "js-joda": () => convert(jsJodaDate).toDate(),
    })
  );

  test(
    "valueOf (×100)",
    batch({
      yugajs: () => yugaDate.valueOf(),
      dayjs: () => dayjsDate.valueOf(),
      luxon: () => luxonDate.valueOf(),
      moment: () => momentDate.valueOf(),
      "date-fns": () => getTime(date),
      "js-joda": () => jsJodaDate.toInstant().toEpochMilli(),
    })
  );

  test(
    "unix (×100)",
    batch({
      yugajs: () => read(yugaDate).unix(),
      dayjs: () => dayjsDate.unix(),
      luxon: () => luxonDate.toUnixInteger(),
      moment: () => momentDate.unix(),
      "date-fns": () => getUnixTime(date),
      "js-joda": () => jsJodaDate.toEpochSecond(),
    })
  );

  // NOTE: yugajs only, no other library has a `get()` accessor.
  test(
    "get the string (get())",
    compare({
      yugajs: () => read(yugaDate).get(),
    })
  );
});
