import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, libraries } from "./libraries.js";

const { yuga, DateTime, dayjs, moment } = libraries;
const { format, fr, getTime, getUnixTime, toDate } = dateFns;
const { date } = fixtures;

// NOTE: Day.js core formats every case here, the cases that need its plugins (`advancedFormat`,
// `utc`, `timezone`) are in `display-plugins.bench.ts`: a plugin wraps `format`, it would slow the
// Day.js cases of this whole file.
describe("Display", () => {
  const yugaDate = yuga(date);
  const dayjsDate = dayjs(date);
  const luxonDate = DateTime.fromJSDate(date);
  const momentDate = moment(date);
  const timestamp = +date;
  // NOTE: `xxx` is the offset as `+00:00` (yugajs's in the system's time zone, even at UTC).
  const isoFormat = "yyyy-MM-dd'T'HH:mm:ssxxx";

  test(
    "format default",
    compare({
      yugajs: () => yugaDate.format(),
      dayjs: () => dayjsDate.format(),
      luxon: () => luxonDate.toISO({ suppressMilliseconds: true }),
      moment: () => momentDate.format(),
      "date-fns": () => format(date, isoFormat),
    })
  );

  test(
    "format numbers",
    compare({
      yugajs: () => yugaDate.format("YYYY-MM-DD HH:mm:ss.SSS"),
      dayjs: () => dayjsDate.format("YYYY-MM-DD HH:mm:ss.SSS"),
      luxon: () => luxonDate.toFormat("yyyy-MM-dd HH:mm:ss.SSS"),
      moment: () => momentDate.format("YYYY-MM-DD HH:mm:ss.SSS"),
      "date-fns": () => format(date, "yyyy-MM-dd HH:mm:ss.SSS"),
    })
  );

  test(
    "format names",
    compare({
      yugajs: () => yugaDate.format("dddd, MMMM D YYYY h:mm A"),
      dayjs: () => dayjsDate.format("dddd, MMMM D YYYY h:mm A"),
      luxon: () => luxonDate.toFormat("cccc, MMMM d yyyy h:mm a"),
      moment: () => momentDate.format("dddd, MMMM D YYYY h:mm A"),
      "date-fns": () => format(date, "EEEE, MMMM d yyyy h:mm a"),
    })
  );

  test(
    "format names in a locale (fr)",
    (() => {
      const yugaFrench = yugaDate.locale("fr");
      const dayjsFrench = dayjsDate.locale("fr");
      const luxonFrench = luxonDate.setLocale("fr");
      const momentFrench = momentDate.clone().locale("fr");

      return compare({
        yugajs: () => yugaFrench.format("dddd D MMMM YYYY"),
        dayjs: () => dayjsFrench.format("dddd D MMMM YYYY"),
        luxon: () => luxonFrench.toFormat("cccc d MMMM yyyy"),
        moment: () => momentFrench.format("dddd D MMMM YYYY"),
        "date-fns": () => format(date, "EEEE d MMMM yyyy", { locale: fr }),
      });
    })()
  );

  test(
    "format escaped text",
    compare({
      yugajs: () => yugaDate.format("[Today is] dddd"),
      dayjs: () => dayjsDate.format("[Today is] dddd"),
      luxon: () => luxonDate.toFormat("'Today is' cccc"),
      moment: () => momentDate.format("[Today is] dddd"),
      "date-fns": () => format(date, "'Today is' EEEE"),
    })
  );

  test(
    "format a new instance",
    compare({
      yugajs: () => yuga(timestamp).format("YYYY-MM-DD"),
      dayjs: () => dayjs(timestamp).format("YYYY-MM-DD"),
      luxon: () => DateTime.fromMillis(timestamp).toFormat("yyyy-MM-dd"),
      moment: () => moment(timestamp).format("YYYY-MM-DD"),
      "date-fns": () => format(timestamp, "yyyy-MM-dd"),
    })
  );

  // NOTE: date-fns's `format` throws on an invalid date (the others write "Invalid Date"), it's left
  // out.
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

  // NOTE: Only yugajs and native `Date` write the time zone's name, which costs the most. dayjs's
  // `toString` is `toUTCString`, luxon's is ISO 8601, moment's leaves out the name.
  test(
    "toString",
    compare({
      yugajs: () => yugaDate.toString(),
      dayjs: () => dayjsDate.toString(),
      luxon: () => luxonDate.toString(),
      moment: () => momentDate.toString(),
      // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
      "date-fns": () => date.toString(),
    })
  );

  test(
    "toUTCString",
    compare({
      yugajs: () => yugaDate.toUTCString(),
      dayjs: () => dayjsDate.toString(),
      luxon: () => luxonDate.toHTTP(),
      moment: () => momentDate.toDate().toUTCString(),
      // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
      "date-fns": () => date.toUTCString(),
    })
  );

  test(
    "toJSON",
    compare({
      yugajs: () => yugaDate.toJSON(),
      dayjs: () => dayjsDate.toJSON(),
      luxon: () => luxonDate.toJSON(),
      moment: () => momentDate.toJSON(),
      // NOTE: date-fns has no function for this, its dates are native `Date`s with their own.
      "date-fns": () => date.toJSON(),
    })
  );

  test(
    "toDate",
    compare({
      yugajs: () => yugaDate.toDate(),
      dayjs: () => dayjsDate.toDate(),
      luxon: () => luxonDate.toJSDate(),
      moment: () => momentDate.toDate(),
      // NOTE: `toDate` copies a `Date`.
      "date-fns": () => toDate(date),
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
    })
  );

  test(
    "unix (×100)",
    batch({
      yugajs: () => yugaDate.unix(),
      dayjs: () => dayjsDate.unix(),
      luxon: () => luxonDate.toUnixInteger(),
      moment: () => momentDate.unix(),
      "date-fns": () => getUnixTime(date),
    })
  );

  test(
    "get the string (get())",
    compare({
      yugajs: () => yugaDate.get(),
    })
  );
});
