import { weeks } from "@/addons/weeks/index.js";
import { conversions } from "@/addons/conversions/index.js";
import { setters } from "@/addons/setters/index.js";
import { get } from "@/addons/get/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { iso } from "@/addons/iso/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { type yuga as Types, yuga as core } from "@/index.js";
import { zoneIds } from "@/internal.js";
import dayjs from "dayjs";
import utcPlugin from "dayjs/plugin/utc.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";
import { utcOffsetOf } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(
  base.with(
    bounds,
    customParseFormat,
    inputs,
    diff,
    locales,
    preciseDiff,
    zoneNames,
    get,
    setters,
    conversions,
    weeks
  )
);
// NOTE: The class of the factory's instances, the root class has none of its addons.
const Yuga = <Types.YugaClass>yuga().constructor;

dayjs.extend(utcPlugin);

/**
 * An offset in minutes the way the `Z` token formats it (`"+05:45"`).
 */
const offsetOf = (minutes: number) =>
  `${minutes < 0 ? "-" : "+"}${String(Math.floor(Math.abs(minutes) / 60)).padStart(2, "0")}:${String(
    Math.abs(minutes) % 60
  ).padStart(2, "0")}`;

/**
 * Every field of an instance, and the same of a zoned date time.
 */
const fieldsOf = (instance: Types.Yuga) => [
  instance.year,
  instance.month,
  instance.day,
  instance.dayOfWeek,
  instance.hour,
  instance.minute,
  instance.second,
  instance.millisecond,
];
const temporalFieldsOf = (value: Temporal.ZonedDateTime) => [
  value.year,
  value.month,
  value.day,
  value.dayOfWeek,
  value.hour,
  value.minute,
  value.second,
  value.millisecond,
];
const at = (epoch: number, timeZone: string) =>
  new Temporal.ZonedDateTime(BigInt(epoch) * 1_000_000n, timeZone);

/**
 * The epoch of what Temporal gives, `NaN` (an invalid instance's) when it's out of Temporal's
 * range.
 */
const epochOr = (temporal: () => Temporal.ZonedDateTime) => {
  try {
    return temporal().epochMilliseconds;
  } catch (error) {
    if (error instanceof RangeError) {
      return Number.NaN;
    }
    throw error;
  }
};

/**
 * Checks an instance at an epoch in a time zone round trips through every Temporal conversion.
 */
const roundTrips = (epoch: number, zone: string) => {
  const instance = <Types.Yuga<"format" | "conversions">>Yuga.create(epoch, zone);
  const expected = at(epoch, zone);
  const zoned = instance.toTemporal();

  expect(zoned.equals(expected)).toBe(true);
  expect(zoned.equals(instance.toTemporal())).toBe(true);
  expect(zoned.equals(instance.$T!)).toBe(true);
  expect(+yuga(zoned)).toBe(epoch);
  expect(yuga(zoned).$z).toBe(expected.timeZoneId);

  const instant = instance.toInstant();

  expect(instant.equals(expected.toInstant())).toBe(true);
  expect(+yuga(instant)).toBe(epoch);
  expect(yuga(instant, { zone }).toTemporal().equals(expected)).toBe(true);

  const date = instance.toPlainDate();

  expect(date.equals(expected.toPlainDate())).toBe(true);
  expect(instance.format("YYYY-MM-DD")).toBe(date.toString());
  // NOTE: The start of the first day can be before the range.
  expect(+yuga(date, { zone })).toBe(epochOr(() => expected.startOfDay()));

  const wall = zoned.toPlainDateTime();

  expect(+yuga.tz(wall, zone)).toBe(wall.toZonedDateTime(zone).epochMilliseconds);
};

/**
 * Checks an epoch converted to a time zone has the fields, offset and format of Temporal.
 */
const convertsTo = (epoch: number, zone: string) => {
  const expected = at(epoch, zone);

  for (const instance of [
    read(yuga(epoch).tz(zone)),
    read(yuga.tz(epoch, zone)),
    read(yuga(epoch, { zone })),
  ]) {
    expect(instance.$e).toBe(epoch);
    expect(instance.$z).toBe(expected.timeZoneId);
    expect(instance.timeZoneId).toBe(expected.timeZoneId);
    expect(fieldsOf(instance)).toEqual(temporalFieldsOf(expected));
    expect(utcOffsetOf(instance)).toBe(Math.round(expected.offsetNanoseconds / 9e11) * 15);
    expect(instance.format("YYYY-MM-DDTHH:mm:ss.SSS")).toBe(
      expected.toPlainDateTime().toString({ fractionalSecondDigits: 3 })
    );
    // NOTE: Offsets that aren't whole quarters of an hour are rounded, see below.
    expect(instance.format("Z")).toBe(offsetOf(utcOffsetOf(instance)));
  }
};

/**
 * Checks the wall clock of an epoch in Tokyo, kept converting to a time zone, is Temporal's.
 */
const keepsTheLocalTime = (epoch: number, zone: string) => {
  const source = yuga(epoch, { zone: "Asia/Tokyo" });
  const wall = source.toTemporal().toPlainDateTime();
  const instance = source.tz(zone, true);

  // NOTE: The wall clock of the edges of the range can be out of the range in another zone.
  expect(+instance).toBe(epochOr(() => wall.toZonedDateTime(zone)));

  if (instance.isValid()) {
    const expected = wall.toZonedDateTime(zone);

    expect(instance.$z).toBe(expected.timeZoneId);
    expect(fieldsOf(instance)).toEqual(temporalFieldsOf(expected));
  }
};

/**
 * Checks the UTC wall clock of an epoch, created in a time zone, is Temporal's.
 */
const createsIn = (epoch: number, zone: string) => {
  const wall = at(epoch, "UTC").toPlainDateTime().round("millisecond");
  const value = wall.toString({ fractionalSecondDigits: 3 }).replace("T", " ");
  const expected = epochOr(() => wall.toZonedDateTime(zone));

  expect(+yuga.tz(value, zone)).toBe(expected);
  expect(+yuga.tz(value, "YYYY-MM-DD HH:mm:ss.SSS", zone)).toBe(expected);
  expect(+yuga.tz(wall, zone)).toBe(expected);
  // NOTE: Moments keep their moment.
  expect(+yuga.tz(`${value}Z`, zone)).toBe(epoch);
  expect(+yuga.tz(new Date(epoch), zone)).toBe(epoch);
};

