import { yuga } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { utcOffsetOf } from "./helpers.js";

/**
 * DST property checks against Temporal, shared by `dst.test.ts` (time zones other than the
 * system's) and `dst-system.test.ts` (the system's time zone, the `Date` path).
 */

/**
 * Time zones with unusual transitions: 30-minute DST (Lord Howe), a 2-hour DST (Troll), midnight
 * transitions (Havana, Santiago, Beirut, Sao Paulo), negative DST (Dublin), a skipped day (Apia),
 * Ramadan pauses (Casablanca) and offsets in half hours (Tehran, St. John's).
 */
const zones = [
  "America/New_York",
  "Europe/Paris",
  "Europe/Dublin",
  "Australia/Lord_Howe",
  "America/Santiago",
  "America/Havana",
  "Asia/Beirut",
  "Pacific/Apia",
  "America/Sao_Paulo",
  "Africa/Casablanca",
  "Asia/Tehran",
  "Europe/London",
  "America/St_Johns",
  "Antarctica/Troll",
] as const;

export type Zone = (typeof zones)[number];

/**
 * How a test creates and parses instances in a time zone: named (`yuga.tz`) or the system's (the
 * time zone is switched to it first).
 */
export type Context = {
  /**
   * The instance of epoch milliseconds in a time zone.
   */
  of: (epoch: number, zone: Zone) => yuga.Yuga<"diff" | "bounds" | "format" | "setters">;
  /**
   * Parses a wall clock in a time zone, without a format and with one.
   */
  parse: (
    text: string,
    zone: Zone,
    format?: string
  ) => yuga.Yuga<"diff" | "bounds" | "format" | "setters">;
  /**
   * The instance in UTC and back in its time zone (`utc().local()` in the system's).
   */
  back: (
    instance: yuga.Yuga<"diff" | "bounds" | "format" | "setters">,
    zone: Zone
  ) => yuga.Yuga<"diff" | "bounds" | "format" | "setters">;
};

const instant = (epoch: number): Temporal.Instant => Temporal.Instant.fromEpochMilliseconds(epoch);

/**
 * The zoned date time of epoch milliseconds.
 */
const zonedOf = (epoch: number, zone: string): Temporal.ZonedDateTime =>
  instant(epoch).toZonedDateTimeISO(zone);

const transitionsIn = (zone: string, from: string, to: string): number[] => {
  const end = Temporal.Instant.from(to);
  const epochs: number[] = [];
  let zoned: Temporal.ZonedDateTime | null = Temporal.Instant.from(from).toZonedDateTimeISO(zone);

  while (
    (zoned = zoned.getTimeZoneTransition("next")) &&
    Temporal.Instant.compare(zoned.toInstant(), end) < 0
  )
    epochs.push(zoned.epochMilliseconds);

  return epochs;
};

/**
 * Every transition of each time zone in 2015-2026 and the 1970s, and its first one (the end of its
 * local mean time, offsets in seconds such as New York's -04:56:02).
 */
const transitions: Record<Zone, number[]> = Object.fromEntries(
  zones.map((zone) => [
    zone,
    [
      Temporal.Instant.from("1800-01-01T00:00Z")
        .toZonedDateTimeISO(zone)
        .getTimeZoneTransition("next")!.epochMilliseconds,
      ...transitionsIn(zone, "1970-01-01T00:00Z", "1980-01-01T00:00Z"),
      ...transitionsIn(zone, "2015-01-01T00:00Z", "2027-01-01T00:00Z"),
    ],
  ])
) as Record<Zone, number[]>;

/**
 * An instant close to a transition (mostly within 90 minutes, otherwise within a day), shrinking
 * towards the first transition of the first time zone and the transition itself. `at` is there to
 * read failures.
 */
const nearTransition: fc.Arbitrary<{ zone: Zone; epoch: number; at: string }> = fc
  .record({
    zone: fc.constantFrom(...zones),
    index: fc.nat(),
    minutes: fc.oneof(fc.integer({ min: -90, max: 90 }), fc.integer({ min: -1500, max: 1500 })),
    milliseconds: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 59_999 })),
  })
  .map(({ zone, index, minutes, milliseconds }) => {
    const list = transitions[zone];
    const epoch = list[index % list.length]! + minutes * 6e4 + milliseconds;

    return { zone, epoch, at: zonedOf(epoch, zone).toString() };
  });

/**
 * The offset of a zoned date time in minutes, rounded to 15 minutes the same as `utcOffset()`.
 */
const minutesOf = (zoned: Temporal.ZonedDateTime): number =>
  -Math.round(-zoned.offsetNanoseconds / 6e10 / 15) * 15 + 0;

