import { conversions } from "@/addons/conversions/index.js";
import { toObject } from "@/addons/to-object/index.js";

import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { duration } from "@/addons/duration/index.js";
import { interval } from "@/addons/interval/index.js";
import { format } from "@/addons/format/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import arraySupportPlugin from "dayjs/plugin/arraySupport.js";
import objectSupportPlugin from "dayjs/plugin/objectSupport.js";
import quarterPlugin from "dayjs/plugin/quarterOfYear.js";
import utcPlugin from "dayjs/plugin/utc.js";
import { fc, test } from "@fast-check/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import bigIntSupportPlugin from "dayjs/plugin/bigIntSupport.js";
import { read, valid } from "../shared/valid.js";

const readObject = (object: object) =>
  base
    .with(
      customParseFormat,
      inputs
    )(object as never)
    .format("YYYY-MM-DD HH:mm:ss.SSS");

/**
 * An array of Day.js's (months from 0) as yugajs takes it (from 1).
 */
const oneBased = (array: number[]) => array.map((value, i) => (i === 1 ? value + 1 : value));

describe("arrays and objects", () => {
  dayjs.extend(utcPlugin);
  dayjs.extend(quarterPlugin);
  dayjs.extend(arraySupportPlugin);
  dayjs.extend(objectSupportPlugin);

  const yuga = valid(base.with(customParseFormat, inputs, inputs, bounds));

  afterEach(() => {
    vi.useRealTimers();
  });

  const now = new Date(2024, 4, 15, 10, 20, 30, 40);

  /**
   * Arrays where Day.js and yugajs agree (years 0-99 are tested apart).
   */
  const arrays: number[][] = [
    [2024],
    [2024, 0],
    [2024, 4],
    [2024, 4, 15],
    [2024, 4, 15, 10],
    [2024, 4, 15, 10, 20],
    [2024, 4, 15, 10, 20, 30],
    [2024, 4, 15, 10, 20, 30, 40],
    [2024, 0, 1, 24],
    [2024, 0, 1, 0, 61, 61, 1001],
    [2024, 1, 29],
    [2024, 2, 10, 2, 30],
    [2024, 10, 3, 1, 30],
    [1969, 11, 31, 23, 59],
    [100, 0, 1],
    [1900, 0, 1],
    [2024.7, 4.9, 15.2],
    [NaN],
    [2024, NaN],
    [2024, 4, 15, 10, 20, 30, 40, 99, 99],
  ];

  describe("inputs", () => {
    // NOTE: Each array is one argument: a row that is an array is spread, `%j` would print only its
    // first number and the arrays that start with 2024 would share a title.
    it.each(arrays.map((array) => [array]))("%j is the same as Day.js", (array) => {
      expect(yuga(oneBased(array)).valueOf()).toBe(dayjs(array as never).valueOf());
      expect(yuga(oneBased(array)).isValid()).toBe(dayjs(array as never).isValid());
    });

    it.each(arrays.map((array) => [array]))("%j in UTC is the same as Day.js", (array) => {
      expect(yuga.utc(oneBased(array)).valueOf()).toBe(dayjs.utc(array as never).valueOf());
      expect(yuga(oneBased(array), { utc: true }).valueOf()).toBe(
        dayjs.utc(array as never).valueOf()
      );
    });

    it.each([
      [[2024, 13], "2024-12-01"],
      [[2024, 14, 1], "2024-12-01"],
      [[2024, 1, 32], "2024-01-31"],
      [[2023, 2, 29], "2023-02-28"],
      [[2024, 4, 31], "2024-04-30"],
    ])("constrains %j to %s", (array, expected) => {
      expect(yuga(array).format("YYYY-MM-DD")).toBe(expected);
    });

    it.each([[[2024, 0]], [[2024, -1, 1]], [[2024, 1, 0]]])("is invalid for %j", (array) => {
      expect(yuga(array).isValid()).toBe(false);
    });

    it("[] is now, partial arrays default to the start", () => {
      vi.useFakeTimers();
      vi.setSystemTime(now);

      expect(yuga([]).valueOf()).toBe(now.getTime());
      expect(yuga([]).valueOf()).toBe(dayjs([] as never).valueOf());
      expect(yuga.utc([]).valueOf()).toBe(now.getTime());
      expect(yuga([2024, 5]).format()).toBe(dayjs([2024, 4] as never).format());
      expect(yuga([2024, 5]).format("YYYY-MM-DD HH:mm:ss.SSS")).toBe("2024-05-01 00:00:00.000");
    });

    it("[year] is the same as the string of the year", () => {
      for (const year of [1970, 1999, 2024, 2100, 9999]) {
        expect(yuga([year]).valueOf()).toBe(yuga(String(year)).valueOf());
        expect(yuga([year]).valueOf()).toBe(dayjs(String(year)).valueOf());
        expect(yuga.utc([year]).valueOf()).toBe(Date.UTC(year, 0, 1));
      }
    });

    it("reads years 0-99 as written (Day.js reads them as 19xx)", () => {
      expect(yuga([50, 1, 1]).year).toBe(50);
      expect(dayjs([50, 0, 1] as never).year()).toBe(1950);
      expect(yuga([0, 12, 31, 23, 59]).format("YYYY-MM-DD HH:mm")).toBe("0000-12-31 23:59");
      expect(yuga([99, 12, 31, 24]).format("YYYY-MM-DD")).toBe("0100-01-01");
      expect(yuga([5]).format("YYYY-MM-DD")).toBe("0005-01-01");
      expect(yuga.utc([50, 1, 1]).toISOString()).toBe("0050-01-01T00:00:00.000Z");
      expect(yuga.tz([50, 1, 1], "Asia/Tokyo").format("YYYY-MM-DD")).toBe("0050-01-01");
    });

    it("reads the wall clock in the time zone", () => {
      expect(yuga.tz([2024, 5, 15, 10], "Asia/Tokyo").toISOString()).toBe(
        "2024-05-15T01:00:00.000Z"
      );
      expect(yuga([2024, 5, 15, 10], { zone: "Europe/Paris" }).toISOString()).toBe(
        "2024-05-15T08:00:00.000Z"
      );
      expect(yuga.tz([2024, 5, 15, 10], "Asia/Tokyo").format("YYYY-MM-DD HH:mm Z")).toBe(
        "2024-05-15 10:00 +09:00"
      );
      // NOTE: Overflow and DST gaps (2024-03-10 02:30 doesn't exist in New York).
      expect(yuga.tz([2024, 12, 31, 24], "Asia/Tokyo").format("YYYY-MM-DD")).toBe("2025-01-01");
      expect(yuga.tz([2024, 3, 10, 2, 30], "America/New_York").format("HH:mm")).toBe("03:30");
    });

    it("is invalid for values out of range", () => {
      expect(yuga([NaN, 0]).isValid()).toBe(false);
      expect(yuga([2024, undefined as never]).isValid()).toBe(false);
      expect(yuga([300000, 1, 1]).isValid()).toBe(false);
      expect(yuga.tz([275760, 9, 14], "Asia/Tokyo").isValid()).toBe(false);
    });

    it("reads the wall clock of the first day of the range, the same as core", () => {
      // NOTE: The first valid epoch is -271821-04-20T00:00Z, 19:03:58 of the 19th in New York (its
      // offset is LMT, -4:56:02). reading the wall clock in UTC first was NaN here, before
      // the range.
      const wall = [-271821, 4, 19, 23];
      const date = yuga.tz(wall, "America/New_York");

      expect(date.isValid()).toBe(true);
      expect(date.valueOf()).toBe(
        yuga.$.fromWall([-271821, 3, 19, 23, 0, 0, 0], "America/New_York")
      );
      expect(date.format("YYYY-MM-DD HH:mm")).toBe("-271821-04-19 23:00");
      expect(
        yuga.tz({ year: -271821, month: 4, day: 19, hour: 23 }, "America/New_York").valueOf()
      ).toBe(date.valueOf());
      expect(yuga.tz([-271821, 4, 19, 18], "America/New_York").isValid()).toBe(false);
    });

    it("leaves other parsables alone", () => {
      expect(yuga("2024-05-15").valueOf()).toBe(dayjs("2024-05-15").valueOf());
      expect(yuga(now).valueOf()).toBe(now.getTime());
      expect(yuga(1715782830040).valueOf()).toBe(1715782830040);
      expect(yuga(yuga(now)).valueOf()).toBe(now.getTime());
      expect(yuga(null).isValid()).toBe(false);
      expect(yuga("15/05/2024", "DD/MM/YYYY").format("YYYY-MM-DD")).toBe("2024-05-15");
    });
  });

  type Values = Record<string, number | string>;

  /**
   * Objects where Day.js and yugajs agree (the date and month defaults depend on the fake now).
   */
  const objects: Values[] = [
    { year: 2024 },
    { year: 2024, month: 4 },
    { year: 2024, month: 4, date: 15 },
    {
      year: 2024,
      month: 4,
      date: 15,
      hour: 10,
      minute: 20,
      second: 30,
      millisecond: 40,
    },
    { year: 2024, month: 4, day: 15 },
    { year: 2024, month: 4, d: 15 },
    { y: 2024, M: 4, D: 15, h: 10, m: 20, s: 30, ms: 40 },
    {
      years: 2024,
      months: 4,
      days: 15,
      hours: 10,
      minutes: 20,
      seconds: 30,
      milliseconds: 40,
    },
    { Year: 2024, Month: 4, Date: 15 },
    { month: 4 },
    { month: 0 },
    { date: 3 },
    { day: 3 },
    { hour: 10 },
    { minute: 5 },
    { year: 2025 },
    { year: 2024, day: 20 },
    { month: 3, date: 20 },
    { year: 2024, hour: 25, minute: 61 },
    { year: 2024, month: 2, date: 10, hour: 2, minute: 30 },
    { year: 2024, month: 10, date: 3, hour: 1, minute: 30 },
    { year: "2024", month: "4", date: "15" },
    { year: 2024, hour: 10.9, minute: 5.5 },
  ];

  /**
   * An object of Day.js's (months from 0, `date` the day of the month) as yugajs takes it.
   */
  const asYuga = (values: Values): Values =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        /^(date|D)$/i.test(key) ? "day" : key,
        /^months?$/i.test(key) || key === "M" ? Number(value) + 1 : value,
      ])
    );

  describe("inputs", () => {
    it.each(objects)("%j is the same as Day.js", (values) => {
      vi.useFakeTimers();

      for (const system of [
        now,
        new Date(2024, 0, 31, 23, 59, 59),
        new Date(2023, 11, 31, 0, 0, 1),
      ]) {
        vi.setSystemTime(system);

        expect(yuga(asYuga(values) as never).valueOf()).toBe(dayjs(values as never).valueOf());
        expect(yuga.utc(asYuga(values) as never).valueOf()).toBe(
          dayjs.utc(values as never).valueOf()
        );
      }
    });

    it.each([
      [{ year: 2024, month: 13 }, "2024-12-01"],
      [{ year: 2024, month: 1, day: 32 }, "2024-01-31"],
      [{ year: 2023, month: 2, day: 29 }, "2023-02-28"],
      [{ year: 2024, month: 2, day: 30 }, "2024-02-29"],
    ])("constrains %o to %s", (values, expected) => {
      expect(yuga(values).format("YYYY-MM-DD")).toBe(expected);
    });

    it.each([
      { year: 2024, month: 0 },
      { year: 2024, month: -1 },
      { year: 2024, month: 1, day: 0 },
      { year: 2024, week: 3 },
      { year: 2024, quarter: 2 },
      { year: 2024, dayOfWeek: 2 },
      { year: 2024, date: 2 },
    ])("is invalid for %o", (values) => {
      expect(yuga(<never>values).isValid()).toBe(false);
    });

    it("{} is now", () => {
      vi.useFakeTimers();
      vi.setSystemTime(now);

      expect(yuga({}).valueOf()).toBe(now.getTime());
      expect(yuga({}).valueOf()).toBe(dayjs({}).valueOf());
      expect(yuga.utc({}).valueOf()).toBe(now.getTime());
    });

    it("fills what is above the greatest unit with now", () => {
      vi.useFakeTimers();
      vi.setSystemTime(now);

      expect(yuga({ hour: 10 }).format("YYYY-MM-DD HH:mm")).toBe("2024-05-15 10:00");
      expect(yuga({ month: 2 }).format("YYYY-MM-DD HH:mm")).toBe("2024-02-01 00:00");
      expect(yuga({ year: 2020 }).format("YYYY-MM-DD HH:mm")).toBe("2020-01-01 00:00");
    });

    it("uses the time zone of the instance, also for now", () => {
      vi.useFakeTimers();
      // NOTE: 2024-05-15 22:00 in New York, already the 16th in Tokyo.
      vi.setSystemTime(new Date("2024-05-15T22:00:00-04:00"));

      expect(yuga.tz({ hour: 1 }, "Asia/Tokyo").format("YYYY-MM-DD HH:mm Z")).toBe(
        "2024-05-16 01:00 +09:00"
      );
      expect(
        yuga({ year: 2024, month: 5, day: 15, hour: 10 }, { zone: "Europe/Paris" }).toISOString()
      ).toBe("2024-05-15T08:00:00.000Z");
    });

    it("reads the years 0-99 of an object as written (Day.js reads them as 19xx)", () => {
      expect(yuga({ year: 50, month: 1, day: 1 }).format("YYYY-MM-DD")).toBe("0050-01-01");
      expect(dayjs({ year: 50, month: 0, date: 1 }).year()).toBe(1950);
      expect(yuga.utc({ year: 99, month: 12, day: 31 }).toISOString()).toBe(
        "0099-12-31T00:00:00.000Z"
      );
      expect(yuga.tz({ year: 5 }, "Asia/Tokyo").format("YYYY-MM-DD")).toBe("0005-01-01");
    });

    it("is invalid out of range", () => {
      expect(yuga({ year: 300000 }).isValid()).toBe(false);
      expect(yuga({ year: 2024, hour: NaN }).isValid()).toBe(false);
      expect(yuga({ year: 2024, month: Infinity }).isValid()).toBe(false);
      expect(yuga({ year: 2024, day: Infinity }).isValid()).toBe(false);
      expect(yuga([2024, Infinity]).isValid()).toBe(false);
      expect(yuga([2024, 1, Infinity]).isValid()).toBe(false);
    });

    it("only reads plain objects", () => {
      class Own {
        year = 2024;
      }

      expect(yuga(new Own() as never).isValid()).toBe(false);
      expect(yuga(new Date(2024, 4, 15) as never).valueOf()).toBe(new Date(2024, 4, 15).getTime());
      expect(yuga(yuga("2024-05-15")).format("YYYY-MM-DD")).toBe("2024-05-15");
      expect(yuga(Temporal.PlainDate.from("2024-05-15")).format("YYYY-MM-DD")).toBe("2024-05-15");
      expect(
        yuga(Temporal.ZonedDateTime.from("2024-05-15T10:00[Asia/Tokyo]")).format("YYYY-MM-DD HH:mm")
      ).toBe("2024-05-15 10:00");
      expect(yuga.utc(Temporal.Instant.from("2024-05-15T10:00Z")).format("HH:mm")).toBe("10:00");
    });

    it("works together with arrays", () => {
      expect(yuga([2024, 5, 15]).valueOf()).toBe(yuga({ year: 2024, month: 5, day: 15 }).valueOf());
    });
  });

  const adds: Values[] = [
    { days: 1, hours: 2 },
    { day: 1 },
    { weeks: 1, days: 1 },
    { hours: 24, minutes: 59, seconds: 59, milliseconds: 1001 },
    { quarters: 2 },
    { month: "2", days: "3" },
    { months: NaN },
    {},
  ];

  const starts = [
    "2024-01-30T10:00:00",
    "2024-01-31T00:00:00",
    "2024-03-09T02:30:00",
    "2024-03-10T01:59:59",
    "2024-11-02T01:30:00",
    "2023-12-31T23:59:59.999",
    "2024-02-29T12:00:00",
  ];

  describe("inputs methods", () => {
    describe.each(starts)("%s", (start) => {
      it("should add a fraction of a calendar unit as core does", () => {
        expect(+yuga(start).add({ days: 0.5 })).toBe(+yuga(start).add(0.5, "day"));
        expect(+yuga(start).subtract({ months: 1.5 })).toBe(+yuga(start).subtract(1.5, "month"));
        expect(yuga(start).add({ days: 0.5 }).isValid()).toBe(true);
      });

      it.each(adds)("add(%j) and subtract(%j)", (values) => {
        expect(
          yuga(start)
            .add(values as never)
            .valueOf()
        ).toBe(
          dayjs(start)
            .add(values as never)
            .valueOf()
        );
        expect(
          yuga(start)
            .subtract(values as never)
            .valueOf()
        ).toBe(
          dayjs(start)
            .subtract(values as never)
            .valueOf()
        );
        expect(
          yuga
            .utc(start)
            .add(values as never)
            .valueOf()
        ).toBe(
          dayjs
            .utc(start)
            .add(values as never)
            .valueOf()
        );
      });
    });

    const moves: [zone: string, from: string, amounts: Values, to: string][] = [
      ["UTC", "2023-02-28T00:00", { years: 1, days: 1 }, "2024-02-29 00:00"],
      ["UTC", "2024-02-29T00:00", { years: 1, months: 1 }, "2025-03-29 00:00"],
      ["UTC", "2024-01-30T10:00", { months: 1, days: 1 }, "2024-03-01 10:00"],
      ["UTC", "2024-01-31T00:00", { years: 0.5, months: 1 }, "2024-08-29 12:00"],
      ["UTC", "2024-01-31T00:00", { quarters: 1, months: -1, days: 1 }, "2024-04-01 00:00"],
      ["UTC", "2024-01-01T00:00", { day: 0.5, days: 0.5 }, "2024-01-02 00:00"],
      ["America/New_York", "2024-03-09T02:30", { days: 1, months: 1 }, "2024-04-10 02:30"],
      ["America/New_York", "2024-03-09T02:30", { days: 1, hours: 1 }, "2024-03-10 04:30"],
    ];

    it.each(moves)("adds in one move in %s from %s, %j", (zone, from, amounts, to) => {
      const start = yuga.tz(from, zone);

      for (const values of [amounts, Object.fromEntries(Object.entries(amounts).toReversed())]) {
        const negated = Object.fromEntries(
          Object.entries(values).map(([key, value]) => [key, -value])
        );

        expect(start.add(values as never).format("YYYY-MM-DD HH:mm")).toBe(to);
        expect(start.subtract(negated as never).format("YYYY-MM-DD HH:mm")).toBe(to);
      }
    });

    it.each([
      { days: 1, months: NaN },
      { months: 1, days: Infinity },
      { days: 1, fortnights: 1 },
    ])("should be invalid for %o", (values) => {
      expect(read(yuga("2024-01-01").add(values)).isValid()).toBe(false);
      expect(read(yuga("2024-01-01").subtract(values)).isValid()).toBe(false);
    });

    it("keeps the instance, its time zone and locale", () => {
      const start = yuga.tz("2024-05-15T10:00:00", "Asia/Tokyo");

      expect(start.add({ days: 1 }).format("YYYY-MM-DD HH:mm Z")).toBe("2024-05-16 10:00 +09:00");
      expect(start.set({ hour: 1, minute: 2 }).format("HH:mm Z")).toBe("01:02 +09:00");
      expect(start.add({ days: 1 })).not.toBe(start);
      expect(start.format("HH:mm")).toBe("10:00");
    });

    it("leaves numbers, strings and invalid instances alone", () => {
      const text = "2024-01-31T10:00:00";
      const start = yuga(text);

      expect(start.add(1, "month").valueOf()).toBe(dayjs(text).add(1, "month").valueOf());
      expect(start.subtract(1, "day").valueOf()).toBe(dayjs(text).subtract(1, "day").valueOf());
      expect(start.set("hour", 3).hour).toBe(3);
      expect(start.add(1).valueOf()).toBe(dayjs(text).add(1).valueOf());
      expect(yuga(NaN).add({ days: 1 }).isValid()).toBe(false);
      expect(yuga(NaN).set({ hour: 1 }).isValid()).toBe(false);
    });

    // NOTE: Day.js ignores such a key and reads the rest. An object with one is from somewhere else
    // (a serialized Firestore timestamp), and half of it is a wrong date.
    it.each([
      { year: 2024, month: 4, foo: 5 },
      { bogus: 3 },
      { seconds: 1_700_000_000, nanoseconds: 0 },
      { _seconds: 1_700_000_000, _nanoseconds: 0 },
    ])("should be invalid for an object with a key that isn't a unit (%o)", (object) => {
      expect(yuga(object as never).isValid()).toBe(false);
      expect(
        yuga()
          .set(object as never)
          .isValid()
      ).toBe(false);
      // NOTE: As amounts, `seconds` and `nanoseconds` are units.
      if ("seconds" in object) return;
      expect(
        yuga()
          .add(object as never)
          .isValid()
      ).toBe(false);
      expect(
        yuga()
          .subtract(object as never)
          .isValid()
      ).toBe(false);
    });

    it("should ignore a key without a value", () => {
      expect(yuga({ year: 2024, month: 5, foo: undefined } as never).format("YYYY-MM-DD")).toBe(
        "2024-05-01"
      );
    });

    it("should read the objects of toObject() of Luxon", () => {
      expect(
        readObject({
          year: 2024,
          month: 5,
          day: 15,
          hour: 10,
          minute: 20,
          second: 30,
          millisecond: 40,
        })
      ).toBe("2024-05-15 10:20:30.040");
    });
  });
});