describe("Temporal", () => {
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.040+09:00[Asia/Tokyo]");

  describe("Representation", () => {
    it("should keep the epoch and the time zone", () => {
      const instance = yuga("2024-05-15 10:20");

      expect(instance.$e).toBe(+new Date(2024, 4, 15, 10, 20));
      // NOTE: `undefined` is the system's time zone.
      expect(instance.$z).toBeUndefined();
    });

    it("should build the zoned date time of its epoch and time zone", () => {
      const instance = yuga("2024-05-15 10:20");

      expect(instance.$T).toBeInstanceOf(Temporal.ZonedDateTime);
      expect(instance.$T?.timeZoneId).toBe(Temporal.Now.timeZoneId());
      expect(instance.$T?.epochMilliseconds).toBe(instance.$e);
      expect(instance.clone().$T?.equals(instance.$T!)).toBe(true);
      expect(yuga(instance).$T?.equals(instance.$T!)).toBe(true);
    });

    it("should read, compare, change and print dates made in every way", () => {
      const local = yuga(new Date(2024, 4, 15, 10, 20));
      const utc = yuga("2024-05-15 10:20", { utc: true });
      const results = [
        local,
        utc,
        yuga(1715767230040),
        yuga("2024-05-15T10:20:30.040Z"),
        yuga("2024-05-15 10:20"),
        local.clone(),
        local.set("month", 1),
        local.set("hour", 25),
        utc.set("day", 32),
      ];

      expect(
        local.year + (local.get("month") - 1) + local.valueOf() + local.daysInMonth
      ).toBeTypeOf("number");
      // NOTE: The unit is in the instance's time zone, the other is a moment (the same as Day.js).
      const [dayjsLocal, dayjsUtc] = [
        dayjs(new Date(2024, 4, 15, 10, 20)),
        dayjs.utc("2024-05-15 10:20"),
      ];

      expect([local.isBefore(utc), local.isSame(utc, "month"), utc.isAfter(local, "w")]).toEqual([
        dayjsLocal.isBefore(dayjsUtc),
        dayjsLocal.isSame(dayjsUtc, "month"),
        dayjsUtc.isAfter(dayjsLocal, "w"),
      ]);
      expect(
        local.format() + utc.format("Z") + local.diff(utc, "d") + local.add(1, "M").day
      ).toBeTypeOf("string");
      expect(utcOffsetOf(local) + local.unix()).toBeTypeOf("number");
      expect(local.toISOString() + local.toString() + utc.toUTCString()).toBeTypeOf("string");

      for (const result of results) expect(result.isValid()).toBe(true);
    });

    it("should use NaN and null for invalid instances", () => {
      const invalid = yuga(null);

      expect(invalid.$e).toBeNaN();
      expect(invalid.$T).toBeNull();
      expect(invalid.$v).toBe(false);

      for (const field of [
        "year",
        "month",
        "day",
        "dayOfWeek",
        "hour",
        "minute",
        "second",
        "millisecond",
        "quarter",
      ] as const) {
        expect(invalid[field]).toBeNaN();
      }
    });

    it("should keep the zoned date time in copies", () => {
      const instance = yuga(zoned);

      expect(instance.$T?.equals(zoned)).toBe(true);
      expect(yuga(instance).$T?.equals(zoned)).toBe(true);
      expect(instance.clone().$T?.equals(zoned)).toBe(true);
    });

    it("should create instances from an epoch and a time zone", () => {
      const instance = Yuga.create(zoned.epochMilliseconds, zoned.timeZoneId);

      expect(yuga.isYuga(instance)).toBe(true);
      expect(instance.hour).toBe(10);
      expect(instance.$T?.equals(zoned)).toBe(true);
      expect(Yuga.create(Number.NaN, undefined).isValid()).toBe(false);
    });

    it("should keep 0-indexed months and Sunday as 0", () => {
      const sunday = yuga(Temporal.PlainDate.from("2024-05-19"));

      expect(sunday.month).toBe(5);
      expect(sunday.dayOfWeek).toBe(7);
    });
  });

  describe("Parsing", () => {
    it("should keep the time zone of a zoned date time", () => {
      const instance = yuga(zoned);

      expect([instance.year, instance.month, instance.day]).toEqual([2024, 5, 15]);
      expect([instance.hour, instance.minute, instance.second]).toEqual([10, 20, 30]);
      expect(instance.millisecond).toBe(40);
      expect(instance.offset).toBe("+09:00");
      expect(instance.set("hour", 25).$T?.toString()).toBe(
        "2024-05-15T23:20:30.04+09:00[Asia/Tokyo]"
      );
    });

    it("should put instants and plain values in the system time zone", () => {
      expect(+yuga(Temporal.Instant.from("2024-05-15T10:00:00Z"))).toBe(Date.UTC(2024, 4, 15, 10));
      expect(+yuga(Temporal.PlainDateTime.from("2024-05-15T10:20"))).toBe(
        +new Date(2024, 4, 15, 10, 20)
      );
      expect(+yuga(Temporal.PlainDate.from("2024-05-15"))).toBe(+new Date(2024, 4, 15));
    });

    it("should use UTC when configured", () => {
      const utc = new Yuga({ parsable: "2024-05-15 10:20", utc: true });

      expect(utc.$z).toBe("UTC");
      expect(utc.$T?.timeZoneId).toBe("UTC");
      expect(+utc).toBe(Date.UTC(2024, 4, 15, 10, 20));
      expect(utc.offset).toBe("+00:00");
      expect(
        new Yuga({ parsable: <never>Temporal.PlainDate.from("2024-05-15"), utc: true }).hour
      ).toBe(0);
      // NOTE: Parsables with a time zone of their own keep it.
      expect(new Yuga({ parsable: zoned, utc: true }).$T?.equals(zoned)).toBe(true);
    });

    it("should use fake timers for now", () => {
      vi.useFakeTimers();
      vi.setSystemTime(Date.UTC(2000, 0, 1));

      expect(+yuga()).toBe(Date.UTC(2000, 0, 1));

      vi.useRealTimers();
    });

    it("should read custom formats in the target time zone", () => {
      expect(+yuga("2024-05-15 03:15:00.000 PM", "YYYY-MM-DD hh:mm:ss.SSS A")).toBe(
        +new Date(2024, 4, 15, 15, 15)
      );
      expect(
        +new Yuga({
          parsable: "2024-05-15 15:15:00.000",
          format: "YYYY-MM-DD HH:mm:ss.SSS",
          utc: true,
        })
      ).toBe(Date.UTC(2024, 4, 15, 15, 15));
    });

    it("should keep years 0000-0099 as written", () => {
      // NOTE: Intentional, Day.js (through `new Date(y, …)`) reads "0050" as 1950.
      expect(yuga("0050-01-01").year).toBe(50);
      expect(yuga("0050-01-01").month).toBe(1);
      expect(yuga("0005-06-15 10:20").year).toBe(5);
      expect(yuga("0050-01-01", "YYYY-MM-DD").year).toBe(50);
      expect(new Yuga({ parsable: "0050-01-01", utc: true }).toISOString()).toBe(
        "0050-01-01T00:00:00.000Z"
      );
      expect(yuga(zoned).set("year", 50).year).toBe(50);
    });

    it("should be invalid outside of the supported range", () => {
      expect(yuga(8.64e15).isValid()).toBe(true);
      expect(yuga(8.64e15 + 1).isValid()).toBe(false);
      expect(yuga("2024-05-15").set("year", 300_000).isValid()).toBe(false);
    });
  });

  describe("Display", () => {
    it("should format toString in the instance's time zone", () => {
      expect(yuga(zoned).toString()).toBe("2024-05-15T10:20:30.04+09:00[Asia/Tokyo]");
      expect(new Yuga({ parsable: "2024-05-15T10:00:00Z", utc: true }).toString()).toBe(
        "2024-05-15T10:00:00+00:00[UTC]"
      );
      expect(yuga(null).toString()).toBe("Invalid Date");
      expect(yuga("2024-05-15 06:00").get()).toBe(yuga("2024-05-15 06:00").toString());
    });

    it("should format toUTCString", () => {
      expect(yuga(zoned).toUTCString()).toBe("Wed, 15 May 2024 01:20:30 GMT");
    });

    // NOTE: Shifted by the offset, these leave the range of `Date` (±8.64e15).
    it.each([
      [-8.64e15, "UTC", "-271821-04-20T00:00:00Z"],
      [-8.64e15, "Asia/Tokyo", "-271821-04-20T09:18:59+09:15"],
      [-8.64e15, "America/New_York", "-271821-04-19T19:03:58-05:00"],
      [8.64e15, "UTC", "+275760-09-13T00:00:00Z"],
      [8.64e15, "Asia/Tokyo", "+275760-09-13T09:00:00+09:00"],
      [8.64e15, "America/New_York", "+275760-09-12T20:00:00-04:00"],
    ])("should format the end of the range %d in %s", (epoch, zone, formatted) => {
      const instance = yuga.tz(epoch, zone);

      expect(instance.toString()).toBe(instance.toTemporal().toString());
      expect(instance.format()).toBe(formatted);
      expect(instance.toISOString()).toBe(new Date(epoch).toISOString());
      expect(instance.toUTCString()).toBe(new Date(epoch).toUTCString());
    });
  });

  describe("Units", () => {
    it("should normalize units case-insensitively", () => {
      const instance = yuga(zoned);

      expect(instance.get("Quarter")).toBe(2);
      expect(instance.get("Q")).toBe(2);
      expect(instance.get("WEEKS")).toBe(20);
      expect(instance.isSame(zoned.add({ days: 1 }), "Month")).toBe(true);
    });

    it("should keep the week and quarter setters", () => {
      const instance = yuga("2024-01-31");

      // NOTE: The quarter setter clamps the same as `month`, April 31st is April 30th.
      expect(+instance.set("quarter", 2)).toBe(+new Date(2024, 3, 30));
      expect(+instance.set("weekOfYear", 6)).toBe(+new Date(2024, 1, 7));
    });

    it("should set across DST transitions in other time zones", () => {
      // NOTE: 02:30 doesn't exist on 2024-03-31 in Berlin, it moves forward to 03:30.
      const berlin = yuga(Temporal.ZonedDateTime.from("2024-03-31T01:30+01:00[Europe/Berlin]"));

      expect(berlin.set("hour", 2).$T?.toString()).toBe("2024-03-31T03:30:00+02:00[Europe/Berlin]");
      expect(berlin.set("day", 30).$T?.toString()).toBe("2024-03-30T01:30:00+01:00[Europe/Berlin]");
      // NOTE: 02:30 happens twice on 2024-10-27, the earlier offset is used.
      expect(berlin.set("month", 10).set("day", 27).set("hour", 2).$T?.toString()).toBe(
        "2024-10-27T02:30:00+02:00[Europe/Berlin]"
      );
      expect(berlin.offset).toBe("+01:00");
      expect(utcOffsetOf(berlin.set("hour", 3))).toBe(120);
      expect(berlin.isSame(berlin.set("hour", 23), "day")).toBe(true);
    });

    it("should compare in the instance's time zone", () => {
      const tokyo = yuga(zoned);

      expect(
        tokyo.isSame(Temporal.ZonedDateTime.from("2024-05-15T00:00+09:00[Asia/Tokyo]"), "day")
      ).toBe(true);
      expect(
        tokyo.isSame(Temporal.ZonedDateTime.from("2024-05-01T00:00+09:00[Asia/Tokyo]"), "M")
      ).toBe(true);
      expect(tokyo.isAfter(zoned.subtract({ seconds: 1 }), "minute")).toBe(false);
      expect(tokyo.isAfter(zoned.subtract({ hours: 1 }), "hour")).toBe(true);
      expect(yuga(null).isSame(null)).toBe(false);
    });
  });

  describe("Time zone offsets", () => {
    // NOTE: Lord Howe moves 30 minutes, Dublin's DST is negative, Apia skipped 2011-12-30, Chatham
    // is +12:45/+13:45 and São Paulo's transitions were at midnight.
    const zones = [
      ["Europe/Berlin", "2024-03-31T01:00Z", "2024-10-27T01:00Z"],
      ["Australia/Lord_Howe", "2024-04-06T15:00Z", "2024-10-05T15:30Z"],
      ["America/St_Johns", "2024-03-10T05:30Z", "2024-11-03T04:30Z"],
      ["Europe/Dublin", "2024-03-31T01:00Z", "2024-10-27T01:00Z"],
      ["Pacific/Apia", "2011-12-30T10:00Z", "2012-03-31T14:00Z"],
      ["Pacific/Chatham", "2024-04-06T14:00Z", "2024-09-28T14:00Z"],
      ["America/Sao_Paulo", "2018-11-04T03:00Z", "2019-02-17T02:00Z"],
    ] as const;

    it.each(zones)(
      "should read the fields on both sides of the %s transitions",
      (zone, ...transitions) => {
        for (const transition of transitions) {
          const epoch = Temporal.Instant.from(transition).epochMilliseconds;

          // NOTE: Alternating sides and far away epochs makes every lookup miss the cached window.
          for (const delta of [
            0, -1, 1, -1, 0, -3.6e6, 3.6e6, -8.64e7, 8.64e7, 3e10, -1, -3e10, 0,
          ]) {
            const instance = yuga(at(epoch + delta, zone));
            const expected = at(epoch + delta, zone);

            expect(fieldsOf(instance)).toEqual(temporalFieldsOf(expected));
            expect(utcOffsetOf(instance)).toBe(Math.round(expected.offsetNanoseconds / 9e11) * 15);
            // NOTE: Created from an epoch, without a cached `$T`.
            expect(fieldsOf(Yuga.create(epoch + delta, zone))).toEqual(temporalFieldsOf(expected));
          }
        }
      }
    );

    it.each(zones)("should set wall clocks around the %s transitions", (zone, ...transitions) => {
      for (const transition of transitions) {
        const instant = Temporal.Instant.from(transition);
        // NOTE: Midnight the day before, and the wall clock half an hour before the transition.
        const before = instant.toZonedDateTimeISO(zone).subtract({ minutes: 30 });
        const instance = yuga(before);

        for (const minutes of [0, 15, 29, 30, 31, 45, 59, 60, 61, 89, 90, 91, 120]) {
          // NOTE: Skipped wall clocks move forward and repeated ones use the earlier offset, the
          // same as Temporal's "compatible" disambiguation.
          const expected = before
            .with({ minute: 0 })
            .add({ minutes: before.minute })
            .toPlainDateTime();
          const wall = expected.with({ minute: before.minute + minutes });

          expect(read(instance.set("minute", before.minute + minutes)).$e).toBe(
            wall.toZonedDateTime(zone).epochMilliseconds
          );
          // NOTE: A far away window cached first must not leak into the transition.
          expect(Yuga.create(0, zone).$e + yuga(at(0, zone)).hour).toBeTypeOf("number");
        }

        for (const days of [-3, -2, -1, 0, 1, 2, 3]) {
          const day = before.day + days;
          const set = read(instance.set("day", day));

          // NOTE: A day below 1 is none, one past the end is the month's last (`with`).
          expect(set.isValid()).toBe(day >= 1);
          if (day < 1) continue;

          const expected = before.toPlainDateTime().with({ day }).toZonedDateTime(zone);

          expect(set.$e).toBe(expected.epochMilliseconds);
          expect(fieldsOf(set)).toEqual(temporalFieldsOf(expected));
        }
      }
    });

    it("should read explicit wall clocks in Berlin", () => {
      const transition = Date.UTC(2024, 2, 31, 1);

      expect(fieldsOf(Yuga.create(transition - 1, "Europe/Berlin"))).toEqual([
        2024, 3, 31, 7, 1, 59, 59, 999,
      ]);
      expect(fieldsOf(Yuga.create(transition, "Europe/Berlin"))).toEqual([
        2024, 3, 31, 7, 3, 0, 0, 0,
      ]);
      // NOTE: The same lookups in the opposite order.
      expect(Yuga.create(transition, "Europe/Berlin").hour).toBe(3);
      expect(Yuga.create(transition - 1, "Europe/Berlin").hour).toBe(1);

      const autumn = Date.UTC(2024, 9, 27, 1);

      expect(Yuga.create(autumn - 1, "Europe/Berlin").hour).toBe(2);
      expect(Yuga.create(autumn - 1, "Europe/Berlin").offset).toBe("+02:00");
      expect(Yuga.create(autumn, "Europe/Berlin").hour).toBe(2);
      expect(Yuga.create(autumn, "Europe/Berlin").offset).toBe("+01:00");
    });

    it("should read explicit wall clocks in Lord Howe (30 minute DST)", () => {
      // NOTE: 2024-04-07 02:00 +11:00 is followed by 01:30 +10:30.
      const end = Date.UTC(2024, 3, 6, 15);

      expect(fieldsOf(Yuga.create(end - 1, "Australia/Lord_Howe"))).toEqual([
        2024, 4, 7, 7, 1, 59, 59, 999,
      ]);
      expect(fieldsOf(Yuga.create(end, "Australia/Lord_Howe"))).toEqual([
        2024, 4, 7, 7, 1, 30, 0, 0,
      ]);

      // NOTE: 2024-10-06 02:00 +10:30 is followed by 02:30 +11:00.
      const start = Date.UTC(2024, 9, 5, 15, 30);
      const lordHowe = <Types.Yuga<"setters">>Yuga.create(start - 3.6e6, "Australia/Lord_Howe");

      expect([lordHowe.hour, lordHowe.minute]).toEqual([1, 0]);
      expect([
        Yuga.create(start, "Australia/Lord_Howe").hour,
        Yuga.create(start, "Australia/Lord_Howe").minute,
      ]).toEqual([2, 30]);
      // NOTE: 02:15 doesn't exist, it moves forward by 30 minutes.
      expect(lordHowe.set("hour", 2).set("minute", 15).$T?.toString()).toBe(
        "2024-10-06T02:45:00+11:00[Australia/Lord_Howe]"
      );
      // NOTE: 01:45 on 2024-04-07 happens twice, the earlier offset is used.
      expect(
        yuga(at(end - 8.64e7, "Australia/Lord_Howe"))
          .set("day", 7)
          .set("hour", 1)
          .set("minute", 45).$e
      ).toBe(end - 15 * 6e4);
    });

    it("should read the fields of setters that move into a gap", () => {
      const berlin = <Types.Yuga<"setters">>Yuga.create(Date.UTC(2024, 4, 15), "Europe/Berlin");

      expect(
        fieldsOf(berlin.set("month", 1).set("day", 31).set("hour", 0).add(25, "hour"))
      ).toEqual([2024, 2, 1, 4, 1, 0, 0, 0]);
    });

    it("should keep invalid and out of range instances invalid", () => {
      expect(fieldsOf(Yuga.create(Number.NaN, "Europe/Berlin"))).toEqual(Array(8).fill(Number.NaN));
      expect(Yuga.create(8.64e15, "America/New_York").hour).toBe(20);
      expect(
        (<Types.Yuga<"setters">>Yuga.create(8.64e15, "America/New_York")).set("hour", 23).isValid()
      ).toBe(false);
      expect(
        (<Types.Yuga<"setters">>Yuga.create(-8.64e15, "Asia/Tokyo")).set("hour", 0).isValid()
      ).toBe(false);
    });
  });
});