/**
 * Checks the fields, the offset (`utcOffset()`, `format("Z")`), `tz(zone, true)` into another time
 * zone and the round trip through UTC.
 */
const checkInstant = (context: Context, zone: Zone, epoch: number, other: Zone): void => {
  const zoned = zonedOf(epoch, zone);
  const instance = context.of(epoch, zone);
  const minutes = minutesOf(zoned);
  const absolute = Math.abs(minutes);

  expect(instance.valueOf()).toBe(epoch);
  expect([
    instance.year,
    instance.month - 1,
    instance.day,
    instance.dayOfWeek % 7,
    instance.hour,
    instance.minute,
    instance.second,
    instance.millisecond,
  ]).toEqual([
    zoned.year,
    zoned.month - 1,
    zoned.day,
    zoned.dayOfWeek % 7,
    zoned.hour,
    zoned.minute,
    zoned.second,
    zoned.millisecond,
  ]);
  expect(utcOffsetOf(instance)).toBe(minutes);
  expect(instance.format("Z")).toBe(
    `${minutes < 0 ? "-" : "+"}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`
  );
  // NOTE: The wall clock keeps the instance's offset when the other time zone has it there,
  // Temporal's `offset: "prefer"` (the same time zone is a no-op in a repeated hour).
  expect(instance.tz(other, true).valueOf()).toBe(
    Temporal.ZonedDateTime.from(
      {
        year: zoned.year,
        month: zoned.month,
        day: zoned.day,
        hour: zoned.hour,
        minute: zoned.minute,
        second: zoned.second,
        millisecond: zoned.millisecond,
        timeZone: other,
        offset: zoned.offset,
      },
      { offset: "prefer" }
    ).epochMilliseconds
  );

  const back = context.back(instance, zone);

  expect(back.valueOf()).toBe(epoch);
  expect(back.hour).toBe(zoned.hour);
};

const addUnits = ["day", "week", "month", "year", "hour", "minute"] as const;

/**
 * Checks `add` and `subtract`, Temporal's `add` (`"compatible"`, adding nothing is the same
 * instant).
 */
const checkAdd = (
  context: Context,
  zone: Zone,
  epoch: number,
  unit: (typeof addUnits)[number],
  amount: number
): void => {
  const zoned = zonedOf(epoch, zone);
  const instance = context.of(epoch, zone);
  const duration = { [`${unit}s`]: amount };

  expect(instance.add(amount, unit).valueOf()).toBe(zoned.add(duration).epochMilliseconds);
  expect(instance.subtract(amount, unit).valueOf()).toBe(
    zoned.subtract(duration).epochMilliseconds
  );
};

const boundUnits = ["day", "week", "month", "year", "hour", "minute", "second"] as const;

type BoundUnit = (typeof boundUnits)[number];

/**
 * The start of a unit with Temporal: the first instant of the day (`startOfDay`) of the unit's
 * first day, or the wall clock rounded down (`round` with `"floor"`, which keeps the offset when
 * it's valid).
 */
const startOf = (zoned: Temporal.ZonedDateTime, unit: BoundUnit): Temporal.ZonedDateTime => {
  const date = zoned.toPlainDate();

  switch (unit) {
    case "day":
      return zoned.startOfDay();
    case "week":
      // NOTE: `en` weeks start on Sunday.
      return date.subtract({ days: zoned.dayOfWeek % 7 }).toZonedDateTime(zoned.timeZoneId);
    case "month":
      return date.with({ day: 1 }).toZonedDateTime(zoned.timeZoneId);
    case "year":
      return date.with({ month: 1, day: 1 }).toZonedDateTime(zoned.timeZoneId);
    default: {
      const floor = zoned.round({ smallestUnit: unit, roundingMode: "floor" });
      let transition: Temporal.ZonedDateTime | null = null;

      try {
        transition = zoned.add({ milliseconds: 1 }).getTimeZoneTransition("previous");
      } catch {
        // NOTE: The edge of Temporal's range, nothing is after it.
      }

      // NOTE: Any transition that rewinds the wall clock into another unit ends the unit before it
      // and starts the unit after it, whether the offset has seconds (Paris's 23:59:59 +00:09:21
      // was 23:50:39 +00:00, Algiers's 00:00:00 was 23:57:09) or is whole minutes or a day (Adak
      // 1867, Goose_Bay 1987): the floor of the wall clock, which is before the transition, is
      // another instant (23:50 LMT, ten minutes earlier). The same as `startOf`.
      // NOTE: A transition that skips a wall clock a floor lands in (a gap, Tehran's 1935 LMT end
      // jumped 00:00:00 to 00:04:16) moves the floor to the gap's end, after the instant itself: the
      // unit starts at the transition then, the instant's own.
      if (transition && Temporal.ZonedDateTime.compare(floor, zoned) > 0) return transition;

      if (transition && Temporal.ZonedDateTime.compare(floor, transition) < 0) {
        const wallOf = (zdt: Temporal.ZonedDateTime) =>
          zdt.toPlainDateTime().round({ smallestUnit: unit, roundingMode: "floor" });

        if (
          Temporal.PlainDateTime.compare(
            wallOf(transition.subtract({ milliseconds: 1 })),
            wallOf(transition)
          ) !== 0
        )
          return transition;
      }

      return floor;
    }
  }
};

