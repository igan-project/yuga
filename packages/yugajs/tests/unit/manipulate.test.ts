import { weeks } from "@/addons/weeks/index.js";
import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { duration as durations } from "@/addons/duration/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { boundsOf } from "@/addons/bounds/bounds.js";
import dayjs from "dayjs";
import moment from "moment";
import utc from "dayjs/plugin/utc.js";
import { fc, test } from "@fast-check/vitest";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";
import { useSystemZone } from "./helpers.js";

const yuga = base.with(bounds, format, locales, setters, weeks);

const zoned = (wall: string, zone: string) =>
  yuga(Temporal.PlainDateTime.from(wall).toZonedDateTime(zone));

dayjs.extend(utc);

// NOTE: Day.js's `UnitType` doesn't include every spelling its runtime accepts.
const loose = (unit: string) => unit as dayjs.ManipulateType & dayjs.OpUnitType;

const values = [
  "2024-01-31 10:20:30.040",
  "2024-02-29 23:59:59.999",
  "2024-05-15 00:00",
  "2023-12-31 12:00",
  // NOTE: DST in New York, 02:00-03:00 is skipped on 2024-03-10 and 01:00-02:00 repeats on 2024-11-03.
  "2024-03-09 02:30",
  "2024-03-10 01:30",
  "2024-03-10 12:00",
  "2024-11-02 01:30",
  "2024-11-03 01:30",
  "2024-11-03 12:00",
  "1969-12-31 23:59:59.500",
];

/**
 * The epoch of a New York wall clock a number of months later, by Temporal.
 */
const added = (wall: string, months: number) =>
  Temporal.PlainDateTime.from(wall.replace(" ", "T"))
    .toZonedDateTime("America/New_York")
    .add({ months }).epochMilliseconds;

/**
 * An `en` locale whose weeks start on another day (0 is Sunday).
 */
const weekStarting = (weekStart: number): string => {
  const name = `week-${weekStart}`;

  yuga.define({ locales: { [name]: { ...yuga.en, name, weekStart } } });

  return name;
};

/**
 * A wall clock in New York.
 */
const newYork = (value: string) => yuga.tz(value, "America/New_York");

/**
 * Whether a wall clock isn't on the hour.
 */
const offHour = (wall: Temporal.PlainDateTime) =>
  wall.minute !== 0 || wall.second !== 0 || wall.millisecond !== 0;

/**
 * Whether a DST gap only partly skips the wall-clock hour of an epoch in a time zone (the system's
 * by default), or the hour after it: a gap within an hour of the epoch (at it included) that starts
 * or ends off the hour.
 */
const partlySkipped = (epoch: number, zone = Temporal.Now.timeZoneId()) => {
  const instant = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);
  // NOTE: Temporal's previous and next transitions leave out the instant itself.
  const at =
    instant.offsetNanoseconds === instant.subtract({ nanoseconds: 1 }).offsetNanoseconds
      ? null
      : instant;

  return [
    instant.getTimeZoneTransition("previous"),
    instant.getTimeZoneTransition("next"),
    at,
  ].some((transition) => {
    if (!transition || Math.abs(transition.epochMilliseconds - epoch) > 72e5) return false;

    const before = transition.subtract({ nanoseconds: 1 });

    // NOTE: The skipped wall clocks run from the one after `before` to the transition's.
    return (
      transition.offsetNanoseconds > before.offsetNanoseconds &&
      (offHour(before.toPlainDateTime().add({ nanoseconds: 1 })) ||
        offHour(transition.toPlainDateTime()))
    );
  });
};

/**
 * The fields below a unit and their values at its start (`en`'s weeks start on Sunday).
 */
const boundaries: Record<string, [string, string]> = {
  y: ["MM-DD HH:mm:ss.SSS", "01-01 00:00:00.000"],
  M: ["DD HH:mm:ss.SSS", "01 00:00:00.000"],
  w: ["d HH:mm:ss.SSS", "0 00:00:00.000"],
  d: ["HH:mm:ss.SSS", "00:00:00.000"],
  h: ["mm:ss.SSS", "00:00.000"],
  m: ["ss.SSS", "00.000"],
  s: ["SSS", "000"],
};

/**
 * Whether a start of a unit has the wall clock of the unit's start, a DST gap didn't move it.
 */
const onBoundary = (start: base.Yuga<"bounds" | "format">, unit: string) => {
  const [template, value] = boundaries[unit === "q" ? "M" : unit]!;

  return start.format(template) === value && (unit !== "q" || start.month() % 3 === 0);
};

/**
 * Whether the system's time zone has a wall clock once (not in a DST gap or repeated hour).
 */
const once = (wall: Temporal.PlainDateTime) => {
  try {
    wall.toZonedDateTime(Temporal.Now.timeZoneId(), { disambiguation: "reject" });

    return true;
  } catch {
    return false;
  }
};

/**
 * The start of a unit containing an epoch and the start of the next one in the system's time zone
 * (`en`'s weeks start on Sunday), as Temporal reads them. A day starts at its first instant (a DST
 * gap at midnight moves it), an hour, minute or second at its wall clock's floor.
 */
const temporalBounds = (
  epoch: number,
  unit: string,
  zone = Temporal.Now.timeZoneId()
): [number, number] => {
  const instant = Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);

  if (unit === "h" || unit === "m" || unit === "s") {
    const name = { h: "hour", m: "minute", s: "second" }[unit] as "hour" | "minute" | "second";
    const wall = instant.toPlainDateTime().round({ smallestUnit: name, roundingMode: "floor" });
    // NOTE: Hours, minutes and seconds are exact time (they keep the offset of the instance, the
    // second 01:30 of a fall back starts at the second 01:00) except close to a transition, where
    // they are wall-clock units (#267, `wallBoundsOf`): a unit a gap skips starts at the gap's end
    // (its transition) and a unit it cuts short ends at the transition, one a fall back of a part
    // of it (Lord Howe's 30 minutes) repeats goes on to the next wall-clock unit.
    let start = instant.round({ smallestUnit: name, roundingMode: "floor" });

    // NOTE: Temporal's previous transition leaves out the instant itself.
    if (start.epochMilliseconds > epoch) {
      start = instant.add({ nanoseconds: 1 }).getTimeZoneTransition("previous")!;
    }

    const exact = start.add({ [`${name}s`]: 1 });
    const transition = start.getTimeZoneTransition("next");
    const following = wall
      .add({ [`${name}s`]: 1 })
      .toZonedDateTime(zone, { disambiguation: "compatible" });
    // NOTE: A unit a gap skipped starts at the gap's end and ends where the wall-clock one does.
    let next = Temporal.PlainDateTime.compare(start.toPlainDateTime(), wall) ? following : exact;

    if (transition && transition.epochMilliseconds <= exact.epochMilliseconds) {
      const back = transition.toPlainDateTime();
      const floor = back.round({ smallestUnit: name, roundingMode: "floor" });

      next = Temporal.PlainDateTime.compare(floor, wall)
        ? transition
        : // NOTE: A fall back to the start of the wall-clock unit repeats all of it, the exact one.
          Temporal.PlainDateTime.compare(back, floor)
          ? following
          : exact;
    }

    // NOTE: A fall back of a whole hour in the middle of a wall-clock one (Chatham's 03:45 to 02:45)
    // starts a unit of its own, which the floor of the wall clock reads as the one before.
    if (next.epochMilliseconds <= epoch) {
      start = instant.add({ nanoseconds: 1 }).getTimeZoneTransition("previous")!;
      // NOTE: The next wall clock is repeated too, its second time.
      next = wall.add({ [`${name}s`]: 1 }).toZonedDateTime(zone, { disambiguation: "later" });
    }

    return [start.epochMilliseconds, next.epochMilliseconds];
  }

  const date = instant.toPlainDate();
  const first = {
    y: date.with({ month: 1, day: 1 }),
    q: date.with({ month: 3 * Math.floor((date.month - 1) / 3) + 1, day: 1 }),
    M: date.with({ day: 1 }),
    w: date.subtract({ days: date.dayOfWeek % 7 }),
    isoWeek: date.subtract({ days: date.dayOfWeek - 1 }),
    d: date,
  }[unit as "y" | "q" | "M" | "w" | "isoWeek" | "d"];
  const span = {
    y: { years: 1 },
    q: { months: 3 },
    M: { months: 1 },
    w: { weeks: 1 },
    isoWeek: { weeks: 1 },
    d: { days: 1 },
  }[unit as "y" | "q" | "M" | "w" | "isoWeek" | "d"];

  return [
    first.toZonedDateTime(zone).epochMilliseconds,
    first.add(span).toZonedDateTime(zone).epochMilliseconds,
  ];
};