describe("Conversions", () => {
  // NOTE: The epoch 0, a millisecond before it, and the day Apia skipped, in every time zone.
  const examples = [0, -1, Date.UTC(2011, 11, 30, 10) - 1, Date.UTC(2011, 11, 30, 10)].flatMap(
    (epoch) => arb.zones.map((zone): [number, string] => [epoch, zone])
  );

  test.prop([arb.epoch({ edges: false }), arb.zone], { numRuns: 400, examples })(
    "should round trip through Temporal in any time zone",
    roundTrips
  );

  // NOTE: A wall clock past the last UTC day (275760-09-13) east of UTC has an instant once the
  // offset is applied (#122), `[8640000000000000, "Europe/Berlin"]` was `NaN`.
  test.prop([arb.edge, arb.zone], { numRuns: 40 })(
    "should round trip the edges of the range through Temporal in any time zone",
    roundTrips
  );

  it("should keep the date in the instance's time zone", () => {
    const epoch = Date.UTC(2024, 4, 15, 22);

    expect(yuga(epoch).toPlainDate().toString()).toBe(
      Temporal.Instant.fromEpochMilliseconds(epoch)
        .toZonedDateTimeISO(Temporal.Now.timeZoneId())
        .toPlainDate()
        .toString()
    );
    expect(yuga(epoch, { zone: "Asia/Tokyo" }).toPlainDate().toString()).toBe("2024-05-16");
    expect(yuga(epoch, { zone: "Pacific/Kiritimati" }).toPlainDate().toString()).toBe("2024-05-16");
    expect(yuga(epoch, { zone: "Etc/GMT+12" }).toPlainDate().toString()).toBe("2024-05-15");
  });

  it("should be null when invalid", () => {
    for (const invalid of [
      yuga(null),
      yuga(Number.NaN, { utc: true }),
      yuga("garbage", { zone: "Europe/Berlin" }),
      yuga("2024-05-15").set("year", 300_000),
    ]) {
      expect(invalid.toTemporal()).toBeNull();
      expect(invalid.toInstant()).toBeNull();
      expect(invalid.toPlainDate()).toBeNull();
      expect(invalid.$T).toBeNull();
    }
  });

  it("should convert the edges of the range", () => {
    expect(yuga(8.64e15, { utc: true }).toTemporal().toString()).toBe(
      "+275760-09-13T00:00:00+00:00[UTC]"
    );
    expect(yuga(-8.64e15, { utc: true }).toInstant().toString()).toBe("-271821-04-20T00:00:00Z");
    expect(yuga(8.64e15, { utc: true }).toPlainDate().toString()).toBe("+275760-09-13");
  });
});

