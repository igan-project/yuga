import advancedFormat from "dayjs/plugin/advancedFormat.js";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { format as formatAddon } from "yugajs/addons/format";
import { describe, test } from "vitest";
import { compare, dateFns, fixtures, instances, inUTC, libraries } from "./libraries.js";
import { read, valid } from "../tests/shared/valid.js";

const { yuga: base, dayjs } = libraries;
const yuga = valid(base.with(formatAddon));
const { TZDate, format } = dateFns;
const { date, zone } = fixtures;

// NOTE: The display cases that need Day.js's plugins, apart from `display.bench.ts` so its plugin-free
// cases run on Day.js core.
for (const plugin of [utc, timezone, advancedFormat]) dayjs.extend(plugin);

describe("Display with Day.js plugins", () => {
  const dates = instances(date, (value) => yuga(value));
  const [yugaDate, dayjsDate, luxonDate, momentDate] = dates;
  const timestamp = +date;
  // NOTE: `xxx` is the offset as `+00:00` (yugajs's in a time zone), `XXX` writes `Z` for a zero
  // offset (yugajs's in UTC mode).
  const isoFormat = "yyyy-MM-dd'T'HH:mm:ssxxx";

  // NOTE: No weeks: yugajs's core writes `w` and `W` as they are (its `weeks` extension formats
  // them), the others would compute them. luxon is left out, it has no ordinals.
  test(
    "format ordinals and quarters",
    compare({
      yugajs: () => read(yugaDate).format("Do Q"),
      dayjs: () => dayjsDate.format("Do Q"),
      moment: () => momentDate.format("Do Q"),
      "date-fns": () => format(date, "do Q"),
    })
  );

  test(
    "format in UTC",
    (() => {
      const [yugaUTC, dayjsUTC, luxonUTC, momentUTC] = inUTC(dates);
      const dateFnsUTC = new TZDate(timestamp, "UTC");

      return compare({
        yugajs: () => yugaUTC.format(),
        dayjs: () => dayjsUTC.format(),
        luxon: () => luxonUTC.toISO({ suppressMilliseconds: true }),
        moment: () => momentUTC.format(),
        "date-fns": () => format(dateFnsUTC, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      });
    })()
  );

  test(
    "format in a time zone",
    (() => {
      const yugaZoned = yuga.tz(date, zone);
      const dayjsZoned = dayjsDate.tz(zone);
      const luxonZoned = luxonDate.setZone(zone);
      const dateFnsZoned = new TZDate(timestamp, zone);

      return compare({
        yugajs: () => yugaZoned.format(),
        dayjs: () => dayjsZoned.format(),
        luxon: () => luxonZoned.toISO({ suppressMilliseconds: true }),
        "date-fns": () => format(dateFnsZoned, isoFormat),
      });
    })()
  );
});