const negated = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([key, value]) => [key, -value]));

describe("an object of several units", () => {
  const factory = valid(base.with(inputs, duration, interval, chronology));
  const units = [
    "years",
    "quarters",
    "months",
    "weeks",
    "days",
    "hours",
    "minutes",
    "seconds",
    "milliseconds",
  ] as const;
  const zones = fc.constantFrom(
    "UTC",
    "America/New_York",
    "America/Santiago",
    "America/Havana",
    "Australia/Lord_Howe",
    "Europe/London",
    "Asia/Tehran",
    "Pacific/Apia"
  );
  const calendars = fc.constantFrom("iso8601", "hebrew", "chinese");
  // NOTE: 1900 to 2090, the chinese calendar of the engines is off far from the present.
  const epoch = fc.integer({ min: -2_208_988_800_000, max: 3_786_912_000_000 });
  /**
   * An object of some of the units in a random order, amounts of the calendar units from `amount`,
   * of the others whole.
   */
  const objects = (amount: fc.Arbitrary<number>) =>
    fc
      .shuffledSubarray([...units], { minLength: 1 })
      .chain((keys) =>
        fc.tuple(fc.constant(keys), ...keys.map((key) => (units.indexOf(key) < 5 ? amount : whole)))
      )
      .map(([keys, ...amounts]) =>
        Object.fromEntries(keys.map((key, index) => [key, amounts[index]!]))
      );
  const whole = fc.integer({ min: 0, max: 40 });
  // NOTE: Hebrew years of WebKit's Temporal differ between macOS and Linux (5805 has 354 days on
  // Linux, 355 in the others, see `webkit` in chronology-arithmetic.test.ts): not the oracle there.
  const webkit =
    typeof navigator !== "undefined" &&
    /AppleWebKit/.test(navigator.userAgent) &&
    !/Chrome/.test(navigator.userAgent);
  const trusted = calendars.filter((id) => !webkit || id !== "hebrew");
  test.prop([zones, trusted, epoch, objects(whole), fc.constantFrom(1, -1)], { numRuns: 300 })(
    "should add whole amounts as Temporal does",
    (zone, id, start, values, sign) => {
      const amounts = sign === 1 ? values : negated(values);
      const { quarters = 0, months = 0, ...rest } = amounts;
      const expected = Temporal.Instant.fromEpochMilliseconds(start)
        .toZonedDateTimeISO(zone)
        .withCalendar(id)
        .add({ ...rest, months: months + 3 * quarters }).epochMilliseconds;
      const instance = factory.tz(start, zone).chronology(id);

      expect(instance.add(amounts).valueOf()).toBe(expected);
      expect(instance.subtract(negated(amounts)).valueOf()).toBe(expected);
    }
  );

  test.prop(
    [
      zones,
      calendars,
      epoch,
      objects(fc.integer({ min: -1000, max: 1000 }).map((value) => value / 16)),
    ],
    { numRuns: 300 }
  )("should add fractions as a duration and an interval of them do", (zone, id, start, values) => {
    const instance = factory.tz(start, zone).chronology(id);
    const expected = read(instance.add(factory.duration(values))).valueOf();

    expect(instance.add(values).valueOf()).toBe(expected);
    expect(factory.interval({ start: instance, duration: values }).end.valueOf()).toBe(expected);
    expect(instance.subtract(negated(values)).valueOf()).toBe(expected);
  });
});