describe("Time zone conversions", () => {
  // NOTE: Apia skipped 2011-12-30, Lord Howe and Chatham's transitions of 2024, in every time zone.
  const examples = [
    Date.UTC(2011, 11, 30, 10) - 1,
    Date.UTC(2011, 11, 30, 10),
    Date.UTC(2024, 3, 6, 15) - 1,
    Date.UTC(2024, 3, 6, 15),
    Date.UTC(2024, 9, 5, 15, 30) - 1,
    Date.UTC(2024, 9, 5, 15, 30),
    Date.UTC(2024, 3, 6, 14) - 1,
    Date.UTC(2024, 3, 6, 14),
    Date.UTC(2024, 8, 28, 14) - 1,
    Date.UTC(2024, 8, 28, 14),
  ].flatMap((epoch) => arb.zones.map((zone): [number, string] => [epoch, zone]));

  test.prop([arb.epoch(), arb.zone], { numRuns: 400, examples })(
    "should convert to any time zone the same as Temporal",
    convertsTo
  );

  test.prop([arb.epoch({ edges: false }), arb.zone], { numRuns: 400, examples })(
    "should keep the local time converting to any time zone the same as Temporal",
    keepsTheLocalTime
  );

  // NOTE: A wall clock past the last UTC day (275760-09-13) east of UTC, or before the first one
  // (-271821-04-20) west of UTC, has an instant once the offset is applied (#122).
  test.prop([arb.edge, arb.zone], { numRuns: 40 })(
    "should keep the local time of the edges of the range converting to any time zone",
    keepsTheLocalTime
  );

  it("should keep the local time of the edges of the range past the last or first UTC day", () => {
    // NOTE: The shrunk counterexample of the property above (seed 20261202, path "1").
    expect(+yuga(8.64e15, { zone: "Asia/Tokyo" }).tz("Pacific/Chatham", true)).toBe(
      8_639_999_986_500_000
    );
    // NOTE: 275760-09-13 09:00 in Tokyo, a day past the range in UTC, is in it in Kiritimati (+14:00).
    expect(+yuga.tz(Temporal.PlainDateTime.from("+275760-09-13T09:00"), "Pacific/Kiritimati")).toBe(
      8.64e15 - 5 * 36e5
    );
    // NOTE: -271821-04-19 20:00 in New York (-04:56:02) is after the first UTC day.
    expect(+yuga.tz(Temporal.PlainDateTime.from("-271821-04-19T20:00"), "America/New_York")).toBe(
      -8.64e15 + 3_362_000
    );
    expect(
      +yuga.tz(Temporal.PlainDateTime.from("-271821-04-19T19:00"), "America/New_York")
    ).toBeNaN();
    expect(+yuga(-8.64e15, { zone: "Etc/GMT+12" }).set("hour", 13)).toBe(-8.64e15 + 36e5);
    expect(+yuga(8.64e15, { zone: "Asia/Tokyo" }).add(1, "d")).toBeNaN();
    expect(+yuga(8.64e15 - 864e5, { zone: "Asia/Tokyo" }).add(1, "d")).toBe(8.64e15);
    expect(+yuga(8.64e15, { zone: "Asia/Tokyo" }).startOf("d")).toBe(8.64e15 - 9 * 36e5);
    expect(+yuga(8.64e15, { zone: "Asia/Tokyo" }).endOf("d")).toBeNaN();
  });

  test.prop([arb.epoch(), arb.zone], { numRuns: 400, examples })(
    "should create wall clocks in any time zone the same as Temporal",
    createsIn
  );

  it("should round `Z` to 15 minutes the same as Day.js, `offset` is exact", () => {
    // NOTE: Kiritimati was -10:40 until 1979, `Z` rounds it the same as Day.js.
    const kiritimati = yuga(Date.UTC(1978, 0, 1), { zone: "Pacific/Kiritimati" });

    expect(kiritimati.toTemporal().offset).toBe("-10:40");
    expect(kiritimati.offset).toBe("-10:40");
    expect(kiritimati.format("Z")).toBe("-10:45");
    expect(kiritimati.hour).toBe(13);
    expect(kiritimati.minute).toBe(20);
  });

  it("should handle the day Apia skipped", () => {
    // NOTE: 2011-12-29 23:59:59.999 -10:00 is followed by 2011-12-31 00:00 +14:00.
    const before = yuga.tz("2011-12-29 23:59:59.999", "Pacific/Apia");

    expect(before.offset).toBe("-10:00");
    expect(before.add(1, "ms").format("YYYY-MM-DD HH:mm Z")).toBe("2011-12-31 00:00 +14:00");
    expect(yuga.tz("2011-12-30 12:00", "Pacific/Apia").format("YYYY-MM-DD HH:mm Z")).toBe(
      "2011-12-31 12:00 +14:00"
    );
    expect(yuga.tz("2011-12-29 12:00", "Pacific/Apia").set("day", 30).day).toBe(31);
    expect(yuga.tz("2011-12-29 12:00", "Pacific/Apia").add(1, "day").$e).toBe(
      Temporal.ZonedDateTime.from("2011-12-29T12:00[Pacific/Apia]").add({ days: 1 })
        .epochMilliseconds
    );
  });

  it("should get the time zone of the instance", () => {
    expect(yuga().timeZoneId).toBe(Temporal.Now.timeZoneId());
    expect(yuga().utc().timeZoneId).toBe("UTC");
    expect(yuga().tz("asia/tokyo").timeZoneId).toBe("Asia/Tokyo");
    expect(yuga().tz("utc").timeZoneId).toBe("UTC");
    expect(yuga().tz("+0530").timeZoneId).toBe("+05:30");
    // NOTE: Ids are kept the way Temporal keeps them, links included (except the names of UTC).
    for (const zone of ["Asia/Calcutta", "US/Eastern"]) {
      const expected = new Temporal.ZonedDateTime(0n, zone);
      const instance = yuga(Date.UTC(2024, 4, 15, 10), { zone });

      expect(instance.timeZoneId).toBe(expected.timeZoneId);
      expect(fieldsOf(instance)).toEqual(
        temporalFieldsOf(at(Date.UTC(2024, 4, 15, 10), expected.timeZoneId))
      );
    }
  });

  it("should be invalid for unknown time zones (Temporal throws a RangeError)", () => {
    const instance = yuga("2024-05-15").tz("Asia/Tokyo");

    for (const zone of ["Mars/Olympus_Mons", "America/Nowhere", "+25:00", "EST5EDT6", ""]) {
      expect(instance.tz(zone).isValid()).toBe(false);
      expect(read(instance.tz(zone)).$z).toBe("Asia/Tokyo");
      expect(instance.tz(zone, true).isValid()).toBe(false);
      expect(yuga.tz("2024-05-15", zone).isValid()).toBe(false);
      expect(yuga.tz("2024-05-15", "YYYY-MM-DD", zone).isValid()).toBe(false);
      expect(yuga(null).tz(zone).isValid()).toBe(false);
      expect(yuga("2024-05-15", { zone }).isValid()).toBe(false);
    }
  });

  it("should be invalid for an empty time zone, only undefined is the system's", () => {
    expect(yuga.tz("2024-05-15", "").isValid()).toBe(false);
    expect(yuga.tz("2024-05-15", "YYYY-MM-DD", "").isValid()).toBe(false);
    expect(yuga("2024-05-15", { zone: "" }).isValid()).toBe(false);
    expect(yuga("2024-05-15", { zone: undefined }).$z).toBeUndefined();
  });

  it("should keep invalid instances invalid", () => {
    const invalid = yuga(null);

    for (const result of [
      invalid.tz("Asia/Tokyo"),
      invalid.tz("Asia/Tokyo", true),
      invalid.utc(),
      invalid.utc(true),
      invalid.utc().local(),
      yuga.tz(null, "Asia/Tokyo"),
    ]) {
      expect(result.isValid()).toBe(false);
      expect(result.$T).toBeNull();
    }
    expect(invalid.tz("Asia/Tokyo").$z).toBe("Asia/Tokyo");
  });
});