/**
 * Checks `startOf`, `endOf` and `isSame` against an instant `minutes` away.
 */
const checkBounds = (
  context: Context,
  zone: Zone,
  epoch: number,
  unit: BoundUnit,
  minutes: number
): void => {
  const zoned = zonedOf(epoch, zone);
  const instance = context.of(epoch, zone);
  const start = startOf(zoned, unit).epochMilliseconds;
  const end = instance.endOf(unit).valueOf();

  expect(instance.startOf(unit).valueOf()).toBe(start);

  if (unit === "hour" || unit === "minute" || unit === "second") {
    // NOTE: The end is the first boundary after the instance minus 1 ms: its unit started by the
    // instance, and 1 ms later starts one. The unit is the instance's own (a floor that started
    // later would be a boundary in between), except right after the end of an LMT that rewinds the
    // wall clock by less than the unit, where Temporal's floor isn't monotonic (Paris's 23:59:59
    // +00:09:21 was 23:50:39 +00:00, its floor is 23:50 LMT).
    const floor = startOf(zonedOf(end, zone), unit).epochMilliseconds;

    expect(end).toBeGreaterThanOrEqual(epoch);
    expect(floor).toBeLessThanOrEqual(epoch);
    if (floor !== start) expect(zonedOf(end, zone).offset).not.toBe(zonedOf(floor, zone).offset);
    expect(startOf(zonedOf(end + 1, zone), unit).epochMilliseconds).toBe(end + 1);
  } else {
    const next = startOf(
      zonedOf(start, zone)
        .toPlainDate()
        .add({ [`${unit}s`]: 1 })
        .toZonedDateTime(zone),
      unit
    );

    expect(end).toBe(next.epochMilliseconds - 1);
  }

  // NOTE: Comparisons are within the bounds checked above. Calendar units are the same when their
  // starts are, a unit shorter than a day not always: right after the end of Paris's LMT (23:59:59
  // +00:09:21 was 23:50:39 +00:00) Temporal's floor of 23:50:39 is 23:50 LMT, ten minutes earlier.
  const other = epoch + minutes * 6e4;
  const same = other >= start && other <= end;

  if (end - start >= 864e5 - 36e5)
    expect(same).toBe(startOf(zonedOf(other, zone), unit).epochMilliseconds === start);
  expect(instance.isSame(other, unit)).toBe(same);
  expect(instance.isBefore(other, unit)).toBe(other > end);
  expect(instance.isAfter(other, unit)).toBe(other < start);
};

/**
 * The units `set` takes and their values, within range (Temporal's `with` constrains the rest).
 */
const setUnits = {
  millisecond: [0, 999],
  second: [0, 59],
  minute: [0, 59],
  hour: [0, 23],
  date: [1, 28],
  day: [0, 6],
  week: [1, 52],
  month: [0, 11],
  quarter: [1, 4],
  year: [1969, 2030],
} as const;

/**
 * A wall clock in a time zone, at the offset of another zoned date time when it's valid (Temporal's
 * `offset: "prefer"`), otherwise `"compatible"`.
 */
const preferring = (
  wall: Temporal.PlainDateTime,
  zoned: Temporal.ZonedDateTime
): Temporal.ZonedDateTime =>
  Temporal.ZonedDateTime.from(
    {
      year: wall.year,
      month: wall.month,
      day: wall.day,
      hour: wall.hour,
      minute: wall.minute,
      second: wall.second,
      millisecond: wall.millisecond,
      timeZone: zoned.timeZoneId,
      offset: zoned.offset,
    },
    { offset: "prefer" }
  );

/**
 * Checks `set` and the unit setters against Temporal's `with` (which keeps the offset when it's
 * still valid).
 */