describe("an object with a NaN field", () => {
  it("is an invalid date, as the object of an invalid date is", () => {
    const yuga = valid(base.with(inputs, toObject));

    expect(yuga(yuga(NaN).toObject()).isValid()).toBe(false);
    expect(yuga({ year: NaN }).isValid()).toBe(false);
    expect(yuga({ year: 2024, month: 3, day: NaN }).isValid()).toBe(false);
    expect(yuga.utc({ year: 2024, month: 3, second: NaN }).isValid()).toBe(false);
  });
});

describe("bigint", () => {
  dayjs.extend(bigIntSupportPlugin);
  const yuga = valid(base.with(inputs, bounds, format, conversions));

  describe("BigInt support", () => {
    it.each([1715767200000n, 0n, -86400000n, 1715767200123n])("should parse %s ms", (value) => {
      expect(yuga(value).valueOf()).toBe(dayjs(value).valueOf());
      expect(yuga(value).valueOf()).toBe(Number(value));
      expect(yuga(value).format()).toBe(dayjs(value).format());
    });

    it.each([1715767200n, 0n, -86400n])("should parse %s Unix seconds", (value) => {
      expect(yuga.unix(value).valueOf()).toBe(dayjs.unix(value).valueOf());
      expect(yuga.unix(value).unix()).toBe(Number(value));
    });

    it("should be invalid out of range, without throwing", () => {
      expect(yuga(10n ** 30n).isValid()).toBe(false);
      expect(yuga(-(10n ** 30n)).isValid()).toBe(false);
    });

    it("should work with zones, options and comparisons", () => {
      expect(yuga(1715767200000n, { zone: "Asia/Tokyo" }).format("HH")).toBe("19");
      expect(yuga(1715767200000n).isSame(1715767200000n)).toBe(true);
      expect(yuga("2024-05-15").isBefore(1715767200000n)).toBe(
        dayjs("2024-05-15").isBefore(1715767200000)
      );
    });
  });
});