describe("UTC and local", () => {
  const values = ["2024-05-15 10:20:30.040", "2024-01-31", "2024-03-10 03:30", "2024-11-03 01:30"];

  it.each(values)("should convert %j to UTC and back, as Temporal", (value) => {
    const instance = yuga(value);
    const wall = Temporal.PlainDateTime.from(value.replace(" ", "T"));
    // NOTE: The system's time zone, a wall clock a DST gap skips is read later.
    const local = wall.toZonedDateTime(Temporal.Now.timeZoneId());
    const kept = wall.toZonedDateTime("UTC").epochMilliseconds;

    expect(+instance.utc()).toBe(local.epochMilliseconds);
    expect(instance.utc().format()).toBe(dayjs(local.epochMilliseconds).utc().format());
    expect(+instance.utc(true)).toBe(kept);
    expect(instance.utc(true).format()).toBe(dayjs(kept).utc().format());
    expect(+instance.utc().local()).toBe(local.epochMilliseconds);
    expect(instance.utc().local().format()).toBe(
      local.toString({ timeZoneName: "never", smallestUnit: "second" })
    );
    expect(instance.utc().local().$z).toBeUndefined();
  });

  it("should keep the local time of other time zones in UTC", () => {
    const tokyo = yuga.tz("2024-05-15 10:20", "Asia/Tokyo");

    expect(tokyo.utc(true).toISOString()).toBe("2024-05-15T10:20:00.000Z");
    expect(tokyo.utc().toISOString()).toBe("2024-05-15T01:20:00.000Z");
    expect(tokyo.utc(false).$e).toBe(tokyo.$e);
    // NOTE: The system's time zone (`TZ`, `YUGA_TZ` in the nightly run).
    expect(tokyo.local().format()).toBe(
      Temporal.ZonedDateTime.from("2024-05-15T10:20[Asia/Tokyo]")
        .withTimeZone(Temporal.Now.timeZoneId())
        .toString({ timeZoneName: "never" })
    );
    expect(tokyo.local().$e).toBe(tokyo.$e);
  });

  it("should keep the locale", () => {
    const french = yuga.tz("2024-05-15 10:20", "Asia/Tokyo").locale("fr");

    for (const result of [french.utc(), french.utc(true), french.local(), french.tz("UTC")]) {
      expect(result.localeName).toBe("fr");
    }
  });

  it("should treat UTC as a time zone of its own", () => {
    const instance = yuga("2024-05-15T10:20-04:00").utc();

    expect(instance.$z).toBe("UTC");
    expect(instance.offset).toBe("+00:00");
    expect(instance.format()).toBe("2024-05-15T14:20:00Z");
    expect(instance.toTemporal().timeZoneId).toBe("UTC");
    expect(instance.tz("UTC").$e).toBe(instance.$e);
  });
});

describe("Caches", () => {
  it("should read instances converted between time zones", () => {
    const instance = yuga("2024-05-15 10:20");
    const results = [
      instance.tz("Asia/Tokyo"),
      instance.tz("Australia/Lord_Howe", true),
      instance.utc(),
      instance.utc(true),
      instance.utc().local(),
      instance.locale("fr"),
      yuga.tz("2024-05-15 10:20", "Pacific/Chatham"),
      yuga.tz("2024-05-15 10:20", "DD", "Asia/Kathmandu"),
    ];

    for (const result of results) {
      expect(fieldsOf(read(result)).every(Number.isInteger)).toBe(true);
      expect(utcOffsetOf(read(result)) + read(result).weekOfYear + read(result).quarter).toBeTypeOf(
        "number"
      );
      expect(read(result).format("YYYY-MM-DD HH:mm Z")).toBeTypeOf("string");
    }
  });

  it("should give each instance its own zoned date time, whatever was read before", () => {
    const instance = Object.freeze(yuga.tz("2024-05-15 10:20", "Asia/Kathmandu"));
    const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20+05:45[Asia/Kathmandu]");
    const utc = zoned.withTimeZone("UTC");
    // NOTE: In turns, so each read follows one of another instance.
    const reads = [
      [instance, zoned],
      [instance.add(1, "h"), zoned.add({ hours: 1 })],
      [instance, zoned],
      [instance.clone(), zoned],
      [yuga(instance, { zone: "UTC" }), utc],
      [yuga(instance), zoned],
      [new Proxy(instance, {}), zoned],
      [yuga(zoned, { zone: "UTC" }), utc],
      [yuga(null), null],
      [instance, zoned],
    ] as const;

    for (const [date, expected] of reads) {
      expect(date.$T?.toString()).toBe(expected?.toString());
      expect(date.toTemporal()?.toString()).toBe(expected?.toString());
    }
  });

  it("should keep at most 1000 time zone ids, whatever their casing", () => {
    const zone = "America/Argentina/Buenos_Aires";

    // NOTE: Time zones can be user input, Temporal reads any casing: 5000 spellings of one zone.
    for (let n = 0; n < 5000; n++) {
      const spelling = [...zone]
        .map((char, index) => ((n >> (index % 13)) & 1 ? char.toUpperCase() : char.toLowerCase()))
        .join("");

      expect(yuga.tz(0, spelling).timeZoneId).toBe(zone);
      expect(zoneIds.size).toBeLessThanOrEqual(1000);
    }
    expect(yuga.tz(0, "utc").timeZoneId).toBe("UTC");
    expect(yuga.tz(0, "ASIA/TOKYO").format("YYYY-MM-DD HH:mm Z")).toBe("1970-01-01 09:00 +09:00");
    // NOTE: Unknown time zones are still invalid, and never kept.
    for (let n = 0; n < 2000; n++) {
      expect(yuga.tz(0, `Asia/Nowhere_${n}`).isValid()).toBe(false);
      expect(zoneIds.has(`Asia/Nowhere_${n}`)).toBe(false);
    }
  });

  // NOTE: Every transition of the zones between 2010 and 2030, a millisecond on either side of it.
  const transitions: [number, string][] = [];

  for (const zone of arb.zones) {
    let zoned: Temporal.ZonedDateTime | null = at(Date.UTC(2010, 0, 1), zone);

    while (zoned && zoned.epochMilliseconds < Date.UTC(2030, 0, 1)) {
      const epoch = zoned.epochMilliseconds;

      transitions.push([epoch - 1, zone], [epoch, zone], [epoch + 1, zone]);
      zoned = zoned.getTimeZoneTransition("next");
    }
  }

  // NOTE: Looked up in a random order, so the cached offset window keeps changing.
  test.prop([fc.shuffledSubarray(transitions, { minLength: transitions.length })], { numRuns: 2 })(
    "should read the fields of epochs in any order across transitions",
    (checks) => {
      expect(checks.length).toBeGreaterThan(1000);

      for (const [epoch, zone] of checks) {
        const expected = at(epoch, zone);
        const instance = Yuga.create(epoch, expected.timeZoneId);

        expect(fieldsOf(instance)).toEqual(temporalFieldsOf(expected));
        expect(utcOffsetOf(instance)).toBe(Math.round(expected.offsetNanoseconds / 9e11) * 15);
      }
    }
  );
});