/**
 * Whether a DST fall back off the hour starts or cuts the hour of an epoch in a time zone (the
 * system's by default), and repeats part of a wall-clock one: Lord Howe's 01:30, inside the hour of
 * 01:00, Chatham's 02:45, where an hour starts that ends at 03:00.
 */
const partlyRepeated = (epoch: number, zone = Temporal.Now.timeZoneId()) => {
  const [start, next] = temporalBounds(epoch, "h", zone);
  // NOTE: The last transition before the next hour, at the start of this one included.
  const transition = Temporal.Instant.fromEpochMilliseconds(next)
    .toZonedDateTimeISO(zone)
    .getTimeZoneTransition("previous");

  if (!transition || transition.epochMilliseconds < start) return false;

  const before = transition.subtract({ nanoseconds: 1 });

  return (
    transition.offsetNanoseconds < before.offsetNanoseconds &&
    (offHour(before.toPlainDateTime().add({ nanoseconds: 1 })) ||
      offHour(transition.toPlainDateTime()))
  );
};

/**
 * The ISO date of an instance (`YYYY-MM-DD`, years 0-99 included).
 */
const ymd = (instance: base.Yuga<"bounds">) =>
  (instance.$T as Temporal.ZonedDateTime).toPlainDate().toString();

describe("Manipulate", () => {
  describe("add & subtract", () => {
    const amounts = [1, -1, 0, 13, -25, 1.5, -1.5, 0.4, 2.6];
    const units = [
      "ms",
      "millisecond",
      "s",
      "seconds",
      "m",
      "minute",
      "h",
      "Hours",
      "d",
      "day",
      "w",
      "WEEKS",
      "M",
      "month",
      "y",
      "Year",
    ];

    // NOTE: Temporal is the oracle of the calendar units, for whole amounts (a fraction of one is a
    // `RangeError` there, see "should add a fraction of a calendar unit as time").
    const calendarUnits: Record<string, keyof Temporal.DurationLikeObject> = {
      d: "days",
      day: "days",
      w: "weeks",
      WEEKS: "weeks",
      M: "months",
      month: "months",
      y: "years",
      Year: "years",
    };

    it.each(values.flatMap((value) => units.map((unit) => [value, unit] as const)))(
      "should add to %s in %s",
      (value, unit) => {
        const instance = yuga(value);
        const wall = Temporal.PlainDateTime.from(value.replace(" ", "T"));

        for (const amount of amounts) {
          if (calendarUnits[unit] && !Number.isInteger(amount)) continue;

          const moved = (sign: number) => {
            const key = calendarUnits[unit];

            // NOTE: Day.js truncates a fraction of a millisecond toward zero, which is a millisecond
            // late before 1970. It is kept, and `valueOf` is floored as Temporal's
            // `epochMilliseconds`.
            if (!key)
              return Math.floor(+dayjs(value) + sign * amount * +dayjs(0).add(1, loose(unit)));
            // NOTE: Temporal is the oracle where the system zone moves the wall clock (a DST gap, a
            // day it skipped, local mean time).
            return wall.toZonedDateTime(Temporal.Now.timeZoneId()).add({ [key]: sign * amount })
              .epochMilliseconds;
          };

          expect(+instance.add(amount, unit as base.Unit)).toBe(moved(1));
          expect(+instance.subtract(amount, unit as base.Unit)).toBe(moved(-1));
        }
      }
    );

    it.each([
      [1.5, "day", "2024-03-31T22:00:00.000Z"],
      [1.5, "week", "2024-04-09T22:00:00.000Z"],
      [1.5, "month", "2024-05-15T10:00:00.000Z"],
      [1.5, "quarter", "2024-08-14T10:00:00.000Z"],
      [1.5, "year", "2025-09-28T22:00:00.000Z"],
      [-1.5, "day", "2024-03-28T23:00:00.000Z"],
    ] as const)("should add a fraction of a calendar unit as time: %d %s", (amount, unit, end) => {
      // NOTE: Noon in Paris, the day before the clocks go forward.
      const start = yuga("2024-03-30T11:00:00Z").tz("Europe/Paris");

      expect(start.add(amount, unit).toISOString()).toBe(end);
      expect(start.subtract(-amount, unit).toISOString()).toBe(end);
    });

    it("should round a fraction of a calendar unit to the nearest millisecond", () => {
      const start = yuga.utc("2024-05-15");

      expect(+start.add(1 / 7, "day") - +start).toBe(Math.round(864e5 / 7));
      expect(+start.add(-1 / 7, "day") - +start).toBe(-Math.round(864e5 / 7));
    });

    it("should be invalid for an amount that is no number or out of range", () => {
      for (const unit of ["day", "week", "month", "quarter", "year"] as const)
        for (const amount of [NaN, Infinity, -Infinity, 1e15 + 0.5])
          expect(yuga("2024-05-15").add(amount, unit).isValid()).toBe(false);
    });

    it("should clamp months and years to the end of the month", () => {
      expect(+yuga("2024-01-31").add(1, "M")).toBe(+dayjs("2024-01-31").add(1, "M"));
      expect(yuga("2024-01-31").add(1, "M").date()).toBe(29);
      expect(yuga("2023-01-31").add(1, "month").date()).toBe(28);
      expect(yuga("2024-02-29").add(1, "y").date()).toBe(28);
      expect(+yuga("2024-02-29").add(1, "y")).toBe(+dayjs("2024-02-29").add(1, "y"));
      expect(+yuga("2024-02-29").add(4, "y")).toBe(+dayjs("2024-02-29").add(4, "y"));
      expect(+yuga("2024-03-31").subtract(1, "M")).toBe(+dayjs("2024-03-31").subtract(1, "M"));
      expect(+yuga("2024-10-31").add(4, "M")).toBe(+dayjs("2024-10-31").add(4, "M"));
    });

    it("should treat a missing unit as milliseconds, an unknown one is invalid", () => {
      const instance = yuga("2024-05-15");
      const expected = dayjs("2024-05-15");

      expect(+instance.add(5)).toBe(+expected.add(5));
      // NOTE: Day.js adds milliseconds.
      expect(instance.add(5, "foo" as base.Unit).isValid()).toBe(false);
      expect(instance.subtract(5, "foo" as base.Unit).isValid()).toBe(false);
      expect(+instance.add(1.9)).toBe(+expected.add(1.9));
      expect(+instance.add(-1.9)).toBe(+expected.add(-1.9));
    });

    it("should coerce numeric strings", () => {
      const instance = yuga("2024-05-15");

      expect(
        // @ts-expect-error a numeric string
        +instance.add("2", "d")
      ).toBe(
        // @ts-expect-error a numeric string
        +dayjs("2024-05-15").add("2", "d")
      );
      expect(
        // @ts-expect-error a numeric string
        +instance.subtract("2", "M")
      ).toBe(
        // @ts-expect-error a numeric string
        +dayjs("2024-05-15").subtract("2", "M")
      );
    });

    it("should add quarters as 3 months (Day.js core adds 1 ms)", () => {
      expect(+yuga("2024-11-30").add(1, "q")).toBe(+dayjs("2024-11-30").add(3, "M"));
      expect(+yuga("2024-05-31").subtract(1, "quarter")).toBe(
        +dayjs("2024-05-31").subtract(3, "M")
      );
    });

    it("should add dates as days (Day.js core adds 1 ms)", () => {
      expect(+yuga("2024-05-15").add(2, "D")).toBe(+dayjs("2024-05-15").add(2, "d"));
      expect(+yuga("2024-05-15").add(2, "date")).toBe(+dayjs("2024-05-15").add(2, "d"));
    });

    it("should keep the wall clock for days and the absolute time for hours across DST", () => {
      // NOTE: DST starts on 2024-03-10 at 02:00 in New York.
      useSystemZone("America/New_York");

      const instance = yuga("2024-03-09 12:00");

      expect(instance.add(1, "d").hour()).toBe(12);
      expect(instance.add(24, "h").hour()).toBe(13);
      expect(yuga("2024-03-09 02:30").add(1, "d").hour()).toBe(3);
    });

    it("should keep invalid instances invalid", () => {
      for (const unit of ["ms", "h", "d", "w", "M", "q", "y"] as const) {
        expect(yuga(null).add(1, unit).isValid()).toBe(false);
        expect(yuga(null).subtract(1, unit).isValid()).toBe(false);
      }
      const invalid = yuga(null);

      expect(invalid.add(1, "d")).toBe(invalid);
      expect(invalid.subtract(1, "d")).toBe(invalid);
      expect(invalid.add({ days: 1 } as never)).toBe(invalid);
      expect(invalid.subtract({ days: 1 } as never)).toBe(invalid);
      expect(yuga("2024-05-15").add(Number.NaN, "d").isValid()).toBe(
        dayjs("2024-05-15").add(Number.NaN, "d").isValid()
      );
      expect(yuga("2024-05-15").add(1e20, "ms").isValid()).toBe(
        dayjs("2024-05-15").add(1e20, "ms").isValid()
      );
    });

    it("should not mutate the instance", () => {
      const instance = yuga("2024-05-15 10:20");
      const result = instance.add(1, "M");

      expect(result).not.toBe(instance);
      expect(+instance).toBe(+yuga("2024-05-15 10:20"));
      expect(instance.month()).toBe(4);
    });

    it("should match Day.js in UTC", () => {
      for (const value of values) {
        const instance = yuga(value, { utc: true });
        const expected = dayjs.utc(value);

        for (const unit of ["h", "d", "w", "M", "y"] as const) {
          expect(+instance.add(1, unit)).toBe(+expected.add(1, unit));
          expect(instance.add(1, unit).$z).toBe("UTC");
        }
      }
    });

    it("should keep a non-system time zone", () => {
      // NOTE: Berlin skips 02:00-03:00 on 2024-03-31.
      const instance = zoned("2024-03-30T02:30", "Europe/Berlin");
      const temporal = Temporal.ZonedDateTime.from("2024-03-30T02:30[Europe/Berlin]");

      expect(instance.add(1, "d").$z).toBe("Europe/Berlin");
      expect(+instance.add(1, "d")).toBe(temporal.add({ days: 1 }).epochMilliseconds);
      expect(instance.add(1, "d").hour()).toBe(3);
      expect(+instance.add(1, "w")).toBe(temporal.add({ weeks: 1 }).epochMilliseconds);
      expect(+instance.add(25, "h")).toBe(temporal.add({ hours: 25 }).epochMilliseconds);

      const end = zoned("2024-01-31T10:00", "Europe/Berlin");

      expect(+end.add(1, "M")).toBe(
        Temporal.ZonedDateTime.from("2024-01-31T10:00[Europe/Berlin]").add({ months: 1 })
          .epochMilliseconds
      );
      expect(+end.add(-13, "M")).toBe(
        Temporal.ZonedDateTime.from("2024-01-31T10:00[Europe/Berlin]").add({ months: -13 })
          .epochMilliseconds
      );
    });
  });

  describe("startOf & endOf", () => {
    const units = [
      "y",
      "year",
      "M",
      "Months",
      "w",
      "week",
      "d",
      "day",
      "D",
      "date",
      "h",
      "hour",
      "m",
      "minute",
      "s",
      "second",
      "ms",
    ];

    const startUnits: Record<string, Temporal.DateUnit | Temporal.TimeUnit> = {
      y: "year",
      year: "year",
      M: "month",
      Months: "month",
      w: "week",
      week: "week",
      d: "day",
      day: "day",
      D: "day",
      date: "day",
      h: "hour",
      hour: "hour",
      m: "minute",
      minute: "minute",
      s: "second",
      second: "second",
      ms: "millisecond",
    };

    it.each(values.flatMap((value) => units.map((unit) => [value, unit] as const)))(
      "should get the start and end of %s in %s",
      (value, unit) => {
        const instance = yuga(value);
        const zone = Temporal.Now.timeZoneId();
        const wall = Temporal.PlainDateTime.from(value.replace(" ", "T"));
        // NOTE: The wall clock the unit starts at (weeks start on Sunday), a wall clock a DST gap
        // skips is moved forward, the same as Temporal's "compatible" disambiguation.
        const startOfWall = (from: Temporal.PlainDateTime) => {
          switch (startUnits[unit]) {
            case "year":
              return from
                .with({ month: 1, day: 1 })
                .round({ smallestUnit: "day", roundingMode: "floor" });
            case "month":
              return from.with({ day: 1 }).round({ smallestUnit: "day", roundingMode: "floor" });
            case "week":
              return from
                .subtract({ days: from.dayOfWeek % 7 })
                .round({ smallestUnit: "day", roundingMode: "floor" });
            default:
              return from.round({ smallestUnit: startUnits[unit]!, roundingMode: "floor" });
          }
        };
        const start = startOfWall(wall);
        const next = startOfWall(
          start.add({
            [`${startUnits[unit] === "week" ? "day" : startUnits[unit]}s`]:
              startUnits[unit] === "week" ? 7 : 1,
          })
        );
        // NOTE: Hours and below are absolute, the second repeated 01:30 of a fall back stays in its
        // own hour.
        const time = ["hour", "minute", "second", "millisecond"].includes(startUnits[unit]!);
        const first = wall.toZonedDateTime(zone);
        const startZoned = time
          ? first.round({
              smallestUnit: startUnits[unit] as Temporal.TimeUnit,
              roundingMode: "floor",
            })
          : null;
        const expectedStart = (startZoned ?? start.toZonedDateTime(zone)).epochMilliseconds;
        const expectedEnd = startZoned
          ? startZoned.add({ [`${startUnits[unit]}s`]: 1 }).epochMilliseconds - 1
          : next.toZonedDateTime(zone).epochMilliseconds - 1;

        expect(+instance.startOf(unit as base.Unit)).toBe(expectedStart);
        expect(+instance.endOf(unit as base.Unit)).toBe(expectedEnd);
        expect(boundsOf(instance, unit as base.Unit, 0, 1)[0]).toBe(expectedStart);
      }
    );

    it("should match Day.js in UTC", () => {
      for (const value of values) {
        const instance = yuga(value, { utc: true });
        const expected = dayjs.utc(value);

        for (const unit of ["y", "M", "w", "d", "h", "m", "s"] as const) {
          expect(+instance.startOf(unit)).toBe(+expected.startOf(unit));
          expect(+instance.endOf(unit)).toBe(+expected.endOf(unit));
        }
      }
    });

    it("should start weeks on the provided week start", () => {
      // NOTE: 2024-05-15 is a Wednesday.
      const instance = yuga("2024-05-15 10:20");

      expect(instance.startOf("w").date()).toBe(12);
      expect(instance.locale(weekStarting(1)).startOf("w").date()).toBe(13);
      expect(instance.locale(weekStarting(3)).startOf("w").date()).toBe(15);
      expect(instance.locale(weekStarting(4)).startOf("w").date()).toBe(9);
      expect(instance.locale(weekStarting(6)).startOf("w").date()).toBe(11);
      expect(+instance.locale(weekStarting(1)).endOf("w")).toBe(
        +new Date(2024, 4, 19, 23, 59, 59, 999)
      );
      expect(+yuga("2024-05-12").locale(weekStarting(1)).startOf("w")).toBe(+new Date(2024, 4, 6));
      // NOTE: Across months and years.
      expect(+yuga("2025-01-02").startOf("w")).toBe(+new Date(2024, 11, 29));
      expect(+yuga("2024-12-30").endOf("w")).toBe(+new Date(2025, 0, 4, 23, 59, 59, 999));
    });

    it("should start ISO weeks on Monday", () => {
      const instance = yuga("2024-05-19 10:20");

      expect(+instance.startOf("isoWeek")).toBe(+new Date(2024, 4, 13));
      expect(+instance.endOf("isoWeek")).toBe(+new Date(2024, 4, 19, 23, 59, 59, 999));
      expect(+instance.startOf("isoWeeks")).toBe(+new Date(2024, 4, 13));
    });

    it("should get the start and end of quarters (Day.js core doesn't support them)", () => {
      const instance = yuga("2024-05-15 10:20");

      expect(+instance.startOf("q")).toBe(+new Date(2024, 3, 1));
      expect(+instance.endOf("quarter")).toBe(+new Date(2024, 5, 30, 23, 59, 59, 999));
      expect(+yuga("2024-12-31").startOf("Q")).toBe(+new Date(2024, 9, 1));
      expect(+yuga("2024-12-31").endOf("q")).toBe(+new Date(2024, 11, 31, 23, 59, 59, 999));
    });

    it("should handle DST days", () => {
      useSystemZone("America/New_York");

      const spring = yuga("2024-03-10 12:00");
      const fall = yuga("2024-11-03 12:00");

      expect(spring.startOf("d").toISOString()).toBe("2024-03-10T05:00:00.000Z");
      expect(spring.endOf("d").toISOString()).toBe("2024-03-11T03:59:59.999999999Z");
      expect(fall.startOf("d").toISOString()).toBe("2024-11-03T04:00:00.000Z");
      expect(fall.endOf("d").toISOString()).toBe("2024-11-04T04:59:59.999999999Z");
      // NOTE: 23 and 25 hour days.
      expect(+spring.endOf("d") + 1 - +spring.startOf("d")).toBe(23 * 36e5);
      expect(+fall.endOf("d") + 1 - +fall.startOf("d")).toBe(25 * 36e5);
    });

    it("should start a millisecond at itself next to a DST change in the system zone", () => {
      useSystemZone("America/New_York");

      const date = yuga(Date.UTC(2024, 2, 10, 6, 59, 59, 999));

      expect(date.startOf("ms").valueOf()).toBe(date.valueOf());
    });

    it("should keep the offset of the repeated hour (Day.js moves to the first one)", () => {
      useSystemZone("America/New_York");

      // NOTE: The second 01:30 on 2024-11-03 (EST).
      const instance = yuga("2024-11-03T06:30:20.500Z");

      expect(instance.hour()).toBe(1);
      expect(instance.startOf("h").toISOString()).toBe("2024-11-03T06:00:00.000Z");
      expect(instance.endOf("h").toISOString()).toBe("2024-11-03T06:59:59.999999999Z");
      expect(instance.startOf("m").toISOString()).toBe("2024-11-03T06:30:00.000Z");
      expect(instance.endOf("s").toISOString()).toBe("2024-11-03T06:30:20.999999999Z");
      expect(instance.startOf("d").toISOString()).toBe("2024-11-03T04:00:00.000Z");
    });

    it("should handle a non-system time zone", () => {
      // NOTE: Berlin skips 02:00-03:00 on 2024-03-31 and repeats it on 2024-10-27.
      for (const wall of ["2024-03-31T12:00", "2024-10-27T12:00", "2024-02-29T23:59"]) {
        const instance = zoned(wall, "Europe/Berlin");
        const temporal = Temporal.PlainDateTime.from(wall).toZonedDateTime("Europe/Berlin");
        const day = temporal.startOfDay();

        expect(instance.startOf("d").$z).toBe("Europe/Berlin");
        expect(+instance.startOf("d")).toBe(day.epochMilliseconds);
        expect(+instance.endOf("d")).toBe(day.add({ days: 1 }).epochMilliseconds - 1);
        expect(+instance.startOf("M")).toBe(day.with({ day: 1 }).epochMilliseconds);
        expect(+instance.startOf("y")).toBe(day.with({ month: 1, day: 1 }).epochMilliseconds);
        expect(+instance.startOf("h")).toBe(
          temporal.round({ smallestUnit: "hour", roundingMode: "floor" }).epochMilliseconds
        );
        expect(+instance.endOf("y")).toBe(
          day.with({ month: 1, day: 1 }).add({ years: 1 }).epochMilliseconds - 1
        );
      }

      // NOTE: A time zone that skips midnight (Santiago, 2024-09-08 00:00 -> 01:00).
      const santiago = zoned("2024-09-08T12:00", "America/Santiago");

      expect(santiago.startOf("d").hour()).toBe(1);
      expect(+santiago.startOf("d")).toBe(
        Temporal.ZonedDateTime.from("2024-09-08T12:00[America/Santiago]").startOfDay()
          .epochMilliseconds
      );
      expect(zoned("2024-09-07T12:00", "America/Santiago").endOf("d").hour()).toBe(23);
    });

    it("should keep invalid instances invalid", () => {
      for (const unit of ["y", "q", "M", "w", "d", "h", "m", "s", "ms", "isoWeek"] as const) {
        expect(yuga(null).startOf(unit).isValid()).toBe(false);
        expect(yuga(null).endOf(unit).isValid()).toBe(false);
        expect(boundsOf(yuga(null), unit, 0, 1)[0]).toBeNaN();
      }
    });

    it("should return the epoch for a missing unit", () => {
      const instance = yuga("2024-05-15 10:20:30.040");

      expect(boundsOf(instance, undefined, 0, 1)[0]).toBe(+instance);
      expect(boundsOf(instance, undefined, 0, 2)[1]).toBe(+instance);
    });

    it("should not mutate the instance", () => {
      const instance = yuga("2024-05-15 10:20");
      const start = instance.startOf("M");
      const end = instance.endOf("M");

      expect(start).not.toBe(instance);
      expect(end).not.toBe(instance);
      expect(+instance).toBe(+yuga("2024-05-15 10:20"));
      expect(instance.date()).toBe(15);
    });

    it("should keep years 0-99 as is", () => {
      const instance = yuga("0050-05-15").startOf("y");

      expect(instance.year()).toBe(50);
      expect(yuga("0050-05-15").endOf("y").year()).toBe(50);
    });
  });

  describe("Intentional deviations", () => {
    it("should read lowercase q as a quarter", () => {
      // NOTE: Day.js core adds 1 ms for "q" (and "Q"), Moment ignores lowercase "q".
      expect(+dayjs("2024-05-15").add(1, loose("q"))).toBe(+dayjs("2024-05-15") + 1);
      expect(newYork("2024-05-15 10:20").add(1, "q").toISOString()).toBe(
        "2024-08-15T14:20:00.000Z"
      );
      expect(newYork("2024-11-30").add(-2, "q").toISOString()).toBe("2024-05-30T04:00:00.000Z");
      expect(newYork("2024-05-15 10:20").startOf("q").toISOString()).toBe(
        "2024-04-01T04:00:00.000Z"
      );
      expect(newYork("2024-02-15").endOf("q").toISOString()).toBe("2024-04-01T03:59:59.999999999Z");
    });

    it("should add a fraction of a calendar unit that Temporal refuses", () => {
      const plain = Temporal.PlainDate.from("2024-05-15");

      for (const [unit, key, whole, size] of [
        ["d", "days", "d", 1],
        ["D", "days", "d", 1],
        ["w", "weeks", "w", 7],
        ["M", "months", "M", 30],
        ["y", "years", "y", 365],
      ] as const) {
        for (const amount of [0.5, -0.5, 1.5, -1.9, 1 / 7]) {
          expect(() => plain.add({ [key]: amount })).toThrow(RangeError);

          const rest = Math.round((amount % 1) * size * 864e5);
          const expected = +yuga("2024-05-15").add(Math.trunc(amount), whole) + rest;

          expect(+yuga("2024-05-15").add(amount, unit)).toBe(expected);
          expect(+yuga("2024-05-15").subtract(-amount, unit)).toBe(expected);
        }
      }
    });

    it("should split hours and smaller units", () => {
      expect(yuga("2024-05-15 10:00").add(0.5, "h").minute()).toBe(30);
      expect(yuga("2024-05-15 10:00").add(1.5, "m").second()).toBe(30);
    });

    it("should keep the instance for no days", () => {
      // NOTE: The second 01:30 of New York's fall back isn't resolved again.
      const second = yuga("2024-11-03T06:30:00Z");

      expect(+second.add(0, "day")).toBe(+second);
      expect(+second.subtract(0, "w")).toBe(+second);
    });

    it("should keep the rounding of `Date`'s setters in set with a fraction", () => {
      expect(yuga("2024-05-15").set("M", 5.9).month()).toBe(5);
      expect(yuga("2024-05-15").set("y", 2025.5).year()).toBe(2025);
      expect(yuga("2024-05-15").weekday(4.5).date()).toBe(17);
    });

    it("should keep years 0-99 as written", () => {
      // NOTE: Day.js reads "0050" as 1950 and its setters move years 0-99 to 1900-1999.
      expect(dayjs("0050-01-31").year()).toBe(1950);
      expect(ymd(yuga("0050-01-31").add(1, "M"))).toBe("0050-02-28");
      expect(ymd(yuga("0048-01-31").add(1, "M"))).toBe("0048-02-29");
      expect(ymd(yuga("0099-12-31").add(1, "d"))).toBe("0100-01-01");
      expect(yuga("0100-01-01").subtract(1, "y").year()).toBe(99);
      expect(yuga("0000-06-15").add(-1, "y").year()).toBe(-1);
      expect(ymd(yuga("0050-05-15").startOf("q"))).toBe("0050-04-01");
      expect(ymd(yuga("0050-05-15").endOf("M"))).toBe("0050-05-31");
      expect(yuga("0050-05-15").endOf("M").hour()).toBe(23);
      // NOTE: 0050-05-18 is a Wednesday (proleptic Gregorian).
      expect(ymd(yuga("0050-05-18").startOf("w"))).toBe("0050-05-15");
      expect(ymd(yuga("0050-05-18").endOf("isoWeek"))).toBe("0050-05-22");
    });

    it("should add months into a DST gap on the 1st the same as Temporal (Day.js moves forward)", () => {
      useSystemZone("America/New_York");

      // NOTE: DST started on 1990-04-01 in New York (02:00 to 03:00), 30 April isn't in the gap: the
      // time stays 02:30, as Temporal adds the month to the date and keeps the wall clock.
      const value = "1990-03-30 02:30";
      expect(yuga(value).add(1, "M").hour()).toBe(2);
      expect(+yuga(value).add(1, "M")).toBe(added(value, 1));
      expect(+yuga("1987-04-30 02:59:40").add(12, "q")).toBe(added("1987-04-30 02:59:40", 36));
    });
  });

  describe("Branches", () => {
    it("should ignore the week start for ISO weeks", () => {
      const instance = yuga("2024-05-19 10:20");

      expect(+instance.locale(weekStarting(3)).startOf("isoWeek")).toBe(+new Date(2024, 4, 13));
      expect(+instance.locale(weekStarting(0)).endOf("isoWeek")).toBe(
        +new Date(2024, 4, 19, 23, 59, 59, 999)
      );
      expect(+instance.endOf("IsoWeeks")).toBe(+moment(instance.$e).endOf("isoWeek"));
    });

    it("should return the instance for milliseconds, an unknown unit is invalid", () => {
      const instance = yuga("2024-05-15 10:20:30.040");

      for (const unit of ["ms", "millisecond"]) {
        expect(+instance.startOf(unit as base.Unit)).toBe(+instance);
        expect(+instance.endOf(unit as base.Unit)).toBe(+instance);
      }

      // NOTE: Day.js returns the same moment.
      for (const unit of ["foo", ""]) {
        expect(instance.startOf(unit as base.Unit).isValid()).toBe(false);
        expect(instance.endOf(unit as base.Unit).isValid()).toBe(false);
        expect(instance.isSame(instance, unit as base.Unit)).toBe(false);
        expect(instance.isSameOrBefore(instance, unit as base.Unit)).toBe(false);
      }
    });

    it("should keep the time zone of the end of a unit", () => {
      const instance = zoned("2024-05-15T10:20", "Asia/Tokyo");

      for (const unit of ["y", "q", "M", "w", "d", "h", "isoWeek"] as const) {
        expect(instance.endOf(unit).$z).toBe("Asia/Tokyo");
        expect(instance.startOf(unit).$z).toBe("Asia/Tokyo");
      }
      expect(instance.endOf("q").toISOString()).toBe("2024-06-30T14:59:59.999999999Z");
      expect(instance.endOf("isoWeek").toISOString()).toBe("2024-05-19T14:59:59.999999999Z");
    });

    it("should be invalid out of range", () => {
      const max = yuga(8.64e15);

      expect(max.add(1, "ms").isValid()).toBe(dayjs(8.64e15).add(1, "ms").isValid());
      expect(max.add(1, "d").isValid()).toBe(dayjs(8.64e15).add(1, "d").isValid());
      expect(max.add(1, "M").isValid()).toBe(dayjs(8.64e15).add(1, "M").isValid());
      expect(yuga(-8.64e15).add(-1, "y").isValid()).toBe(dayjs(-8.64e15).add(-1, "y").isValid());
    });
  });

  describe("Properties", () => {
    const absolute = ["ms", "s", "m", "h"] as const;
    const calendar = ["d", "w", "M", "y"] as const;

    // NOTE: Adding moves the edges of the range (±8.64e15) out of it.
    test.prop(
      [arb.epoch({ edges: false }), arb.amount, arb.unit([...absolute, ...calendar, "q"])],
      { numRuns: 1500 }
    )(
      "should add and subtract any unit the same as Day.js and round trip",
      (epoch, amount, unit) => {
        const instance = yuga(epoch);
        const back = instance.add(amount, unit).subtract(amount, unit);
        // NOTE: Day.js core adds "q" as milliseconds, and its months move times out of a DST gap
        // on the 1st of the target month (see above), Temporal adds the calendar units (days and
        // weeks included, across DST gaps and skipped days) the same as yuga.
        const system = Temporal.Now.timeZoneId();
        const duration =
          unit === "d" || unit === "w" || unit === "M" || unit === "q" || unit === "y"
            ? {
                [{ d: "days", w: "weeks", M: "months", q: "months", y: "years" }[unit]]:
                  unit === "q" ? amount * 3 : amount,
              }
            : null;
        const expected = duration
          ? Temporal.Instant.fromEpochMilliseconds(epoch)
              .toZonedDateTimeISO(system)
              .add(duration)
              .subtract(duration).epochMilliseconds
          : +dayjs(epoch)
              .add(amount, unit as dayjs.ManipulateType)
              .subtract(amount, unit as dayjs.ManipulateType);

        // NOTE: Absolute units always round trip, calendar units unless the date is clamped
        // (Jan 31 + 1 month is Feb 29) or the wall clock, before or after, is in a DST gap or
        // repeated hour of the system's time zone.
        const wall = Temporal.Instant.fromEpochMilliseconds(epoch)
          .toZonedDateTimeISO(system)
          .toPlainDateTime();
        const roundTrips =
          absolute.includes(unit as (typeof absolute)[number]) ||
          (instance.date() <= 28 &&
            once(wall) &&
            once(
              wall.add({
                [{ d: "days", w: "weeks", M: "months", q: "months", y: "years" }[
                  unit as (typeof calendar)[number] | "q"
                ]]: unit === "q" ? amount * 3 : amount,
              })
            ));

        expect(+back).toBe(+expected);
        expect(+back).toBe(roundTrips ? epoch : +expected);
      }
    );

    // NOTE: The start of the first unit and the end of the last one are out of the range of dates
    // (±8.64e15), see below for its edges.
    const inRange = arb.epoch({ edges: false });
    const startUnits = ["y", "q", "M", "w", "isoWeek", "d", "h", "m", "s"] as const;

    test.prop([inRange, arb.unit(startUnits)], {
      numRuns: 1500,
    })("should contain the instance between the start and end of any unit", (epoch, unit) => {
      const instance = yuga(epoch);
      const start = instance.startOf(unit);
      const end = instance.endOf(unit);

      // NOTE: Temporal is the oracle: the unit's start and the start of the next one, as it reads
      // them in the system's time zone.
      const [first, next] = temporalBounds(epoch, unit);

      expect(+start).toBeLessThanOrEqual(epoch);
      expect(+end).toBeGreaterThanOrEqual(epoch);
      expect(+start).toBe(first);
      expect(+end).toBe(next - 1);
    });

    it("should end an hour a DST fall back of 30 minutes partly repeats at its last wall clock", () => {
      // NOTE: Lord Howe went back from 02:00+11:00 to 01:30+10:30 on 2004-03-28 and 2035-04-01, the
      // hour of 01:00+11:00 includes the repeated 01:30, it ends at 02:00+10:30 (see `wallBoundsOf`).
      for (const wall of ["2004-03-28T01:00", "2035-04-01T01:00"]) {
        const zone = "Australia/Lord_Howe";
        const start = Temporal.PlainDateTime.from(wall).toZonedDateTime(zone);
        const repeated = start.add({ hours: 1 });
        const end = start.add({ minutes: 90 });

        expect(partlyRepeated(start.epochMilliseconds, zone)).toBe(true);

        for (const instance of [start, repeated.subtract({ minutes: 1 }), repeated]) {
          const result = yuga.tz(instance.epochMilliseconds, zone);

          expect(+result.startOf("h")).toBe(start.epochMilliseconds);
          expect(+result.endOf("h")).toBe(end.epochMilliseconds - 1);
          expect(result.endOf("h").format("HH:mm:ss.SSS Z")).toBe("01:59:59.999 +10:30");
        }

        expect(+yuga.tz(end.epochMilliseconds, zone).startOf("h")).toBe(end.epochMilliseconds);
      }
    });

    it("should end an hour a DST fall back starts in the middle of at the next wall clock", () => {
      // NOTE: Chatham went back from 03:45+13:45 to 02:45+12:45 on 2004-03-21, the instant of the
      // change starts an hour of 15 minutes, which the next one follows at 03:00+12:45.
      const zone = "Pacific/Chatham";
      const start = 1079791200000;
      const next = Date.parse("2004-03-21T03:00+12:45");

      expect(partlyRepeated(start, zone)).toBe(true);
      expect(temporalBounds(start, "h", zone)).toEqual([start, next]);
      expect(+yuga.tz(start, zone).startOf("h")).toBe(start);
      expect(+yuga.tz(start, zone).endOf("h")).toBe(next - 1);
      expect(+yuga.tz(next, zone).startOf("h")).toBe(next);
      // NOTE: The hour before ends at the change, and is checked as any other.
      expect(partlyRepeated(start - 1, zone)).toBe(false);
    });

    it("should contain an instance at a DST gap that partly skips its hour", () => {
      // NOTE: Lord Howe skipped 02:00 to 02:30 on 2024-10-06, the instant of the change is 02:30.
      const zone = "Australia/Lord_Howe";
      const epoch = Date.parse("2024-10-06T02:30+11:00");

      expect(partlySkipped(epoch, zone)).toBe(true);
      expect(yuga.tz(epoch, zone).startOf("h").valueOf()).toBeLessThanOrEqual(epoch);
      expect(yuga.tz(epoch, zone).endOf("h").valueOf()).toBeGreaterThanOrEqual(epoch);
      // NOTE: And an instant away from any.
      expect(partlySkipped(Date.parse("2024-07-15T10:30+10:30"), zone)).toBe(false);
    });

    it("should bound the wall-clock hours of a DST gap and fall backs as #267 says", () => {
      // NOTE: Hand-worked from the transitions, the same for yuga, in a zone of its own or the
      // system's, and for the Temporal oracle (`temporalBounds`).
      // - Chatham skipped 02:45+12:45 to 03:45+13:45 on 2000-10-01: the hour of 02:00 is 45 minutes
      //   and the one of 03:00 starts at the gap's end, 15 minutes long. A minute isn't affected.
      // - Chatham went back from 03:45+13:45 to 02:45+12:45 on 2004-03-21, the instant of the change
      //   starts an hour of 15 minutes.
      // - Lord Howe went back from 02:00+11:00 to 01:30+10:30 on 2004-03-28, the hour of 01:00+11:00
      //   goes on to 02:00+10:30, 90 minutes long.
      // - New York went back from 02:00-04:00 to 01:00-05:00 on 2024-11-03, its two 01:00 hours are
      //   each an hour long.
      const cases: [string, string, string, string, string][] = [
        [
          "Pacific/Chatham",
          "2000-10-01T02:00:00+12:45",
          "h",
          "2000-10-01T02:00:00+12:45",
          "2000-10-01T02:44:59.999+12:45",
        ],
        [
          "Pacific/Chatham",
          "2000-10-01T02:44:59.999+12:45",
          "h",
          "2000-10-01T02:00:00+12:45",
          "2000-10-01T02:44:59.999+12:45",
        ],
        [
          "Pacific/Chatham",
          "2000-10-01T03:45:00+13:45",
          "h",
          "2000-10-01T03:45:00+13:45",
          "2000-10-01T03:59:59.999+13:45",
        ],
        [
          "Pacific/Chatham",
          "2000-10-01T02:44:30+12:45",
          "m",
          "2000-10-01T02:44:00+12:45",
          "2000-10-01T02:44:59.999+12:45",
        ],
        [
          "Pacific/Chatham",
          "2000-10-01T03:45:30+13:45",
          "m",
          "2000-10-01T03:45:00+13:45",
          "2000-10-01T03:45:59.999+13:45",
        ],
        [
          "Pacific/Chatham",
          "2004-03-21T02:45:00+12:45",
          "h",
          "2004-03-21T02:45:00+12:45",
          "2004-03-21T02:59:59.999+12:45",
        ],
        [
          "Australia/Lord_Howe",
          "2004-03-28T01:00:00+11:00",
          "h",
          "2004-03-28T01:00:00+11:00",
          "2004-03-28T01:59:59.999+10:30",
        ],
        [
          "Australia/Lord_Howe",
          "2004-03-28T01:45:00+10:30",
          "h",
          "2004-03-28T01:00:00+11:00",
          "2004-03-28T01:59:59.999+10:30",
        ],
        [
          "America/New_York",
          "2024-11-03T01:30:00-04:00",
          "h",
          "2024-11-03T01:00:00-04:00",
          "2024-11-03T01:59:59.999-04:00",
        ],
        [
          "America/New_York",
          "2024-11-03T01:30:00-05:00",
          "h",
          "2024-11-03T01:00:00-05:00",
          "2024-11-03T01:59:59.999-05:00",
        ],
      ];

      // NOTE: A browser can't set the system's time zone, the zone is named there.
      const settable = "process" in globalThis;

      for (const [zone, at, unit, start, end] of cases) {
        const epoch = Date.parse(at);
        const limits = [Date.parse(start), Date.parse(end)];
        const instances = [yuga.tz(epoch, zone)];

        expect(temporalBounds(epoch, unit, zone)).toEqual([limits[0], limits[1]! + 1]);

        if (settable) {
          useSystemZone(zone);
          instances.push(yuga(epoch));
        }

        for (const instance of instances) {
          expect([+instance.startOf(unit as "h"), +instance.endOf(unit as "h")]).toEqual(limits);
        }
      }

      // NOTE: The instant of the first case, as in the issue.
      expect(Date.parse("2000-10-01T02:00:00+12:45")).toBe(970319700000);
      expect(Date.parse("2004-03-28T01:00:00+11:00")).toBe(1080396000000);
    });

    test.prop([inRange, arb.unit(["y", "q", "M", "w", "d", "h", "m", "s"])], { numRuns: 1500 })(
      "should end any unit 1 ms before the start of the next one",
      (epoch, unit) => {
        const instance = yuga(epoch);
        const start = instance.startOf(unit);
        const after = start.add(1, unit);
        // NOTE: A start a DST gap moved (Santiago skipped the midnight of 1976-10-10, the week
        // starts at 01:00) moves the one a unit after it by as much, the next week starts at 00:00:
        // that start is started again. Otherwise (always in New York) a start plus a unit is the
        // next start as is.
        const moved = !onBoundary(start, unit);
        const next = moved ? after.startOf(unit) : after;
        // NOTE: Temporal's start of the next unit.
        const reference = temporalBounds(epoch, unit)[1];

        // NOTE: An hour a fall back off the hour starts or cuts isn't an hour long (Lord Howe's
        // 01:00+11:00 to 02:00+10:30, Chatham's 02:45+12:45 to 03:00), the next one starts at the
        // end and not an hour after the start.
        if (unit === "h" && partlyRepeated(epoch)) {
          const following = yuga(+instance.endOf(unit) + 1);

          expect(+following).toBe(reference);
          expect(+following.startOf(unit)).toBe(+following);
          expect(+following.endOf(unit)).toBeGreaterThan(+following);
          expect(+yuga(+following - 1).startOf(unit)).toBe(+start);

          return;
        }

        // NOTE: A DST gap that starts inside an hour, minute or second cuts it short (Chatham's
        // 02:45+12:45 to 03:45+13:45 ends the hour of 02:00 at 03:45, 45 minutes after it): the
        // next one starts at the transition, not a unit after the start.
        const cut =
          (unit === "h" || unit === "m" || unit === "s") &&
          reference < +next &&
          Temporal.Instant.fromEpochMilliseconds(reference)
            .toZonedDateTimeISO(Temporal.Now.timeZoneId())
            .add({ milliseconds: 1 })
            .getTimeZoneTransition("previous")?.epochMilliseconds === reference;

        expect(+instance.endOf(unit) + 1).toBe(cut ? reference : +next);
        expect(moved || +after.startOf(unit) === +after).toBe(true);
        expect(cut || +next === reference).toBe(true);
      }
    );

    // NOTE: At the edges of the range, a start or end past it is invalid, the same as Day.js and
    // Moment.js (#122).
    test.prop([arb.edge, arb.unit(startUnits)], { numRuns: 40 })(
      "should start and end any unit at the edges of the range in the range, or be invalid",
      (epoch, unit) => {
        for (const bound of [yuga(epoch).startOf(unit), yuga(epoch).endOf(unit)]) {
          expect(Math.abs(+bound) <= 8.64e15 || Number.isNaN(+bound)).toBe(true);
          expect(bound.isValid()).toBe(!Number.isNaN(+bound));
        }
      }
    );

    it("should start and end the hours, minutes and seconds at the edges of the range", () => {
      // NOTE: The shrunk counterexample of the property above (seed 20261202, path "0").
      expect(+yuga(8.64e15).endOf("s")).toBeNaN();
      expect(yuga(8.64e15).endOf("s").isValid()).toBe(false);
      expect(+yuga(8.64e15).startOf("s")).toBe(8.64e15);
      // NOTE: New York's offset is -04:56:02 at the start of the range, its minute starts before it.
      const first = yuga.tz(-8.64e15, "America/New_York");

      expect(+first.startOf("m")).toBeNaN();
      expect(+first.endOf("m")).toBe(-8.64e15 + 1999);
      expect(+yuga(-8.64e15, { utc: true }).startOf("h")).toBe(-8.64e15);
      expect(+yuga(8.64e15, { utc: true }).endOf("h")).toBeNaN();
      // NOTE: The second has no end in the range, the same as Day.js and Moment.js (and `"d"`).
      expect(yuga(8.64e15).isSame(8.64e15, "s")).toBe(false);
      expect(yuga(8.64e15).isSameOrBefore(8.64e15, "s")).toBe(true);
    });
  });

  // NOTE: Years and quarters compare fields rather than bounds (see `isSame`).
  describe("isSame by year or quarter", () => {
    test.prop(
      [
        arb.epoch(),
        arb.epoch(),
        fc.constantFrom(undefined, "UTC", ...arb.zones),
        arb.unit(["y", "year", "Q", "quarter"]),
      ],
      { numRuns: 3000 }
    )("should be within the bounds of the unit", (epoch, that, zone, unit) => {
      const instance = zone ? yuga(epoch).tz(zone) : yuga(epoch);
      const start = +instance.startOf(unit);
      const end = +instance.endOf(unit);

      for (const other of [that, start, end, start - 1, end + 1]) {
        expect(instance.isSame(other, unit)).toBe(start <= other && other <= end);
      }
    });

    it("should be false at the ends of the range and for invalid instances", () => {
      expect(yuga(8.64e15).isSame(8.64e15, "y")).toBe(false);
      expect(yuga(-8.64e15).isSame(-8.64e15, "Q")).toBe(false);
      expect(yuga(NaN).isSame(0, "y")).toBe(false);
      expect(yuga(0).isSame(NaN, "Q")).toBe(false);
    });
  });

  describe("Unit setters called as the accessors", () => {
    // NOTE: Every accessor sets through its own function (the getters stay inlined), each one is
    // the same as `set` with its unit, by Temporal and by Day.js's wall clock where it has one.
    const at = "2024-05-15T10:20:30.040";

    for (const zone of ["America/New_York", "Europe/Berlin", "UTC", "Pacific/Chatham"]) {
      it(`should set the hour as Temporal does across a DST change in ${zone}`, () => {
        for (const day of [
          "2024-03-10",
          "2024-03-31",
          "2024-11-03",
          "2024-10-27",
          "2024-04-07",
          "2024-09-29",
        ]) {
          for (const hour of [0, 1, 2, 3, 12, 23]) {
            const instance = zoned(`${day}T10:20:30.040`, zone);
            const result = instance.hour(hour);
            const expected = Temporal.PlainDateTime.from(`${day}T10:20:30.040`)
              .with({ hour })
              .toZonedDateTime(zone, { disambiguation: "compatible" });

            expect(result.valueOf()).toBe(instance.set("h", hour).valueOf());
            // NOTE: A skipped hour moves forward, a repeated one keeps the instance's offset (the
            // hour is the same, the offset can differ from Temporal's pick).
            expect(result.hour()).toBe(expected.hour);
          }

          for (const hour of [24, 25, -1, 1.5]) {
            const instance = zoned(`${day}T10:20:30.040`, zone);

            expect(instance.hour(hour).valueOf()).toBe(instance.set("h", hour).valueOf());
          }
        }
      });
    }

    it("should set each unit the same as `set` with its unit", () => {
      const units = {
        millisecond: "ms",
        second: "s",
        minute: "m",
        hour: "h",
        day: "d",
        week: "w",
        date: "D",
        month: "M",
        quarter: "q",
        year: "y",
      } as const;

      for (const [name, unit] of Object.entries(units)) {
        for (const value of [0, 1, 5, 11, 31, 59, 61, 100, 2020, -1, 1.5, NaN]) {
          const instance = yuga(at);
          const accessor = (<
            typeof instance & Record<string, (value: number) => base.Yuga<"bounds">>
          >instance)[name]!;

          expect(accessor.call(instance, value).valueOf()).toBe(
            instance.set(unit, value).valueOf()
          );
        }
      }
    });

    it("should call `Yuga.prototype.set` with its unit from every accessor", () => {
      const calls = [
        ["millisecond", "ms"],
        ["second", "s"],
        ["minute", "m"],
        ["hour", "h"],
        ["day", "d"],
        ["week", "w"],
        ["date", "D"],
        ["month", "M"],
        ["quarter", "q"],
        ["year", "y"],
      ] as const;
      for (const [name, unit] of calls) {
        const instance = yuga("2024-05-15T10:20:30.040Z");
        const accessor = (<
          typeof instance & Record<typeof name, (value?: number) => { valueOf(): number }>
        >instance)[name];

        expect(accessor.call(instance, 3).valueOf()).toBe(instance.set(unit, 3).valueOf());
      }
    });

    it("should read the unit after it was set, and keep an invalid instance invalid", () => {
      const instance = yuga(at);

      expect(instance.hour(5).hour()).toBe(5);
      expect(instance.month(1).month()).toBe(1);
      expect(instance.year(2020).year()).toBe(2020);
      expect(yuga(NaN).hour(5).isValid()).toBe(false);
      expect(yuga(NaN).month(5).isValid()).toBe(false);
    });
  });
});