describe("an object with no own keys, with inputs", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is now even when an empty key is inherited or hidden", () => {
    const now = Date.UTC(2024, 4, 15, 12, 30);

    vi.useFakeTimers({ toFake: ["Date"], now });

    const factory = valid(base.with(inputs));
    const values = [
      Object.create({ "": 1 }),
      Object.defineProperty({}, "", { value: 1 }),
      new Proxy({}, { has: (_, key) => key === "" }),
    ];

    for (const value of values) expect(factory(value).valueOf()).toBe(now);
  });
});

// NOTE: The prototype of a plain object of another realm (`vm`, an iframe) is that realm's
// `Object.prototype`, in a browser and Node alike.
const foreignObject = (values: object) => Object.assign(Object.create(Object.create(null)), values);

describe("plain objects of another realm", () => {
  const factory = valid(base.with(inputs, bounds, format, conversions));

  it.each([
    ["of another realm", foreignObject],
    ["without a prototype", (values: object) => Object.assign(Object.create(null), values)],
  ])("should read one %s like this realm's", (_name, make) => {
    const object = make({ hour: 9 });
    const start = factory("2024-05-15T00:00:00");

    expect(factory(object).hour).toBe(9);
    expect(factory.utc(object).hour).toBe(9);
    expect(read(start.set(object)).format("YYYY-MM-DD HH")).toBe("2024-05-15 09");
    expect(read(start.add(object)).format("YYYY-MM-DD HH")).toBe("2024-05-15 09");
    expect(read(start.subtract(object)).format("YYYY-MM-DD HH")).toBe("2024-05-14 15");
  });

  it("should keep a class instance invalid, and not throw", () => {
    class Timestamp {
      hour = 9;
    }
    class Tagged {
      #tag = "Tagged";
      get [Symbol.toStringTag]() {
        return this.#tag;
      }
    }
    const object = <never>new Timestamp();

    expect(factory(<never>new Tagged()).isValid()).toBe(false);
    expect(
      factory()
        .add(<never>new Tagged())
        .isValid()
    ).toBe(false);
    expect(factory(object).isValid()).toBe(false);
    expect(factory().set(object).isValid()).toBe(false);
    expect(factory().add(object).isValid()).toBe(false);
    expect(factory().subtract(object).isValid()).toBe(false);
  });

  it("should be invalid, not throw, for a key named constructor", () => {
    expect(factory(<never>{ constructor: "hour", hour: 9 }).isValid()).toBe(false);
  });

  it("should still read null as a number", () => {
    const start = factory("2024-05-15T00:00:00");

    expect(start.add(<never>null).valueOf()).toBe(start.valueOf());
    expect(start.subtract(<never>null).valueOf()).toBe(start.valueOf());
    expect(start.set(<never>null).isValid()).toBe(false);
  });

  it("should still read a String object as a unit", () => {
    // oxlint-disable-next-line unicorn/new-for-builtins -- the object is what is tested.
    const unit = <never>new String("hour");

    expect(factory("2024-05-15T00:00:00").set(unit, 9).hour).toBe(9);
  });
});

