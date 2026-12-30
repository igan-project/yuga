import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { round } from "@/addons/round/index.js";
import { yuga as base, type yuga as yugaType } from "@/index.js";
import { test } from "@fast-check/vitest";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import roundPlugin from "dayjs-plugin-round";
import * as fc from "fast-check";
import moment from "moment";
// @ts-expect-error -- Vite's `?raw` text import has no types here.
import momentRound from "moment-round/src/moment-round.js?raw";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { read, valid } from "../shared/valid.js";

dayjs.extend(utc);
dayjs.extend(roundPlugin);

// NOTE: moment-round is a script that `require`s Moment.js. In a browser, the `moment` Vite serves
// is the ESM build (see `vitest.config.ts`) and its `require` gets a namespace without `fn`, so the
// script is run here with the Moment.js the tests import.
new Function("require", <string>momentRound)(() => moment);

const yuga = valid(base.with(locales, format, round));
const zoned = (wall: string, zone: string) =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));

/**
 * The directions of `round` and Temporal's rounding modes they are.
 */
const directions = { round: "halfExpand", ceil: "ceil", floor: "floor" } as const;

const direction = fc.constantFrom("round", "ceil", "floor");

/**
 * The increments Temporal allows for each unit shorter than a day (the divisors of the next larger
 * unit, below it), and Temporal's name of the unit.
 */
const units = [
  ["ms", "millisecond", [1, 2, 4, 5, 8, 10, 20, 25, 40, 50, 100, 125, 200, 250, 500]],
  ["s", "second", [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30]],
  ["m", "minute", [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30]],
  ["h", "hour", [1, 2, 3, 4, 6, 8, 12]],
  ["d", "day", [1]],
] as const;

const unitAndIncrement = fc
  .constantFrom(...units)
  .chain(([short, long, increments]) =>
    fc.tuple(fc.constantFrom(short, long), fc.constantFrom(...increments), fc.constant(long))
  );

/**
 * Temporal's `ZonedDateTime#round` of an instance (the system's time zone is New York in tests).
 *
 * NOTE: Rounding to the day an instant at or after the next day's start (St. John's fell back from
 * 00:01 to 23:01 until 2010) isn't specified: the spec asserts it doesn't happen, so engines
 * differ. Node.js 26.13's V8 throws "outside the expected day bounds", 26.14's rounds the time
 * since the start by a 24-hour day past it, to the next day's start, before the instant. Such an
 * instant isn't given to `round` here: yugajs floors to the start of the day and ceils to the first
 * start of a day at or after the instant (found with Temporal's `startOfDay`, which is specified),
 * and rounds to one of them.
 */
const temporal = (
  instance: yugaType.Yuga,
  smallestUnit: string,
  roundingIncrement: number,
  roundingMode: string,
  zone?: string
): number | [number, number] => {
  // NOTE: With a `zone`, the instant and the zone are Temporal's own (not read from the instance).
  const dateTime = zone
    ? Temporal.Instant.fromEpochMilliseconds(+instance).toZonedDateTimeISO(zone)
    : instance.toTemporal();
  const date = dateTime.toPlainDate();
  const starts = [1, 2, 3].map(
    (days) => date.add({ days }).toZonedDateTime(dateTime.timeZoneId).epochMilliseconds
  );

  if (smallestUnit !== "day" || starts[0]! > instance.valueOf()) {
    return dateTime.round(<never>{ smallestUnit, roundingIncrement, roundingMode })
      .epochMilliseconds;
  }

  const floor = dateTime.startOfDay().epochMilliseconds;
  const ceil = starts.find((start) => start >= instance.valueOf())!;

  return roundingMode === "floor" ? floor : roundingMode === "ceil" ? ceil : [floor, ceil];
};

/**
 * Checks a rounded instance against Temporal's (`temporal`).
 */
const expectTemporal = (rounded: yugaType.Yuga, expected: number | [number, number]) => {
  if (typeof expected === "number") expect(+rounded).toBe(expected);
  else expect(expected).toContain(+rounded);
};

/**
 * Epochs within three hours of a transition of a time zone (between 1971 and 2037), the ones where
 * the wall clock and the epoch move apart.
 */