/**
 * The epoch of a date in any year (`Date.UTC` reads years 0-99 as 1900-1999).
 */
const yearsAt = (year: number, ...rest: number[]) => {
  const date = new Date(Date.UTC(2000, rest[0] ?? 0, ...rest.slice(1)));

  date.setUTCFullYear(year);

  return +date;
};

/**
 * `toISOString`, `toString`, `utcOffset` and the default templates of `format` are built from the
 * cached fields rather than `Date` and `Temporal`, compared against them (and the token loop).
 */
describe("Fast paths", () => {
  const zones = [
    undefined,
    "UTC",
    "America/New_York",
    "Europe/Berlin",
    "Asia/Kolkata",
    "America/St_Johns",
    "Australia/Lord_Howe",
    // NOTE: Offsets with seconds before standard time (local mean time, +00:19:32 and -00:44:30).
    "Europe/Amsterdam",
    "Africa/Monrovia",
    "+05:30",
  ];
  const epochs = [
    0,
    -1,
    1,
    8.64e15,
    -8.64e15,
    // NOTE: Around DST transitions in New York and Berlin.
    Date.UTC(2024, 2, 10, 6, 59, 59, 999),
    Date.UTC(2024, 2, 10, 7),
    Date.UTC(2024, 10, 3, 5, 30),
    Date.UTC(2024, 10, 3, 6, 30),
    Date.UTC(2024, 2, 31, 1),
    Date.UTC(2024, 9, 27, 0, 59, 59, 999),
    Date.UTC(1930, 5, 1, 12),
    ...[-271_821, -10_000, -1000, -1, 0, 1, 50, 99, 100, 999, 1000, 9999, 10_000, 275_760].flatMap(
      (year) => [yearsAt(year, 0, 1), yearsAt(year, 6, 15, 23, 59, 59, 999)]
    ),
  ].filter((epoch) => Math.abs(epoch) <= 8.64e15);
  const instancesOf = (epoch: number) =>
    zones.map((zone) => (zone ? yuga(epoch, { zone }) : yuga(epoch)));

  it("should build toISOString and toJSON the same as Date", () => {
    // NOTE: Consecutive days and back again, the date of the last day is cached.
    for (const epoch of [...epochs, ...epochs.toReversed(), 864e5 - 1, 864e5, -864e5, -864e5 - 1]) {
      for (const instance of instancesOf(epoch)) {
        expect(instance.toISOString()).toBe(new Date(epoch).toISOString());
        expect(instance.toJSON()).toBe(instance.toTemporal().toString());
      }
    }
  });

  // NOTE: Core writes the text of an ISO date itself, Temporal the text of the other calendars.
  test.prop([
    fc.integer({ min: -8.64e12, max: 8.64e12 }).map((seconds) => seconds * 1000),
    fc.oneof(fc.integer({ min: 0, max: 999 }), fc.constant(0)),
    fc.oneof(fc.integer({ min: 0, max: 999_999 }), fc.constant(0)),
    fc.constantFrom(...zones, "-00:45", "+23:59", "Asia/Calcutta", "Etc/GMT+12"),
  ])("should write toString as Temporal does", (seconds, milliseconds, nanoseconds, zone) => {
    for (const epoch of [seconds, seconds / 1000, seconds / 2000 - 3e12]) {
      const moment = Math.trunc(epoch) + milliseconds;

      if (Math.abs(moment) <= 8.64e15) {
        const instance = read(
          (zone ? yuga(moment, { zone }) : yuga(moment)).add(
            moment < 8.64e15 ? nanoseconds : 0,
            "ns"
          )
        );

        expect(instance.toString()).toBe(instance.toTemporal().toString());
      }
    }
  });

  it("should write toISOString of invalid instances as Invalid Date (Date throws)", () => {
    for (const instance of instancesOf(NaN)) {
      expect(instance.toISOString()).toBe("Invalid Date");
      expect(instance.toISOString(true)).toBe("Invalid Date");
      expect(instance.toJSON()).toBeNull();
    }
  });

  it("should format the default templates the same as the token loop", () => {
    for (const epoch of epochs) {
      for (const instance of instancesOf(epoch)) {
        // NOTE: The escaped `T` keeps these templates off the fast path.
        expect(instance.format()).toBe(
          instance.format(
            instance.$z === "UTC" ? "YYYY-MM-DD[T]HH:mm:ss[Z]" : "YYYY-MM-DD[T]HH:mm:ssZ"
          )
        );
        expect(instance.format("YYYY-MM-DDTHH:mm:ssZ")).toBe(
          instance.format("YYYY-MM-DD[T]HH:mm:ssZ")
        );
        expect(instance.format("YYYY-MM-DDTHH:mm:ss[Z]")).toBe(
          instance.format("YYYY-MM-DD[T]HH:mm:ss[Z]")
        );
      }
    }
    // NOTE: Local mean time (+05:53:28) is rounded to 15 minutes, the same as Day.js.
    expect(yuga.tz("0050-01-31 10:20", "Asia/Kolkata").format()).toBe("0050-01-31T10:20:00+06:00");
    expect(yuga.tz(NaN, "Asia/Kolkata").format()).toBe("Invalid Date");
  });

  it("should format the default template the same as Day.js", () => {
    for (const epoch of epochs.filter((value) => value > yearsAt(100) && value < yearsAt(9999))) {
      expect(yuga(epoch).format()).toBe(dayjs(epoch).format());
    }
  });

  it("should get utcOffset from the cached fields", () => {
    for (const epoch of epochs) {
      for (const instance of instancesOf(epoch)) {
        const exact = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(
          instance.timeZoneId
        ).offsetNanoseconds;
        // NOTE: The system's time zone reads the offset off `Date`, which truncates one in seconds
        // to minutes (Los Angeles's local mean time, -07:52:58, is -07:52), then both are rounded
        // to 15 minutes.
        const offset = instance.$z ? exact : Math.trunc(exact / 6e10) * 6e10;

        expect(utcOffsetOf(instance)).toBe(-Math.round(-offset / 9e11) * 15 + 0);
      }
    }
    for (const instance of instancesOf(NaN)) expect(utcOffsetOf(instance)).toBeNaN();
  });

  it("should format toString in time zones as Temporal does", () => {
    for (const epoch of epochs) {
      for (const instance of instancesOf(epoch).filter(({ $z }) => $z)) {
        const zoned = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(
          instance.timeZoneId
        );

        expect(instance.toString()).toBe(zoned.toString());
      }
    }
    expect(yuga.tz(Date.UTC(1930, 5, 1, 12), "Africa/Monrovia").toString()).toBe(
      "1930-06-01T11:15:30-00:45[Africa/Monrovia]"
    );
    expect(yuga.tz(NaN, "Europe/Berlin").toString()).toBe("Invalid Date");
  });
});

describe("Other calendars", () => {
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.456[America/New_York]");

  it.each(["hebrew", "japanese", "persian"])(
    "should not read %s dates, date times and zoned ones without chronology",
    (calendar) => {
      for (const value of [
        zoned.toPlainDate().withCalendar(calendar),
        zoned.toPlainDateTime().withCalendar(calendar),
        zoned.withCalendar(calendar),
      ]) {
        const instance = yuga(value, { utc: true });

        expect(instance.isValid()).toBe(false);
        expect(Reflect.get(instance, "reason")).toBe("unknown-calendar");
      }
    }
  );

  it("should keep the sub-millisecond part of zoned date times", () => {
    const precise = zoned.add({ microseconds: 789, nanoseconds: 12 });

    expect(yuga(precise).toTemporal().equals(precise)).toBe(true);
  });
});

/**
 * Checks the unit fields and the formatted wall clock of an epoch in a time zone against Temporal.
 */