describe("nanoseconds of inputs", () => {
  const nano = valid(base.with(inputs));

  it("should be read from Temporal.PlainDateTime and objects", () => {
    const text = "2024-05-15T10:00:00.123456789";

    expect(nano.utc(Temporal.PlainDateTime.from(text)).toISOString()).toBe(`${text}Z`);
    expect(nano.utc({ year: 2024, microsecond: 1001, ns: 2 }).toISOString()).toBe(
      "2024-01-01T00:00:00.001001002Z"
    );
    expect(nano.utc(text).set({ hour: 1, nanosecond: 2 }).toISOString()).toBe(
      "2024-05-15T01:00:00.123456002Z"
    );
    expect(nano.utc(text).add({ microseconds: 1 }).toISOString()).toBe(
      "2024-05-15T10:00:00.123457789Z"
    );
  });

  it("should add and subtract a fraction of a nanosecond to the nearest one, in both forms", () => {
    const start = nano.utc("2024-05-15T10:00:00Z");
    const later = "2024-05-15T10:00:00.000000002Z";
    const earlier = "2024-05-15T09:59:59.999999998Z";

    expect(start.add(1.7, "ns").toISOString()).toBe(later);
    expect(start.add({ nanoseconds: 1.7 }).toISOString()).toBe(later);
    expect(start.subtract(1.7, "ns").toISOString()).toBe(earlier);
    expect(start.subtract({ nanoseconds: 1.7 }).toISOString()).toBe(earlier);
  });
});