const nearTransition = (zone: string) =>
  fc
    .tuple(
      fc.integer({ min: Date.UTC(1971, 0, 1), max: Date.UTC(2037, 0, 1) }),
      fc.integer({ min: -108e5, max: 108e5 })
    )
    .map(([epoch, shift]) => {
      const next = Temporal.Instant.fromEpochMilliseconds(epoch)
        .toZonedDateTimeISO(zone)
        .getTimeZoneTransition("next");

      return (next ? next.epochMilliseconds : epoch) + shift;
    });

/**
 * Checks that `floor` is at or before the instance, `ceil` at or after it and `round` one of them,
 * and that a start of the unit stays where it is.
 *
 * NOTE: Days and longer units only. Shorter units round the wall clock the same as Temporal
 * (checked against it above), which doesn't keep this order: on Chatham's spring forward (02:45 to
 * 03:45) the floor of 03:45 to the hour is 03:00, skipped, so 04:00.
 */
const expectBetween = (instance: yugaType.Yuga<"round">, unit: yugaType.Unit | "isoWeek") => {
  const floor = +instance.floor(unit);
  const ceil = +instance.ceil(unit);

  expect(floor).toBeLessThanOrEqual(+instance);
  expect(ceil).toBeGreaterThanOrEqual(+instance);
  expect([floor, ceil]).toContain(+instance.round(unit));
  expect(+instance.floor(unit).ceil(unit)).toBe(floor);
  expect(+instance.ceil(unit).floor(unit)).toBe(ceil);
};

const at = (epoch: number, zone: string | undefined) => (zone ? yuga.tz(epoch, zone) : yuga(epoch));