/**
 * An amount as whole nanoseconds, a half away from zero.
 */
const nanoseconds = (amount: number, size: number) =>
  Math.sign(amount) * Math.round(Math.abs(amount * size));

describe("Fractions below a millisecond", () => {
  const factory = base.with(durations, inputs);

  // NOTE: The nanoseconds in one of each unit.
  const units = [
    ["ms", "milliseconds", 1e6],
    ["s", "seconds", 1e9],
    ["m", "minutes", 6e10],
    ["h", "hours", 3.6e12],
    ["us", "microseconds", 1e3],
    ["ns", "nanoseconds", 1],
  ] as const;

  it.for(units)("should move %s to the nearest nanosecond", ([unit, plural, size]) => {
    for (const start of ["2024-03-10T06:59:59.999999999Z", "1969-12-31T23:59:59.999500Z"]) {
      const date = factory.utc(start);

      for (const value of [0.5, 0.0005, 1.005, 1.7, 0.0000005, 0.0000015, 0.3, 1 / 3]) {
        for (const amount of [value, -value]) {
          const expected = Temporal.Instant.from(start)
            .add({ nanoseconds: nanoseconds(amount, size) })
            .toString();
          const results = [
            date.add(amount, unit),
            date.subtract(-amount, unit),
            date.add({ [plural]: amount }),
            date.subtract({ [plural]: -amount }),
            date.add(factory.duration(amount, unit)),
            date.add(factory.duration({ [plural]: amount })),
          ];

          expect(
            results.map((result) => Temporal.Instant.from(result.toISOString()).toString()),
            `${amount}${unit}`
          ).toEqual(results.map(() => expected));
        }
      }
    }
  });

  it("should move a fraction of a millisecond without a unit", () => {
    expect(factory.utc(0).add(0.5).toISOString()).toBe("1970-01-01T00:00:00.0005Z");
    expect(factory.utc(0).subtract(0.5).toISOString()).toBe("1969-12-31T23:59:59.9995Z");
  });

  it("should be invalid past the range of dates, and for a value that is no number", () => {
    expect(factory.utc(8.64e15).add(1.5, "ms").isValid()).toBe(false);
    expect(factory.utc(0).add(NaN, "s").isValid()).toBe(false);
    expect(factory.utc(0).add(Infinity, "ms").isValid()).toBe(false);
    expect(
      factory
        .utc(0)
        .subtract(0.5, <"ms">"parsec")
        .isValid()
    ).toBe(false);
  });
});