describe("adding seconds and nanoseconds together", () => {
  const amounts = valid(base.with(inputs));

  it("should add and subtract them, as add of each does", () => {
    const value = { seconds: 1, nanoseconds: 5 };

    expect(read(amounts.utc(0).add(value)).toISOString()).toBe("1970-01-01T00:00:01.000000005Z");
    expect(read(amounts.utc(0).subtract(value)).toISOString()).toBe(
      "1969-12-31T23:59:58.999999995Z"
    );
    expect(read(amounts.utc(0).set(value)).isValid()).toBe(false);
    expect(amounts(value).isValid()).toBe(false);
  });
});

// NOTE: The exact units as `BigInt` nanoseconds, against the three ways to add an object.
describe("an object, its duration and the end of an interval of it", () => {
  const nano = valid(base.with(duration, inputs, interval, conversions));
  const sizes = <const>{ hours: 36e11, minutes: 6e10, seconds: 1e9, ms: 1e6, us: 1e3, ns: 1 };
  const amount = fc.oneof(
    fc.integer({ min: -5, max: 5 }),
    fc.integer({ min: -1_000_000_000, max: 1_000_000_000 })
  );

  test.prop(
    [
      fc.integer({ min: 0, max: 2e9 }),
      fc.constantFrom("UTC", "America/Santiago", "Australia/Lord_Howe", "Europe/London"),
      fc.record({
        months: fc.integer({ min: -30, max: 30 }),
        days: fc.integer({ min: -90, max: 90 }),
      }),
      fc.record(
        { hours: amount, minutes: amount, seconds: amount, ms: amount, us: amount, ns: amount },
        { requiredKeys: [] }
      ),
      fc.boolean(),
    ],
    { numRuns: 500 }
  )("should agree to the nanosecond", (epoch, zone, calendar, time, reversed) => {
    const start = nano.tz(epoch * 1000, zone);
    const entries = Object.entries({ ...calendar, ...time });
    const values = Object.fromEntries(reversed ? entries.toReversed() : entries);
    let exact = 0n;

    for (const [key, value] of Object.entries(time))
      exact += BigInt(value) * BigInt(sizes[<keyof typeof sizes>key]);

    // NOTE: The calendar parts keep the wall clock, the rest is absolute time.
    const moved = read(start.add(calendar));
    const expected = moved.toInstant().epochNanoseconds + exact;
    const span = nano.duration(values);

    for (const end of [
      start.add(values),
      read(start.add(span)),
      nano.interval({ start, duration: span }).end,
      nano.interval({ start, duration: values }).end,
    ])
      expect(read(end).toInstant().epochNanoseconds).toBe(expected);
  });

  it("should not lose a fraction of a millisecond, a microsecond or a nanosecond", () => {
    const start = nano.utc(0);

    for (const [values, nanoseconds] of <const>[
      [{ ms: 1.5 }, 1_500_000n],
      [{ us: 1.5 }, 1500n],
      [{ hours: 100_000, ns: 1 }, 360_000_000_000_000_001n],
      [{ us: 9e15, ns: 1 }, 9_000_000_000_000_000_001n],
      [{ months: 1.5, ns: 1 }, 3_974_400_000_000_001n],
      [{ seconds: 1, nanoseconds: 5 }, 1_000_000_005n],
    ]) {
      expect(start.add(values).toInstant().epochNanoseconds).toBe(nanoseconds);
    }

    expect(start.add({ days: 0, ns: 0 })).toBe(start);
  });
});

