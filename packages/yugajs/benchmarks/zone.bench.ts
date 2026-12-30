import { conversions } from "yugajs/addons/conversions";
import { zoneNames } from "yugajs/addons/zone-names";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { describe, test } from "vitest";
import { batch, compare, dateFns, fixtures, instances, inUTC, libraries } from "./libraries.js";
import { jsJoda, jsJodaInstance } from "./js-joda.js";
import { read } from "../tests/shared/valid.js";

const { yuga, DateTime, dayjs } = libraries;
const { TZDate, getHours, parseISO, tz } = dateFns;
const { date, zone } = fixtures;
const { DateTimeFormatter, Instant, LocalDateTime, Locale, ZoneId, ZoneOffset, ZonedDateTime } =
  jsJoda;

// NOTE: The cases that need more plugins (`customParseFormat`, `advancedFormat`) are in
// `zone-plugins.bench.ts`: a plugin wraps parsing or `format`, it would slow the Day.js cases of
// this whole file.
for (const plugin of [utc, timezone]) dayjs.extend(plugin);

describe("Time zones & Temporal", () => {
  const dates = instances(date);
  const [yugaDate, dayjsDate, luxonDate, momentDate] = dates;
  const yugaZoned = yuga.tz(date, zone);
  // NOTE: `offsetName` comes from the `zoneNames` addon, only this case needs it.
  const yugaNamed = yuga.with(zoneNames).tz(date, zone);
  // NOTE: `toInstant` and `toPlainDate` come from the `conversions` addon.
  const yugaConverted = yuga.with(conversions)(date);
  const luxonZoned = luxonDate.setZone(zone);
  const [yugaUTC, dayjsUTC, luxonUTC, momentUTC] = inUTC(dates);
  const timestamp = +date;
  const dayjsZoned = dayjsDate.tz(zone);
  const dateFnsZoned = new TZDate(timestamp, zone);
  // NOTE: date-fns's `in` option, the time zone its functions return and read dates in.
  const inZone = tz(zone);
  // NOTE: js-joda's zones and formatters, built once (see `jsJoda`).
  const zoneId = ZoneId.of(zone);
  const jsJodaDate = jsJodaInstance(date);
  const jsJodaZoned = jsJodaDate.withZoneSameInstant(zoneId);
  const jsJodaUTC = jsJodaDate.withZoneSameInstant(ZoneOffset.UTC);
  const wallClockFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
  const longNameFormatter = DateTimeFormatter.ofPattern("zzzz").withLocale(Locale.US);
  // NOTE: Epochs in the summer and the winter, every other lookup misses the cached offset.
  const winter = Date.UTC(2024, 0, 15, 10);
  let toggle = 0;
  const next = () => {
    toggle ^= 1;

    return toggle ? timestamp : winter;
  };

  const nextZone = () => {
    toggle ^= 1;

    return toggle ? zone : "Asia/Tokyo";
  };

  test(
    "tz (create a wall clock in a time zone)",
    compare({
      yugajs: () => yuga.tz("2024-05-15 10:20", zone),
      dayjs: () => dayjs.tz("2024-05-15 10:20", zone),
      luxon: () => DateTime.fromSQL("2024-05-15 10:20", { zone }),
      "date-fns": () => parseISO("2024-05-15 10:20", { in: inZone }),
      "js-joda": () => LocalDateTime.parse("2024-05-15 10:20", wallClockFormatter).atZone(zoneId),
    })
  );

  test(
    "tz with a moment (×100)",
    batch({
      yugajs: () => yuga.tz(timestamp, zone),
      dayjs: () => dayjs.tz(timestamp, zone),
      luxon: () => DateTime.fromMillis(timestamp, { zone }),
      "date-fns": () => new TZDate(timestamp, zone),
      "js-joda": () => ZonedDateTime.ofInstant(Instant.ofEpochMilli(timestamp), zoneId),
    })
  );

  test(
    ".tz(zone) (convert) (×100)",
    batch({
      yugajs: () => yugaDate.tz(zone),
      dayjs: () => dayjsDate.tz(zone),
      luxon: () => luxonDate.setZone(zone),
      "date-fns": () => new TZDate(+date, zone),
      "js-joda": () => jsJodaDate.withZoneSameInstant(zoneId),
    })
  );

  test(
    ".tz(zone, true) (keep the local time)",
    compare({
      yugajs: () => yugaDate.tz(zone, true),
      dayjs: () => dayjsDate.tz(zone, true),
      luxon: () => luxonDate.setZone(zone, { keepLocalTime: true }),
      "js-joda": () => jsJodaDate.withZoneSameLocal(zoneId),
    })
  );

  // NOTE: The getter reads from one of two instances in turn, a property read of the same object
  // every time is hoisted out of the loop (the rivals would cost nothing, a call is not free).
  const otherZone = "Asia/Tokyo";
  const yugaZones = [yugaZoned, yuga.tz(date, otherZone)];
  const luxonZones = [luxonZoned, luxonDate.setZone(otherZone)];
  const dateFnsZones = [dateFnsZoned, new TZDate(timestamp, otherZone)];
  const jsJodaZones = [jsJodaZoned, jsJodaDate.withZoneSameInstant(ZoneId.of(otherZone))];

  test(
    ".tz() (get the time zone) (×100)",
    batch({
      yugajs: () => read(yugaZones[(toggle ^= 1)]!).timeZoneId,
      luxon: () => luxonZones[(toggle ^= 1)]!.zoneName,
      "date-fns": () => dateFnsZones[(toggle ^= 1)]!.timeZone,
      "js-joda": () => jsJodaZones[(toggle ^= 1)]!.zone().id(),
    })
  );

  test(
    "offsetName long",
    compare({
      yugajs: () => read(yugaNamed).offsetName("long"),
      dayjs: () => dayjsZoned.offsetName("long"),
      luxon: () => luxonZoned.offsetNameLong,
      "js-joda": () => jsJodaZoned.format(longNameFormatter),
    })
  );

  test(
    "utc (×100)",
    batch({
      yugajs: () => yugaDate.utc(),
      dayjs: () => dayjsDate.utc(),
      luxon: () => luxonDate.toUTC(),
      moment: () => momentDate.clone().utc(),
      "date-fns": () => new TZDate(+date, "UTC"),
      "js-joda": () => jsJodaDate.withZoneSameInstant(ZoneOffset.UTC),
    })
  );

  // NOTE: From UTC, every library converts.
  test(
    "local (×100)",
    batch({
      yugajs: () => yugaUTC.local(),
      dayjs: () => dayjsUTC.local(),
      luxon: () => luxonUTC.toLocal(),
      moment: () => momentUTC.clone().local(),
      "js-joda": () => jsJodaUTC.withZoneSameInstant(ZoneId.SYSTEM),
    })
  );

  test(
    "fields with a cold offset cache",
    compare({
      yugajs: () => read(yuga.tz(next(), zone)).hour,
      dayjs: () => dayjs(next()).tz(zone).hour(),
      luxon: () => DateTime.fromMillis(next(), { zone }).hour,
      "date-fns": () => getHours(new TZDate(next(), zone)),
      "js-joda": () => ZonedDateTime.ofInstant(Instant.ofEpochMilli(next()), zoneId).hour(),
    })
  );

  // NOTE: yugajs only, this and the next case time its own offset cache (js-joda is in the case above).
  // NOTE: The same epoch in two time zones in turn, the other zone was the last one looked up.
  test(
    "fields in alternating time zones",
    compare({
      yugajs: () => yugaDate.tz(nextZone()).hour,
    })
  );

  // NOTE: The control of the case above, every lookup is in the window of the last one.
  test(
    "fields in one time zone",
    compare({
      yugajs: () => yugaDate.tz(zone).hour,
    })
  );

  // NOTE: The two `toTemporal` cases are yugajs only, js-joda has no `Temporal` objects to convert to.
  test(
    "toTemporal (cold)",
    compare({
      yugajs: () => read(yuga(timestamp)).toTemporal(),
    })
  );

  test(
    "toTemporal (warm) (×100)",
    batch({
      yugajs: () => yugaDate.toTemporal(),
    })
  );

  // NOTE: yugajs makes the engine's native `Temporal` objects (validated), js-joda makes small
  // JavaScript objects, so the rival is `Temporal` itself, it makes the same objects from the same
  // input: a number (`toInstant`) and a `Date` in the system zone (`toPlainDate`).
  const systemZone = Temporal.Now.timeZoneId();

  test(
    "toInstant",
    compare({
      yugajs: () => read(yugaConverted).toInstant(),
      temporal: () => Temporal.Instant.fromEpochMilliseconds(timestamp),
    })
  );

  test(
    "toPlainDate",
    compare({
      yugajs: () => read(yugaConverted).toPlainDate(),
      temporal: () =>
        Temporal.Instant.fromEpochMilliseconds(timestamp)
          .toZonedDateTimeISO(systemZone)
          .toPlainDate(),
    })
  );
});