describe("round", () => {
  it("should round to the nearest unit, halves up", () => {
    const date = yuga.utc("2024-05-15T10:07:30.500");

    expect(date.round("second").toISOString()).toBe("2024-05-15T10:07:31.000Z");
    expect(date.round("minute").toISOString()).toBe("2024-05-15T10:08:00.000Z");
    expect(date.round("hours").toISOString()).toBe("2024-05-15T10:00:00.000Z");
    expect(date.round("day").toISOString()).toBe("2024-05-15T00:00:00.000Z");
    expect(date.round("ms").toISOString()).toBe("2024-05-15T10:07:30.500Z");
    expect(yuga.utc("2024-05-15T12:00").round("day").toISOString()).toBe(
      "2024-05-16T00:00:00.000Z"
    );
  });

  it("should round to an increment, in a direction", () => {
    const date = yuga.utc("2024-05-15T10:07:30");

    // NOTE: 10:07:30 is half of 15 minutes, halves round up.
    expect(date.round(15, "minute").toISOString()).toBe("2024-05-15T10:15:00.000Z");
    expect(date.subtract(1, "ms").round(15, "minute").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z"
    );
    expect(date.round(15, "minute", "round").toISOString()).toBe("2024-05-15T10:15:00.000Z");
    expect(date.round(15, "minute", "floor").toISOString()).toBe("2024-05-15T10:00:00.000Z");
    expect(date.round(15, "minute", "ceil").toISOString()).toBe("2024-05-15T10:15:00.000Z");
    expect(date.round(6, "hour").toISOString()).toBe("2024-05-15T12:00:00.000Z");
    expect(date.floor(6, "hour").toISOString()).toBe("2024-05-15T06:00:00.000Z");
    expect(date.ceil(20, "second").toISOString()).toBe("2024-05-15T10:07:40.000Z");
    expect(date.round(1, "day", "ceil").toISOString()).toBe("2024-05-16T00:00:00.000Z");
    // NOTE: The increment is truncated, the same as Temporal's.
    expect(
      date
        .round(15.9 as number, "minute")
        .or(null)
        ?.toISOString()
    ).toBe("2024-05-15T10:15:00.000Z");
  });

  it("should roll over into the next day, month and year", () => {
    const date = yuga.utc("2024-12-31T23:59:59.600");

    expect(date.round("second").toISOString()).toBe("2025-01-01T00:00:00.000Z");
    expect(date.ceil(12, "hour").toISOString()).toBe("2025-01-01T00:00:00.000Z");
  });

  it("should keep the time zone and the locale", () => {
    const date = yuga.tz("2024-05-15 10:07:30", "Asia/Kolkata").locale("fr");
    const rounded = date.round(15, "minute");

    expect(rounded.format("YYYY-MM-DD HH:mm Z")).toBe("2024-05-15 10:15 +05:30");
    expect(rounded.timeZoneId).toBe("Asia/Kolkata");
    expect(rounded.localeName).toBe("fr");
    expect(yuga("2024-05-15T10:07:30").round("hour").timeZoneId).toBe(yuga.tz.guess());
  });

  it("should keep an invalid instance invalid", () => {
    const invalid = yuga(null).locale("fr");

    for (const rounded of [invalid.round("hour"), invalid.ceil("day"), invalid.floor("month")]) {
      expect(rounded.isValid()).toBe(false);
      // NOTE: An invalid date has no texts, the locale shows in its invalid date.
      expect(rounded.localeName).toBeNull();
      expect(rounded.format()).toBe(invalid.format());
    }
  });

  it("should round in the wall clock across a DST change", () => {
    const zone = "America/New_York";

    // NOTE: 01:50 on the day New York springs forward rounds to 02:00, which is skipped: 03:00.
    expect(zoned("2024-03-10T01:50", zone).round("hour").format()).toBe(
      "2024-03-10T03:00:00-04:00"
    );
    expect(zoned("2024-03-10T01:50", zone).floor("hour").format()).toBe(
      "2024-03-10T01:00:00-05:00"
    );
    // NOTE: The second 01:40 of a fall back keeps its offset.
    const second = yuga.tz(Date.parse("2024-11-03T01:40:00-05:00"), zone);

    expect(second.round("hour").format()).toBe("2024-11-03T02:00:00-05:00");
    expect(second.floor("hour").format()).toBe("2024-11-03T01:00:00-05:00");
    // NOTE: 02:00 at the first 01:40's offset doesn't exist, it is 02:00 at the second offset.
    expect(second.subtract(1, "hour").ceil("hour").format()).toBe("2024-11-03T02:00:00-05:00");
    // NOTE: The day is 23 hours long, its middle is 12:30 (11:30 of elapsed time), and the fall
    // back's 25 hours long, its middle is 11:30.
    expect(zoned("2024-03-10T12:20", zone).round("day").format()).toBe("2024-03-10T00:00:00-05:00");
    expect(zoned("2024-03-10T12:40", zone).round("day").format()).toBe("2024-03-11T00:00:00-04:00");
    expect(zoned("2024-11-03T11:20", zone).round("day").format()).toBe("2024-11-03T00:00:00-04:00");
    expect(zoned("2024-11-03T11:40", zone).round("day").format()).toBe("2024-11-04T00:00:00-05:00");
    // NOTE: Lord Howe moves by 30 minutes, a 15-minute increment is in the wall clock.
    expect(zoned("2024-10-06T01:55", "Australia/Lord_Howe").round(15, "minute").format()).toBe(
      "2024-10-06T02:30:00+11:00"
    );
  });

  it("should round past the range of dates to invalid", () => {
    // NOTE: The ends of the range are midnights in UTC.
    expect(+yuga.utc(8.64e15).ceil("day")).toBe(8.64e15);
    expect(+yuga.utc(8.64e15 - 1).ceil("day")).toBe(8.64e15);
    expect(+yuga.utc(8.64e15 - 1).round("day")).toBe(8.64e15);
    expect(+yuga.utc(-8.64e15 + 1).floor("second")).toBe(-8.64e15);
    expect(yuga.tz(8.64e15, "+05:30").ceil("hour").isValid()).toBe(false);
    expect(yuga.tz(8.64e15, "+05:30").ceil("month").isValid()).toBe(false);
    expect(yuga.tz(-8.64e15, "-08:00").floor("day").isValid()).toBe(false);
    // NOTE: At the top, past a half goes up to the next start, which is past the range.
    expect(yuga.utc(8.64e15).round("quarter").isValid()).toBe(false);
    expect(yuga.utc(8.64e15).round("year").isValid()).toBe(false);
    expect(yuga.tz(8.64e15, "-08:00").round("day").isValid()).toBe(false);
    // NOTE: Before a half it goes down (the middle of September 275760 is after its 13th).
    expect(yuga.utc(8.64e15).round("month").toISOString()).toBe("+275760-09-01T00:00:00.000Z");
    expect(yuga.tz(8.64e15, "-08:00").floor("day").format()).toBe("+275760-09-12T00:00:00-08:00");
    // NOTE: At the bottom the start is past the range, the next one isn't (16:00 is past noon).
    const bottom = yuga.tz(-8.64e15 + 1, "-08:00");

    expect(bottom.ceil("day").format()).toBe("-271821-04-20T00:00:00-08:00");
    expect(bottom.round("day").format()).toBe("-271821-04-20T00:00:00-08:00");
    expect(bottom.floor("day").isValid()).toBe(false);
    expect(+bottom.ceil("month")).toBe(+bottom.add(1, "month").startOf("month"));
    expect(bottom.round("month").isValid()).toBe(true);
    // NOTE: The week started on the 18th, its middle is the 21st at noon.
    expect(bottom.round("week").isValid()).toBe(false);
    expect(bottom.ceil("week").format("YYYY-MM-DD")).toBe("-271821-04-25");
    expect(bottom.round("year").isValid()).toBe(false);
  });

  it("should ceil a repeated hour after the next day's start to the start after it", () => {
    // NOTE: St. John's fell back from 00:01 to 23:01 (1987 to 2010): 23:30 at the second offset is
    // after the start of the 25th. Temporal's `round` isn't specified there (see `temporal`), its
    // `startOfDay` is.
    const zone = "America/St_Johns";
    const instance = yuga.tz(Date.parse("1987-10-24T23:30:00-03:30"), zone);
    const next = instance.toTemporal().toPlainDate().add({ days: 1 }).toZonedDateTime(zone);

    expect(next.epochMilliseconds).toBeLessThan(+instance);
    expect(instance.floor("day").format()).toBe("1987-10-24T00:00:00-02:30");
    expect(instance.ceil("day").format()).toBe("1987-10-26T00:00:00-03:30");
    expect(+instance.ceil("day")).toBeGreaterThan(+instance);
    expect([+instance.floor("day"), +instance.ceil("day")]).toContain(+instance.round("day"));
    expect(+instance.ceil("week")).toBeGreaterThanOrEqual(+instance);
  });

  describe("Days, weeks, months, quarters and years", () => {
    it("should round to the nearer start of the unit", () => {
      const date = yuga.utc("2024-05-15T10:00");

      expect(date.round("week").toISOString()).toBe("2024-05-12T00:00:00.000Z");
      // NOTE: May's middle is the 16th at noon.
      expect(date.round("month").toISOString()).toBe("2024-05-01T00:00:00.000Z");
      expect(yuga.utc("2024-05-16T11:59").round("month").toISOString()).toBe(
        "2024-05-01T00:00:00.000Z"
      );
      expect(yuga.utc("2024-05-16T12:00").round("month").toISOString()).toBe(
        "2024-06-01T00:00:00.000Z"
      );
      expect(date.round("quarter").toISOString()).toBe("2024-04-01T00:00:00.000Z");
      expect(date.round("year").toISOString()).toBe("2024-01-01T00:00:00.000Z");
      expect(yuga.utc("2024-07-02T12:00").round("year").toISOString()).toBe(
        "2025-01-01T00:00:00.000Z"
      );
      expect(date.ceil("month").toISOString()).toBe("2024-06-01T00:00:00.000Z");
      expect(date.floor("year").toISOString()).toBe("2024-01-01T00:00:00.000Z");
    });

    it("should round ISO weeks from Monday", () => {
      const date = yuga.utc("2024-05-15T10:00");

      expect(date.floor("isoWeek").format("ddd D")).toBe("Mon 13");
      expect(date.ceil("isoWeek").format("ddd D")).toBe("Mon 20");
      expect(date.round("isoWeek").format("ddd D")).toBe("Mon 13");
      expect(yuga.utc("2024-05-16T12:00").round(1, "isoWeek").format("ddd D")).toBe("Mon 20");
      expect(+date.floor("isoWeek")).toBe(+date.startOf("isoWeek"));
      // @ts-expect-error -- an increment the unit does not allow.
      expect(date.round(2, "isoWeek").isValid()).toBe(false);
    });

    it("should start weeks on the locale's first day", () => {
      const date = yuga.utc("2024-05-15T10:00");

      expect(date.floor("week").format("ddd D")).toBe("Sun 12");
      expect(date.locale("fr").floor("week").format("D")).toBe("13");
      expect(date.locale("fr").ceil("week").format("D")).toBe("20");
    });

    it("should leave the start of a unit where it is", () => {
      for (const unit of ["d", "w", "M", "q", "y"] as const) {
        const start = yuga.utc("2024-05-15T10:00").startOf(unit);

        for (const way of ["round", "ceil", "floor"] as const)
          expect(+start.round(1, unit, way)).toBe(+start);
      }
    });

    test.prop([arb.epoch({ edges: false }), arb.unit(["d", "w", "M", "q", "y"]), direction], {
      numRuns: 500,
    })(
      "should be the start of the unit or of the next one, by elapsed time",
      (epoch, unit, way) => {
        const instance = yuga(epoch);
        const start = +instance.startOf(unit);
        const next = +instance.add(1, unit).startOf(unit);
        const rest = epoch - start;

        expect(+instance.round(1, unit, way)).toBe(
          rest === 0 || way === "floor"
            ? start
            : way === "ceil" || rest >= (next - start) / 2
              ? next
              : start
        );
        expect(+instance.round(unit)).toBe(+instance.round(1, unit, "round"));
        expect(+instance.floor(unit)).toBe(start);
        expect(+instance.ceil(unit)).toBe(rest ? next : start);
      }
    );
  });

  describe("Errors", () => {
    it("should throw a RangeError for the increments Temporal refuses", () => {
      const date = yuga.utc("2024-05-15T10:07:30");
      const instant = date.toTemporal();

      for (const [unit, increment] of [
        ["minute", 7],
        ["minute", 60],
        ["minute", 0],
        ["minute", -15],
        ["hour", 24],
        ["hour", 5],
        ["second", 45],
        ["millisecond", 1000],
        ["millisecond", 3],
        ["day", 2],
        ["minute", Number.NaN],
        ["minute", Infinity],
      ] as const) {
        expect(() => instant.round({ smallestUnit: unit, roundingIncrement: increment })).toThrow(
          RangeError
        );
        expect(date.round(increment, unit).isValid()).toBe(false);
        expect(date.floor(increment, unit).isValid()).toBe(false);
        expect(date.ceil(increment, unit).isValid()).toBe(false);
      }
      for (const unit of ["week", "month", "quarter", "year"] as const) {
        // @ts-expect-error -- an increment the unit does not allow.
        expect(date.round(2, unit).isValid()).toBe(false);
      }
    });

    it("should be invalid for unknown units and directions (Temporal throws)", () => {
      const date = yuga.utc("2024-05-15T10:07:30");

      expect(date.round(<never>"fortnight").isValid()).toBe(false);
      expect(date.floor(<never>undefined).isValid()).toBe(false);
      expect(date.round(1, "hour", <never>"up").isValid()).toBe(false);
      // NOTE: Temporal's other rounding modes aren't directions.
      expect(date.round(1, "hour", <never>"halfEven").isValid()).toBe(false);
      // @ts-expect-error -- an increment the unit does not allow.
      expect(yuga(null).round(7, "minute").isValid()).toBe(false);
      expect(date.round(Number.NaN, "hour").isValid()).toBe(false);
    });
  });

  describe("Properties", () => {
    const anyUnit = arb.unit(["d", "D", "w", "isoWeek", "M", "q", "y"]);

    it("should round shorter units the same as Temporal, even after the instance", () => {
      const instance = yuga.tz(152632800000, "Pacific/Chatham");

      expect(instance.format()).toBe("1974-11-03T03:45:00+13:45");
      expect(instance.floor("hour").format()).toBe("1974-11-03T04:00:00+13:45");
      expect(+instance.floor("hour")).toBe(
        instance.toTemporal().round({ smallestUnit: "hour", roundingMode: "floor" })
          .epochMilliseconds
      );
    });

    test.prop([arb.epoch({ edges: false }), fc.option(arb.zone, { nil: undefined }), anyUnit], {
      numRuns: 2000,
    })("should floor before, ceil after and round to one of them", (epoch, zone, unit) => {
      expectBetween(at(epoch, zone), unit);
    });

    // NOTE: St. John's repeated 23:01-00:01 every fall from 1987 to 2010, on the last Sunday of
    // October until 2006 and the first Sunday of November after: two hours around each.
    test.prop(
      [fc.integer({ min: 1987, max: 2010 }), fc.integer({ min: -36e5, max: 36e5 }), anyUnit],
      { numRuns: 2000 }
    )(
      "should floor before, ceil after and round to one of them in St. John's",
      (year, shift, unit) => {
        const zone = "America/St_Johns";
        const transition = Temporal.Instant.fromEpochMilliseconds(Date.UTC(year, 9, 20))
          .toZonedDateTimeISO(zone)
          .getTimeZoneTransition("next")!.epochMilliseconds;

        expectBetween(yuga.tz(transition + shift, zone), unit);
      }
    );

    test.prop(
      [
        arb.zone
          .filter((zone) => !/^(UTC|Etc\/|[+-])/.test(zone))
          .chain((zone) => fc.tuple(fc.constant(zone), nearTransition(zone))),
        anyUnit,
      ],
      { numRuns: 2000 }
    )(
      "should floor before, ceil after and round to one of them close to a transition",
      ([zone, epoch], unit) => {
        expectBetween(yuga.tz(epoch, zone), unit);
      }
    );

    test.prop(
      [
        arb.epoch({ edges: false }),
        fc.option(arb.zone, { nil: undefined }),
        unitAndIncrement,
        direction,
      ],
      { numRuns: 3000 }
    )("should round the same as Temporal", (epoch, zone, [unit, increment, long], way) => {
      const instance = at(epoch, zone);

      expectTemporal(
        read(instance.round(increment, unit, way)),
        temporal(instance, long, increment, directions[way])
      );
    });

    test.prop(
      [
        arb.zone
          .filter((zone) => !/^(UTC|Etc\/|[+-])/.test(zone))
          .chain((zone) => fc.tuple(fc.constant(zone), nearTransition(zone))),
        unitAndIncrement,
        direction,
      ],
      { numRuns: 3000 }
    )(
      "should round the same as Temporal close to a transition",
      ([zone, epoch], [unit, increment, long], way) => {
        const instance = yuga.tz(epoch, zone);

        expectTemporal(
          read(instance.round(increment, unit, way)),
          temporal(instance, long, increment, directions[way])
        );
        expectTemporal(
          read(instance.floor(increment, unit)),
          temporal(instance, long, increment, "floor")
        );
        expectTemporal(
          read(instance.ceil(increment, unit)),
          temporal(instance, long, increment, "ceil")
        );
      }
    );

    test.prop([nearTransition("America/New_York"), unitAndIncrement, direction], {
      numRuns: 1000,
    })(
      "should round the same as Temporal in the system's time zone",
      (epoch, [unit, increment, long], way) => {
        const instance = yuga(epoch);

        expectTemporal(
          read(instance.round(increment, unit, way)),
          temporal(instance, long, increment, directions[way])
        );
      }
    );
  });

  describe("dayjs-plugin-round", () => {
    // NOTE: Where its results are defined: its `round` and `ceil` of the units it lists (its `round`
    // of a month or a year sets the date to 0, and its `ceil` of a week or a day is the instance), and
    // its `floor`, which is `startOf`. In UTC, its `date` is a day of 24 hours.
    test.prop(
      [
        arb.epoch({ edges: false }),
        fc.constantFrom("millisecond", "second", "minute", "hour", "day", "hours", "s"),
      ],
      { numRuns: 1000 }
    )("should round and ceil the same as dayjs-plugin-round", (epoch, unit) => {
      expect(+yuga.utc(epoch).round(unit)).toBe(
        // NOTE: Day.js's `date` is the day, its `day` the weekday.
        +dayjs.utc(epoch).round(<never>(unit === "day" ? "date" : unit))
      );
      expect(+yuga.utc(epoch).ceil(unit)).toBe(
        +dayjs.utc(epoch).ceil(unit === "day" ? "date" : unit)
      );
    });

    test.prop(
      [arb.epoch({ edges: false }), fc.constantFrom("ms", "s", "m", "h", "d", "w", "M", "y")],
      { numRuns: 1000 }
    )("should floor the same as dayjs-plugin-round", (epoch, unit) => {
      expect(+yuga.utc(epoch).floor(unit)).toBe(+dayjs.utc(epoch).floor(<never>unit));
      // NOTE: In the system's time zone Day.js's `startOf` an hour or less moves the second repeated
      // hour of a fall back to the first one, yugajs keeps it the same as Temporal.
      if (/^[dwMy]$/.test(unit))
        expect(+yuga(epoch).floor(unit)).toBe(+dayjs(epoch).floor(<never>unit));
    });

    it("should match its README", () => {
      const date = yuga.utc;

      expect(date("2025-12-16T12:25:00").round("hours").toISOString()).toBe(
        "2025-12-16T12:00:00.000Z"
      );
      expect(date("2025-12-16T12:45:00").round("hours").toISOString()).toBe(
        "2025-12-16T13:00:00.000Z"
      );
      expect(date("2025-12-16T12:12:53").round("day").toISOString()).toBe(
        "2025-12-17T00:00:00.000Z"
      );
      expect(date("2025-12-16T12:45:00").floor("hours").toISOString()).toBe(
        "2025-12-16T12:00:00.000Z"
      );
      expect(date("2025-12-16T12:12:53").floor("day").toISOString()).toBe(
        "2025-12-16T00:00:00.000Z"
      );
      expect(date("2025-12-16T12:25:00").ceil("hours").toISOString()).toBe(
        "2025-12-16T13:00:00.000Z"
      );
      expect(date("2025-12-16T12:00:00").ceil("hours").toISOString()).toBe(
        "2025-12-16T12:00:00.000Z"
      );
      expect(date("2025-12-16T12:12:53").ceil("day").toISOString()).toBe(
        "2025-12-17T00:00:00.000Z"
      );
    });

    it("should ceil the first of a month to itself, unlike dayjs-plugin-round", () => {
      const first = yuga.utc("2024-05-01T00:00");

      expect(first.ceil("month").toISOString()).toBe("2024-05-01T00:00:00.000Z");
      expect(dayjs.utc("2024-05-01T00:00").ceil("month").toISOString()).toBe(
        "2024-06-01T00:00:00.000Z"
      );
    });
  });

  describe("moment-round", () => {
    type Rounding = (precision: number, key: string, direction?: string) => moment.Moment;

    /**
     * Moment-round's `round`, `ceil` or `floor` of an epoch in the system's time zone (it changes
     * the moment it's called on).
     */
    const rounded = (
      epoch: number,
      method: "round" | "ceil" | "floor",
      ...args: Parameters<Rounding>
    ) =>
      +(<moment.Moment & Record<typeof method, Rounding>>moment(epoch))[method].call(
        moment(epoch),
        ...args
      );

    // NOTE: Its units shorter than a day, with the increments Temporal allows (it takes any). It
    // sets the wall clock with `Date`'s setters, which don't keep the offset of a repeated hour: the
    // system's time zone, DST changes and local mean time included, is Temporal's to say.
    test.prop(
      [
        arb.epoch({ edges: false }),
        unitAndIncrement.filter(([, , long]) => long !== "day"),
        direction,
      ],
      { numRuns: 1000 }
    )(
      "should round, ceil and floor the same as Temporal, the units of moment-round",
      (epoch, [, increment, long], way) => {
        const instance = yuga(epoch);
        const zone = Temporal.Now.timeZoneId();

        expectTemporal(
          read(instance.round(increment, long, way)),
          temporal(instance, long, increment, directions[way], zone)
        );
        expectTemporal(
          read(instance.ceil(increment, long)),
          temporal(instance, long, increment, "ceil", zone)
        );
        expectTemporal(
          read(instance.floor(increment, long)),
          temporal(instance, long, increment, "floor", zone)
        );
      }
    );

    it("should match its README, with the increments Temporal allows", () => {
      const date = yuga("2015-06-18T15:30:19");

      expect(date.round(5, "seconds").format("HH:mm:ss")).toBe("15:30:20");
      expect(date.ceil(3, "minutes").format("HH:mm:ss")).toBe("15:33:00");
      // NOTE: 16, 20 and 21 hours don't divide a day, Temporal refuses them (moment-round takes them).
      expect(date.floor(12, "hours").format("YYYY-MM-DD HH:mm")).toBe("2015-06-18 12:00");
      // @ts-expect-error -- an increment the unit does not allow.
      expect(date.floor(16, "hours").isValid()).toBe(false);
      // @ts-expect-error -- an increment the unit does not allow.
      expect(date.ceil(21, "hours").isValid()).toBe(false);
      expect(rounded(+date, "floor", 16, "hours")).toBe(+yuga("2015-06-18T00:00"));
    });

    it("should take the same arguments", () => {
      const date = yuga.utc("2024-05-15T10:20:31");

      expect(date.round(15, "minutes").format("HH:mm:ss")).toBe("10:15:00");
      expect(date.ceil(15, "minutes").format("HH:mm:ss")).toBe("10:30:00");
      expect(date.floor(15, "minutes").format("HH:mm:ss")).toBe("10:15:00");
      expect(date.round(5, "seconds").format("HH:mm:ss")).toBe("10:20:30");
      expect(date.round(15, "minutes", "ceil").format("HH:mm:ss")).toBe("10:30:00");
    });
  });
});