const checkFields = (epoch: number, zone: string) => {
  const instance = <Types.Yuga<"format">>Yuga.create(epoch, zone);
  const expected = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);

  expect([epoch, zone, fieldsOf(instance)]).toEqual([epoch, zone, temporalFieldsOf(expected)]);
  expect([epoch, zone, instance.format("YYYY-MM-DD[T]HH:mm:ss.SSS")]).toEqual([
    epoch,
    zone,
    expected.toPlainDateTime().toString({ fractionalSecondDigits: 3 }),
  ]);
};

describe("offsets of several time zones in turn", () => {
  // NOTE: Each time zone keeps the window of its last lookup (see `offsetWindowOf`), so a lookup in
  // one must not answer for another: New York and Berlin change on different days, Tokyo never
  // does, and Casablanca changes four times a year around Ramadan (transition-dense buckets).
  const turns = ["America/New_York", "Asia/Tokyo", "Africa/Casablanca", "Europe/Berlin"];
  const lookup = fc.tuple(
    fc.oneof(
      arb.epoch({ edges: false }),
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
      // NOTE: Around Casablanca's changes of 2024 (out of +01:00 on March 10th, back on April 14th).
      fc.integer({ min: Date.UTC(2024, 2, 9), max: Date.UTC(2024, 3, 16) })
    ),
    fc.constantFrom(...turns)
  );
  test.prop([fc.array(lookup, { minLength: 2, maxLength: 40 })], { numRuns: 200 })(
    "should read the fields of every lookup the same as Temporal",
    (lookups) => {
      for (const [epoch, zone] of lookups) checkFields(epoch, zone);
      // NOTE: Again backwards, every window is cached now and each lookup follows another zone's.
      for (const [epoch, zone] of lookups.toReversed()) checkFields(epoch, zone);
    }
  );

  test.prop([arb.epoch({ edges: false })], { numRuns: 200 })(
    "should read the same epoch in every time zone, one after the other",
    (epoch) => {
      for (const zone of [...turns, ...turns.toReversed()]) checkFields(epoch, zone);
    }
  );

  it("should keep each time zone's last window apart around a change of one of them", () => {
    // NOTE: An hour either side of New York's spring forward (2024-03-10T07:00Z), Berlin and
    // Casablanca (which changed the same day, at 02:00Z) between each.
    const change = Date.UTC(2024, 2, 10, 7);

    for (const epoch of [change - 36e5, change - 1, change, change + 36e5, change - 1, change]) {
      for (const zone of turns) checkFields(epoch, zone);
    }
  });
});

const exact = (instance: Types.Yuga) => instance.toTemporal().epochNanoseconds;

describe("Nanoseconds", () => {
  const nano = valid(base.with(bounds, get, iso));

  it("should read the digits of a string", () => {
    const instance = nano("2024-05-15T10:20:30.123456789Z");

    expect([instance.millisecond, instance.microsecond, instance.nanosecond]).toEqual([
      123, 456, 789,
    ]);
    expect(instance.get("microseconds")).toBe(456);
    expect(instance.get("ns")).toBe(789);
  });

  it("should drop the digits after the ninth", () => {
    expect(nano("2024-05-15T10:20:30.1234567899Z").toISOString()).toBe(
      "2024-05-15T10:20:30.123456789Z"
    );
  });

  it.each([
    ["2024-05-15T10:20:30.1234Z", "2024-05-15T10:20:30.1234Z"],
    ["2024-05-15T10:20:30.000000001Z", "2024-05-15T10:20:30.000000001Z"],
    ["2024-05-15T10:20:30.120000+02:00", "2024-05-15T08:20:30.120Z"],
    ["1969-12-31T23:59:59.999999999Z", "1969-12-31T23:59:59.999999999Z"],
    ["-000001-01-01T00:00:00.0000015Z", "-000001-01-01T00:00:00.0000015Z"],
    ["2024-12-31T23:59:60.5000001Z", "2024-12-31T23:59:59.5000001Z"],
  ])("should print %s as %s", (text, expected) => {
    expect(nano(text).toISOString()).toBe(expected);
    expect(nano(text).toJSON()).toBe(nano(text).toTemporal().toString());
    expect(exact(nano(expected))).toBe(exact(nano(text)));
  });

  it("should print them at the offset", () => {
    const instance = nano("2024-05-15T10:20:30.000001Z").tz("Asia/Kolkata");

    expect(instance.toISOString(true)).toBe("2024-05-15T15:50:30.000001+05:30");
  });

  it("should keep them in every date made from another", () => {
    const instance = nano("2024-05-15T10:20:30.123456789Z");
    const copies = [
      instance.clone(),
      instance.utc(),
      instance.local(),
      instance.tz("Asia/Tokyo"),
      instance.tz("Asia/Tokyo", true),
      instance.add(1, "year"),
      instance.add(1, "day"),
      instance.subtract(5, "ms"),
      nano(instance),
      nano.tz(instance, "Asia/Tokyo"),
      nano.utc(instance),
    ];

    expect(copies.map((copy) => [copy.microsecond, copy.nanosecond])).toEqual(
      copies.map(() => [456, 789])
    );
  });

  it("should read and give back Temporal values as they are", () => {
    const zoned = Temporal.ZonedDateTime.from("1969-07-20T20:17:40.000000001+00:00[UTC]");

    expect(nano(zoned).toTemporal().equals(zoned)).toBe(true);
    expect(exact(nano(zoned.toInstant()))).toBe(zoned.epochNanoseconds);
  });

  it("should have none in numbers, dates and invalid instances", () => {
    for (const instance of [nano(1.5), nano(new Date(1))]) {
      expect([instance.microsecond, instance.nanosecond]).toEqual([0, 0]);
    }

    for (const instance of [nano("x"), read(nano("2024-05-15T10:20:30.1234567Z").add(NaN, "ns"))]) {
      expect([instance.microsecond, instance.nanosecond]).toEqual([NaN, NaN]);
      expect(instance.toTemporal()).toBeNull();
    }
  });

  it("should end at the last moment of the range", () => {
    const last = nano(8.64e15);

    expect(last.add(1, "ns").isValid()).toBe(false);
    expect(last.subtract(1, "ns").toISOString()).toBe("+275760-09-12T23:59:59.999999999Z");
  });

  it("should be invalid past the last moment, by any unit", () => {
    const last = nano("+275760-09-12T23:59:59.999999999Z");

    for (const moved of [last.add(1, "ms"), last.add(1, "day"), last.subtract(-1, "ms")]) {
      expect(moved.isValid()).toBe(false);
    }
  });

  const create = (epoch: number, nanoseconds: number) =>
    nano(0).constructor.create(epoch, "UTC", undefined, undefined, nanoseconds);

  it("should create from nanoseconds within the millisecond only", () => {
    expect(create(0, 999_999).toISOString()).toBe("1970-01-01T00:00:00.000999999Z");
    expect(create(0, -0).nanosecond).toBe(0);
    expect(create(8.64e15, 0).isValid()).toBe(true);
    expect(create(8.64e15, 1).isValid()).toBe(false);

    for (const nanoseconds of [NaN, 1.5, -1, 1e6, 1e9, Infinity, 2 ** 32]) {
      const instance = create(0, nanoseconds);

      expect(instance.isValid()).toBe(false);
      expect(instance.toTemporal()).toBeNull();
    }
  });

  it("should add fractions down to a nanosecond", () => {
    const instance = nano("2024-05-15T00:00:00Z");

    expect(instance.add(1.5, "us").toISOString()).toBe("2024-05-15T00:00:00.0000015Z");
    expect(instance.add(2.7, "ns").toISOString()).toBe("2024-05-15T00:00:00.000000003Z");
    expect(instance.subtract(1n, "nanosecond").toISOString()).toBe(
      "2024-05-14T23:59:59.999999999Z"
    );
  });

  const zones = ["UTC", "America/New_York", "Australia/Lord_Howe", "Europe/Dublin", "Asia/Kolkata"];
  // NOTE: Around the transitions of 2024 too, and before 1970.
  const moment = fc.tuple(
    fc.oneof(
      fc.bigInt({ min: -2_000_000_000_000_000_000n, max: 4_000_000_000_000_000_000n }),
      fc
        .tuple(
          fc.constantFrom(
            "2024-03-10T07:00:00Z",
            "2024-11-03T06:00:00Z",
            "2024-04-06T15:00:00Z",
            "1969-10-26T06:00:00Z"
          ),
          fc.bigInt({ min: -7_200_000_000_000n, max: 7_200_000_000_000n })
        )
        .map(([text, by]) => Temporal.Instant.from(text).epochNanoseconds + by)
    ),
    fc.constantFrom(...zones)
  );

  test.prop([moment, fc.integer({ min: -1e9, max: 1e9 })], { numRuns: 300 })(
    "should read, add, compare, print and read back as Temporal does",
    ([epochNanoseconds, zone], amount) => {
      const expected = new Temporal.ZonedDateTime(epochNanoseconds, zone);
      const instance = nano(expected);

      expect(exact(instance)).toBe(epochNanoseconds);
      expect([instance.millisecond, instance.microsecond, instance.nanosecond]).toEqual([
        expected.millisecond,
        expected.microsecond,
        expected.nanosecond,
      ]);
      expect(exact(nano(instance.toISOString()))).toBe(epochNanoseconds);
      expect(exact(nano(instance.toISOString(true)))).toBe(epochNanoseconds);
      expect(exact(nano(expected.toString()))).toBe(epochNanoseconds);

      for (const [unit, duration] of [
        ["ns", { nanoseconds: amount }],
        ["us", { microseconds: amount }],
      ] as const) {
        const moved = read(instance.add(amount, unit));

        expect(exact(moved)).toBe(expected.add(duration).epochNanoseconds);
        expect(moved.isBefore(instance)).toBe(amount < 0);
        expect(moved.isAfter(instance)).toBe(amount > 0);
        expect(moved.isSame(instance)).toBe(amount === 0);
        expect(moved.isSameOrBefore(expected)).toBe(amount <= 0);
        expect(moved.isSameOrAfter(expected.toString())).toBe(amount >= 0);
        expect(moved.isSame(instance, unit)).toBe(amount === 0);
      }

      const floor = expected.round({ smallestUnit: "microsecond", roundingMode: "floor" });

      expect(exact(instance.startOf("us"))).toBe(floor.epochNanoseconds);
      expect(exact(instance.endOf("us"))).toBe(floor.epochNanoseconds + 999n);
      expect(exact(instance.startOf("ns"))).toBe(epochNanoseconds);

      for (const unit of ["second", "minute", "hour", "day"] as const) {
        const start = instance.startOf(unit);
        const end = instance.endOf(unit);

        expect(exact(start) % 1_000_000n).toBe(0n);
        expect((exact(end) + 1n) % 1_000_000n).toBe(0n);
        expect(instance.isSame(start, unit)).toBe(true);
        expect(start.isSameOrBefore(instance)).toBe(true);
        expect(end.isSame(instance, unit)).toBe(true);
        expect(end.add(1, "ns").isAfter(instance, unit)).toBe(true);
      }
    }
  );
});