describe("half nanoseconds added to dates", () => {
  const exact = valid(base.with(inputs, duration));
  const start = exact.utc("2024-05-15T10:00:00Z");

  it("should round away from zero in every form", () => {
    for (const [amount, unit, plural, text] of [
      [2.5, "ns", "nanoseconds", "10:00:00.000000003"],
      [-2.5, "ns", "nanoseconds", "09:59:59.999999997"],
      [1.0005, "us", "microseconds", "10:00:00.000001001"],
      [-1.0005, "us", "microseconds", "09:59:59.999998999"],
    ] as const) {
      const expected = `2024-05-15T${text}Z`;

      expect(start.add(amount, unit).toISOString()).toBe(expected);
      expect(read(start.add({ [plural]: amount })).toISOString()).toBe(expected);
      expect(read(start.add(exact.duration(amount, unit))).toISOString()).toBe(expected);
      expect(start.add(amount, unit).subtract(amount, unit).valueOf()).toBe(start.valueOf());
      expect(start.add(amount, unit).subtract(amount, unit).toISOString()).toBe(
        start.toISOString()
      );
    }
  });
});

describe("Reasons of inputs (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { inputs: addon } = await import("@/addons/inputs/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory([Number.NaN]), "unreadable"],
      [factory(10n ** 30n), "out-of-range"],
      [factory(Temporal.PlainDate.from("-271821-04-19")), "out-of-range"],
      [factory.tz([2024], "No/Zone"), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("a Temporal.Duration added or subtracted (#830)", () => {
  const zone = "America/New_York";
  const factories = <const>[
    ["inputs", valid(base.with(inputs, conversions))],
    ["inputs, duration", valid(base.with(inputs, duration, conversions))],
    ["duration, inputs", valid(base.with(duration, inputs, conversions))],
  ];
  const starts = [
    // NOTE: Around the DST changes of New York, in the gap and in the repeated hour.
    "2024-03-09T02:30:00-05:00",
    "2024-11-02T01:30:00-04:00",
    "2024-11-03T01:30:00-05:00",
    // NOTE: Month ends and a leap day.
    "2024-01-31T12:00:00-05:00",
    "2024-02-29T23:59:59.999999999-05:00",
  ];
  const amounts: Temporal.DurationLike[] = [
    { days: 1 },
    { hours: 24 },
    { days: 1, hours: 2 },
    { weeks: 1, minutes: -0 },
    { months: 1 },
    { months: 1, days: 1 },
    { years: 1, months: 1 },
    { years: 5, months: 1, weeks: 1, days: 1, hours: 1, minutes: 1, seconds: 1 },
    { years: 1, days: 0, hours: 25 },
    { milliseconds: 1, microseconds: 1500, nanoseconds: 2 },
    { nanoseconds: 1 },
    {},
  ];
  const cases = starts.flatMap((start) =>
    amounts.flatMap((amount) => {
      const span = Temporal.Duration.from(Object.keys(amount).length ? amount : { days: 0 });

      return [
        [start, span],
        [start, span.negated()],
      ] as const;
    })
  );

  it.each(factories)("should move a date as Temporal does, with %s", (_name, factory) => {
    const results = cases.map(([start, span]) => {
      const zoned = Temporal.Instant.from(start).toZonedDateTimeISO(zone);
      const date = read(
        factory
          .tz(zoned.epochNanoseconds / 1_000_000n, zone)
          .add(Number(zoned.epochNanoseconds % 1_000_000n), "ns")
      );
      const label = `${start} ${span.toString()}`;

      return {
        actual: [
          label,
          read(date.add(span)).toInstant().epochNanoseconds,
          read(date.subtract(span)).toInstant().epochNanoseconds,
        ],
        expected: [label, zoned.add(span).epochNanoseconds, zoned.subtract(span).epochNanoseconds],
      };
    });

    expect(results.map((result) => result.actual)).toEqual(
      results.map((result) => result.expected)
    );
  });

  it.each(factories)("should ignore a unit next to it, with %s", (_name, factory) => {
    const date = factory.utc("2024-05-15");
    const span = Temporal.Duration.from({ days: 1, hours: 2 });

    expect(read(date.add(span, "year")).toISOString()).toBe("2024-05-16T02:00:00.000Z");
    expect(read(date.subtract(span, "year")).toISOString()).toBe("2024-05-13T22:00:00.000Z");
  });

  it.each(factories)("should stay invalid or leave the range, with %s", (_name, factory) => {
    const span = Temporal.Duration.from({ days: 1 });
    const invalid = read(factory(Number.NaN));
    const far = Temporal.Duration.from({ years: 1_000_000 });

    expect(invalid.add(span).isValid()).toBe(false);
    expect(invalid.subtract(span).isValid()).toBe(false);
    expect(factory.utc("2024-05-15").add(far).isValid()).toBe(false);
    expect(factory.utc("2024-05-15").subtract(far).isValid()).toBe(false);
  });

  it("should move by more nanoseconds than a number counts one by one", () => {
    const date = base.with(inputs).utc("2024-05-15");

    for (const nanoseconds of [1322875372273000000, 9007199254740993000, 1e18 - 128]) {
      const span = Temporal.Duration.from({ nanoseconds });
      const moved = read(read(date).toTemporal().add(span)).epochNanoseconds;

      expect(read(read(date).add(span)).toTemporal().epochNanoseconds).toBe(moved);
      expect(read(read(date).add({ nanoseconds })).toTemporal().epochNanoseconds).toBe(moved);
    }
  });

  // NOTE: `node:vm` makes another realm, a browser has no such module.
  it.skipIf(typeof window !== "undefined")("should take one of another realm", async () => {
    const { runInNewContext } = await import("node:vm");
    const span = <Temporal.Duration>(
      runInNewContext("Temporal.Duration.from({ days: 1, hours: 2 })")
    );
    const date = read(base.with(inputs).utc("2024-05-15"));

    expect(read(date.add(span)).toISOString()).toBe("2024-05-16T02:00:00.000Z");
    expect(read(date.subtract(span)).toISOString()).toBe("2024-05-13T22:00:00.000Z");
  });
});