const checkSet = (
  context: Context,
  zone: Zone,
  epoch: number,
  unit: keyof typeof setUnits,
  value: number
): void => {
  const zoned = zonedOf(epoch, zone);
  const instance = context.of(epoch, zone);
  const wall = zoned.toPlainDateTime();
  let expected: Temporal.ZonedDateTime;

  switch (unit) {
    case "date":
      expected = zoned.with({ day: value });
      break;
    case "day":
      expected = preferring(wall.add({ days: value - (zoned.dayOfWeek % 7) }), zoned);
      break;
    case "week":
      expected = preferring(wall.add({ weeks: value - zoned.weekOfYear! }), zoned);
      break;
    case "month":
      expected = zoned.with({ month: value + 1 });
      break;
    case "quarter":
      expected = zoned.with({ month: zoned.month + 3 * (value - Math.ceil(zoned.month / 3)) });
      break;
    default:
      expected = zoned.with({ [unit]: value });
  }

  expect(
    (<typeof instance & yuga.Yuga<"weeks" | "setters">>instance).set(unit, value).valueOf()
  ).toBe(expected.epochMilliseconds);
  expect((<typeof instance & yuga.Yuga<"weeks">>instance)[unit](value).valueOf()).toBe(
    expected.epochMilliseconds
  );
};

const diffUnits = ["day", "month", "hour"] as const;

/**
 * Moment.js's (and Day.js's) month difference with Temporal's `add`, see `src/diff.ts`. A `b` in
 * the second pass of a repeated hour, at the wall time of the anchor whole months from `a`, is the
 * anchor, as `monthsBetween` in `diff.test.ts`.
 */
const monthDiff = (a: Temporal.ZonedDateTime, b: Temporal.ZonedDateTime): number => {
  if (a.day < b.day) return -monthDiff(b, a);

  const whole = (b.year - a.year) * 12 + (b.month - a.month);
  const anchorOf = (months: number) => a.add({ months }).epochMilliseconds;
  let anchor = anchorOf(whole);

  if (
    whole !== 0 &&
    b.epochMilliseconds > anchor &&
    b.toPlainDateTime().equals(a.add({ months: whole }).toPlainDateTime())
  )
    anchor = b.epochMilliseconds;

  const behind = b.epochMilliseconds < anchor;
  const anchor2 = anchorOf(whole + (behind ? -1 : 1));

  return -(whole + (b.epochMilliseconds - anchor) / (behind ? anchor - anchor2 : anchor2 - anchor));
};

/**
 * Checks `diff` with an instant `minutes` away, as integers and floats, and `exact`.
 */
const checkDiff = (
  context: Context,
  zone: Zone,
  epoch: number,
  unit: (typeof diffUnits)[number],
  minutes: number
): void => {
  const zoned = zonedOf(epoch, zone);
  const other = zonedOf(epoch + minutes * 6e4, zone);
  const instance = context.of(epoch, zone);
  const that = context.of(other.epochMilliseconds, zone);
  // NOTE: Days are wall-clock days (the offsets rounded the same as `utcOffset()`), months are
  // Moment.js's, hours are exact time.
  const float =
    unit === "hour"
      ? (epoch - other.epochMilliseconds) / 36e5
      : unit === "day"
        ? (epoch - other.epochMilliseconds - (minutesOf(other) - minutesOf(zoned)) * 6e4) / 864e5
        : monthDiff(zoned, other);

  expect(instance.diff(that, unit, true)).toBeCloseTo(float, 9);
  expect(instance.diff(that, unit)).toBe(Math.trunc(float) + 0);

  if (unit !== "hour") {
    let exact: number;

    try {
      exact = other.until(zoned).total({ unit, relativeTo: other });
    } catch {
      // NOTE: V8's Temporal (Node.js 26) throws an internal error for some negative durations
      // relative to a day with a DST gap (2016-03-14T02:01 until 2016-03-13T03:00 in New York),
      // `exact` calls the same.
      return;
    }

    expect(
      (<typeof instance & yuga.Yuga<"preciseDiff" | "diff">>instance).diff(that, unit, {
        exact: true,
        float: true,
      })
    ).toBeCloseTo(exact, 9);
  }
};

/**
 * Checks parsing a wall clock `minutes` from the wall clock of a transition (gaps move forward,
 * repeated times are the earlier offset), with and without a format.
 */
const checkParse = (
  context: Context,
  zone: Zone,
  transition: number,
  minutes: number,
  milliseconds: number
): void => {
  const wall = zonedOf(transition - 1, zone)
    .toPlainDateTime()
    .round({ smallestUnit: "minute", roundingMode: "ceil" })
    .add({ minutes })
    .add({ milliseconds });
  const text = wall.toString({ smallestUnit: "millisecond" });
  const expected = wall.toZonedDateTime(zone).epochMilliseconds;

  expect(context.parse(text, zone).valueOf()).toBe(expected);
  expect(context.parse(text.replace("T", " "), zone, "YYYY-MM-DD HH:mm:ss.SSS").valueOf()).toBe(
    expected
  );
};

