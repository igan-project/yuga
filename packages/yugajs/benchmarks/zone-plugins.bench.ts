import advancedFormat from "dayjs/plugin/advancedFormat.js";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { customParseFormat as yugaCustomParseFormat } from "yugajs/addons/custom-parse-format";
import { zoneNames } from "yugajs/addons/zone-names";
import { describe, test } from "vitest";
import { compare, dateFns, fixtures, libraries } from "./libraries.js";

const { yuga: base, DateTime, dayjs } = libraries;
const { TZDate, parse, tz } = dateFns;
const { date, zone } = fixtures;

// NOTE: The time zone cases that need Day.js's plugins beyond `utc` and `timezone`, apart from
// `zone.bench.ts` so its other cases run without them. They don't slow each other here:
// `customParseFormat` wraps parsing only (the `toString` case parses nothing) and
// `advancedFormat` wraps `format` only (the format case formats nothing).
for (const plugin of [customParseFormat, utc, timezone, advancedFormat]) dayjs.extend(plugin);
// NOTE: The same as Day.js, yugajs reads formats with its `custom-parse-format` extension.
const yuga = base.with(yugaCustomParseFormat, zoneNames);

describe("Time zones with Day.js plugins", () => {
  const yugaZoned = yuga.tz(date, zone);
  const dayjsZoned = dayjs(date).tz(zone);
  const luxonZoned = DateTime.fromJSDate(date).setZone(zone);
  const dateFnsZoned = new TZDate(+date, zone);
  // NOTE: date-fns's `in` option, the time zone its functions return and read dates in.
  const inZone = tz(zone);

  test(
    "tz with a format",
    compare({
      yugajs: () => yuga.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", zone),
      dayjs: () => dayjs.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", zone),
      luxon: () => DateTime.fromFormat("15/05/2024 10:20", "dd/MM/yyyy HH:mm", { zone }),
      "date-fns": () => parse("15/05/2024 10:20", "dd/MM/yyyy HH:mm", date, { in: inZone }),
    })
  );

  // NOTE: The same string from every library, `Date#toString` in the time zone with its long name.
  test(
    "toString in a time zone",
    compare({
      yugajs: () => yugaZoned.toString(),
      dayjs: () => dayjsZoned.format("ddd MMM DD YYYY HH:mm:ss [GMT]ZZ (zzz)"),
      luxon: () => luxonZoned.toFormat("EEE MMM dd yyyy HH:mm:ss 'GMT'ZZZ '('ZZZZZ')'"),
      "date-fns": () => dateFnsZoned.toString(),
    })
  );
});