describe("Rounding a date with nanoseconds", () => {
  const instance = read(base.with(round)("2024-05-15T10:20:30.000000005Z")).utc();

  it.each(["millisecond", "second"] as const)("should count them, to the %s", (unit) => {
    const start = "2024-05-15T10:20:30.000Z";

    expect(instance.floor(unit).toISOString()).toBe(start);
    expect(instance.round(unit).toISOString()).toBe(start);
    expect(instance.ceil(unit).valueOf()).toBe(
      Temporal.Instant.from(start).epochMilliseconds + (unit === "second" ? 1000 : 1)
    );
  });
});

describe("nanoseconds in round", () => {
  const nano = valid(base.with(round));

  test.prop(
    [
      fc.bigInt({ min: -(10n ** 19n), max: 10n ** 19n }),
      fc.constantFrom<["millisecond" | "second" | "minute" | "microsecond" | "nanosecond", number]>(
        ["nanosecond", 1],
        ["nanosecond", 100],
        ["microsecond", 1],
        ["microsecond", 250],
        ["millisecond", 1],
        ["second", 15],
        ["minute", 1]
      ),
      fc.constantFrom<["round" | "floor" | "ceil", "halfExpand" | "floor" | "ceil"]>(
        ["round", "halfExpand"],
        ["floor", "floor"],
        ["ceil", "ceil"]
      ),
    ],
    { numRuns: 500 }
  )("should be Temporal's", (nanoseconds, [unit, step], [method, mode]) => {
    const expected = Temporal.Instant.fromEpochNanoseconds(nanoseconds).toZonedDateTimeISO("UTC");
    const rounded = expected.round({
      smallestUnit: unit,
      roundingIncrement: step,
      roundingMode: mode,
    });
    const date = nano.utc(expected.toInstant());

    expect(read(date[method](step, unit)).toTemporal().epochNanoseconds).toBe(
      rounded.epochNanoseconds
    );
  });
});