/**
 * Defines the DST suite: every transition at fixed distances, then properties over instants close
 * to transitions, units and amounts (fast-check, with the shared seed of `setup.ts`).
 *
 * @param enter - Called with the time zone before each check (the system's switches to it).
 */
export const defineDstSuite = (context: Context, enter: (zone: Zone) => void): void => {
  const params = { numRuns: 200 };

  describe("every transition", () => {
    it.each(zones)("%s", (zone) => {
      enter(zone);

      const other = zones[(zones.indexOf(zone) + 1) % zones.length]!;

      for (const transition of transitions[zone]) {
        for (const minutes of [-60, -30, -1, 0, 1, 30, 59, 60]) {
          const epoch = transition + minutes * 6e4;

          checkInstant(context, zone, epoch, other);
          checkAdd(context, zone, epoch, "day", 1);
          checkAdd(context, zone, epoch, "month", -1);
          checkAdd(context, zone, epoch, "hour", 1);
          checkBounds(context, zone, epoch, "hour", 30);
          checkBounds(context, zone, epoch, "day", -30);
          checkSet(context, zone, epoch, "hour", 1);
          checkSet(context, zone, epoch, "minute", 0);
          checkDiff(context, zone, epoch, "day", 1500);
        }

        for (const minutes of [-90, -30, 0, 30, 90])
          checkParse(context, zone, transition, minutes, 0);
      }
    });
  });

  // NOTE: `b` is in the second pass of a repeated hour, at the wall time 3 months before `a`: a whole
  // month difference, which the properties reach on rare seeds only.
  it("should diff whole months to the second pass of a repeated hour", () => {
    const zone = "America/Santiago";
    const a = Temporal.ZonedDateTime.from("2016-08-14T23:45:00-03:00[America/Santiago]");

    enter(zone);
    checkDiff(context, zone, a.epochMilliseconds, "month", -132_420);
  });

  describe("properties", () => {
    test.prop([nearTransition, fc.constantFrom(...zones)], params)(
      "fields, offset, tz(zone, true) and the round trip through UTC",
      ({ zone, epoch }, other) => {
        enter(zone);
        checkInstant(context, zone, epoch, other);
      }
    );

    test.prop(
      [nearTransition, fc.constantFrom(...addUnits), fc.integer({ min: -30, max: 30 })],
      params
    )("add and subtract", ({ zone, epoch }, unit, amount) => {
      enter(zone);
      checkAdd(context, zone, epoch, unit, amount);
    });

    test.prop(
      [nearTransition, fc.constantFrom(...boundUnits), fc.integer({ min: -1500, max: 1500 })],
      params
    )("startOf, endOf, isSame, isBefore and isAfter", ({ zone, epoch }, unit, minutes) => {
      enter(zone);
      checkBounds(context, zone, epoch, unit, minutes);
    });

    test.prop(
      [
        nearTransition,
        fc
          .constantFrom(...(Object.keys(setUnits) as (keyof typeof setUnits)[]))
          .chain((unit) =>
            fc
              .integer({ min: setUnits[unit][0], max: setUnits[unit][1] })
              .map((value) => ({ unit, value }))
          ),
      ],
      params
    )("set, keeping the offset when it's valid", ({ zone, epoch }, { unit, value }) => {
      enter(zone);
      checkSet(context, zone, epoch, unit, value);
    });

    test.prop(
      [
        nearTransition,
        fc.constantFrom(...diffUnits),
        fc.oneof(
          fc.integer({ min: -1500, max: 1500 }),
          fc.integer({ min: -200 * 1440, max: 200 * 1440 })
        ),
      ],
      params
    )("diff", ({ zone, epoch }, unit, minutes) => {
      enter(zone);
      checkDiff(context, zone, epoch, unit, minutes);
    });

    test.prop(
      [
        fc.constantFrom(...zones),
        fc.nat(),
        fc.integer({ min: -90, max: 150 }),
        fc.integer({ min: 0, max: 59_999 }),
      ],
      params
    )("parsing wall clocks in gaps and overlaps", (zone, index, minutes, milliseconds) => {
      enter(zone);
      checkParse(
        context,
        zone,
        transitions[zone][index % transitions[zone].length]!,
        minutes,
        milliseconds
      );
    });
  });
};