const readText = (text: string, zone?: string) =>
  <Types.Yuga>(<object>core(text, zone === undefined ? {} : { zone }));
const reasonOf = (text: string) => Reflect.get(readText(text), "reason");

describe("Text follows Temporal (#735)", () => {
  const zones = [...Intl.supportedValuesOf("timeZone"), "UTC", "+05:30", "-03:00", "+14:00"];
  const epochs = [
    "1850-06-15T12:00:00Z",
    "1900-01-01T00:00:00.1Z",
    "1969-12-31T23:59:59.999999999Z",
    "2024-05-15T10:20:30Z",
    "-000001-03-01T10:20:30.000001Z",
    "+012024-03-01T10:20:30.12345Z",
    // NOTE: A day inside the range: at its very ends Temporal refuses its own text of some zones.
    "-271821-04-22T00:00:00Z",
    "+275760-09-11T00:00:00Z",
  ].map((text) => Temporal.Instant.from(text).epochNanoseconds);

  it("should write and read back every zone as Temporal does", () => {
    for (const zone of zones) {
      for (const epoch of epochs) {
        const zoned = new Temporal.ZonedDateTime(epoch, zone);
        const written = core(zoned);
        const text = written.toString();
        const back = readText(text);

        expect(text).toBe(written.toTemporal().toString());
        expect(written.toJSON()).toBe(text);
        expect([text, back.isValid()]).toEqual([text, true]);
        expect([text, back.toTemporal().epochNanoseconds]).toEqual([text, epoch]);
        expect([text, back.timeZoneId]).toEqual([text, written.timeZoneId]);
        expect(Temporal.ZonedDateTime.from(text).epochNanoseconds).toBe(epoch);
      }
    }
  });

  it.each([1, 12, 123, 1234, 12_345, 123_456, 1_234_567, 12_345_678, 123_456_789])(
    "should read back the fraction %d",
    (nanoseconds) => {
      const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:00[Europe/Paris]").add({
        nanoseconds,
      });
      const back = readText(zoned.toString());

      expect(back.toString()).toBe(zoned.toString());
      expect(back.toTemporal().equals(zoned)).toBe(true);
    }
  );

  it.each([
    ["America/New_York", "2024-11-03T01:30:00"],
    ["Europe/London", "2024-10-27T01:30:00"],
    ["Australia/Lord_Howe", "2024-04-07T01:45:00"],
  ])("should read back both passes of a repeated hour in %s", (zone, wall) => {
    for (const disambiguation of ["earlier", "later"] as const) {
      const zoned = Temporal.PlainDateTime.from(wall).toZonedDateTime(zone, { disambiguation });

      expect(readText(zoned.toString()).valueOf()).toBe(zoned.epochMilliseconds);
    }
  });

  it("should put the moment in a zone asked for", () => {
    const date = readText("2024-05-15T10:00:00-04:00[America/New_York]", "Asia/Tokyo");

    expect(date.toString()).toBe("2024-05-15T23:00:00+09:00[Asia/Tokyo]");
  });

  it.each([
    "2024-05-15T10:00:00-04:00[America/New_York]",
    "2024-05-15T10:00[America/New_York]",
    "2024-05-15[Europe/Paris]",
    "20240515T1000[Europe/Paris]",
    "2024-05-15T10:00Z[America/New_York]",
    "2024-05-15T10:00:00[!America/New_York]",
    "2024-05-15T10:00:00[America/New_York][u-ca=iso8601]",
    "2024-05-15T10:00:00[America/New_York][foo=bar]",
    "2024-05-15T10:00:00[America/New_York][!foo=bar]",
    "2024-05-15T10:00:00+05:00[America/New_York]",
    "2024-05-15T10:00:00[America/New_York][Europe/Paris]",
    "2024-05-15T10:00:00[America/New_York",
    "2024-13-15T10:00:00[America/New_York]",
    "2024-05-15T25:00:00[UTC]",
    "-000000-05-15T10:00:00[UTC]",
    "2024-05-15T10:00:00[]",
    "nope[UTC]",
    "[UTC]",
    "2024-05-15T10:00:00Z[u-ca=iso8601]",
  ])("should accept what Temporal accepts: %s", (text) => {
    let zoned: Temporal.ZonedDateTime | undefined;

    try {
      zoned = Temporal.ZonedDateTime.from(text);
    } catch {}

    const date = readText(text);

    expect(date.isValid()).toBe(!!zoned);
    expect(date.valueOf()).toBe(zoned ? zoned.epochMilliseconds : Number.NaN);
    expect(String(date)).toBe(zoned ? zoned.toString() : "Invalid Date");
  });

  it("should say why annotated text is invalid", () => {
    expect(reasonOf("2024-05-15T10:00[No/Zone]")).toBe("unknown-zone");
    expect(reasonOf("2024-05-15T10:00[UTC][u-ca=hebrew]")).toBe("unknown-calendar");
    expect(reasonOf("2024-05-15T10:00+05:00[America/New_York]")).toBe("unreadable");
  });

  it("should print toLocaleString as Temporal, with spaces for narrow ones", () => {
    const date = <Types.Yuga>(<object>core.tz("2024-05-15 10:00", "America/New_York"));
    const zoned = date.toTemporal();

    for (const [tags, options] of <const>[
      ["en-US", undefined],
      ["he-IL", { dateStyle: "full" }],
      ["de", { hour: "2-digit" }],
    ]) {
      expect(date.toLocaleString(tags, options)).toBe(
        zoned.toLocaleString(tags, options).replaceAll("\u202f", " ")
      );
    }

    expect(date.toLocaleString()).toBe(date.toLocaleString("en"));
    expect(date.toLocaleString("en", { timeZone: "Asia/Tokyo" })).toBe(date.toString());
    expect(date.toLocaleString("not a locale!")).toBe(date.toString());
    expect(<Types.Yuga>(<object>core(Number.NaN))).toHaveProperty("isValid");
    expect((<Types.Yuga>(<object>core(Number.NaN))).toLocaleString("de")).toBe("Invalid Date");
  });
});