describe("Rounding the end of a unit", () => {
  const whole = valid(base.with(round, format));

  it("should be at the start of the next one", () => {
    const end = whole.utc("2024-05-31T10:00:00Z").endOf("month");

    for (const unit of <const>["month", "day", "second", "millisecond", "microsecond"]) {
      expect([unit, end.ceil(unit).toISOString()]).toEqual([unit, "2024-06-01T00:00:00.000Z"]);
    }

    expect(end.round("month").toISOString()).toBe("2024-06-01T00:00:00.000Z");
    expect(end.floor("month").toISOString()).toBe("2024-05-01T00:00:00.000Z");
  });
});

describe("Reasons of round (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { round: addon } = await import("@/addons/round/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory().round(<never>"nope"), "out-of-range"],
      [factory.tz("2024-01-01", "No/Zone").round("day"), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("the increments the types allow", () => {
  // NOTE: A `Record` of a type has exactly its members, so `pnpm typescript` holds these to the
  // types and the test holds them to what `round` accepts.
  const thousandth: Record<yugaType.RoundIncrement<"ms">, true> = {
    1: true,
    2: true,
    4: true,
    5: true,
    8: true,
    10: true,
    20: true,
    25: true,
    40: true,
    50: true,
    100: true,
    125: true,
    200: true,
    250: true,
    500: true,
  };
  const sixtieth: Record<yugaType.RoundIncrement<"minute">, true> = {
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
    6: true,
    10: true,
    12: true,
    15: true,
    20: true,
    30: true,
  };
  const hour: Record<yugaType.RoundIncrement<"h">, true> = {
    1: true,
    2: true,
    3: true,
    4: true,
    6: true,
    8: true,
    12: true,
  };
  const whole: Record<yugaType.RoundIncrement<"month">, true> = { 1: true };

  it.each([
    [thousandth, ["ns", "nanosecond", "Nanoseconds", "US", "microseconds", "ms", "MILLISECOND"]],
    [sixtieth, ["s", "S", "second", "Seconds", "m", "minute", "MINUTES"]],
    [hour, ["h", "H", "hour", "Hours", "HOUR"]],
    [whole, ["d", "day", "DAYS", "w", "isoWeek", "M", "month", "q", "Quarter", "y", "YEARS"]],
  ] as const)("should be the ones round accepts, %o", (allowed, spellings) => {
    const date = valid(base.with(round)).utc("2024-05-15T10:20:31Z");
    const integers = Array.from({ length: 1001 }, (_, index) => index);

    for (const unit of spellings) {
      expect(
        integers.filter((increment) => date.round(increment, <string>unit).isValid())
        // NOTE: The unit, in the report of a failure.
      ).toEqual(Object.keys(allowed).map(Number));
    }
  });
});
