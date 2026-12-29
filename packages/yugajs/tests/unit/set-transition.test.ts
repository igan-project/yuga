import { setters } from "@/addons/setters/index.js";
import { format } from "@/addons/format/index.js";
import { yuga as base } from "@/index.js";
import { fromWall, type Wall } from "@/internal.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";

const yuga = base.with(format, setters);

// NOTE: `set` across a change of offset resolves the new wall clock with the offset windows around
// it rather than Temporal (see `fromWall`). These properties compare it with Temporal: `with` (the
// instance's offset when it's still valid, `"compatible"` otherwise), and `toZonedDateTime`, which
// `fromWall` used before for every wall clock close to a transition.

/**
 * Time zones with odd transitions: 30-minute DST (Lord Howe), +12:45/+13:45 (Chatham), the midnight
 * fall back of 1987-2010 (St. John's), the day Apia skipped (2011-12-30), negative DST (Dublin),
 * and the local mean time every one of them starts with (offsets in seconds).
 */
const zones = [
  "Australia/Lord_Howe",
  "Pacific/Chatham",
  "America/St_Johns",
  "Pacific/Apia",
  "Europe/Dublin",
  "Europe/Berlin",
  "America/New_York",
] as const;

/**
 * Every transition of each time zone, from its local mean time to 2030.
 */
const transitions = Object.fromEntries(
  zones.map((zone) => {
    const epochs: number[] = [];
    let zoned: Temporal.ZonedDateTime | null =
      Temporal.Instant.from("1800-01-01T00:00Z").toZonedDateTimeISO(zone);

    while ((zoned = zoned.getTimeZoneTransition("next")) && zoned.year < 2030)
      epochs.push(zoned.epochMilliseconds);

    return [zone, epochs];
  })
) as Record<(typeof zones)[number], number[]>;

/**
 * The clock units `set` moves the wall clock by, Temporal's name for each and the values that
 * overflow (the same as `Date`'s setters) on either side.
 */
const units = {
  millisecond: [-1e8, 1e8],
  second: [-200_000, 200_000],
  minute: [-3000, 3000],
  hour: [-60, 60],
  date: [-40, 70],
} as const;

type Unit = keyof typeof units;

/**
 * A unit and a value: half of them in range (Temporal's `with` takes them as is), the others
 * overflowing.
 */
const field: fc.Arbitrary<{ unit: Unit; value: number }> = fc
  .constantFrom(...(Object.keys(units) as Unit[]))
  .chain((unit) =>
    fc
      .oneof(
        fc.integer({ min: unit === "date" ? 1 : 0, max: unit === "date" ? 28 : 59 }),
        fc.integer({ min: units[unit][0], max: units[unit][1] })
      )
      .map((value) => ({ unit, value }))
  );

/**
 * The wall clock of a zoned date time with one field set, overflowing the same as `Date`'s setters
 * (`hour(25)` is 01:00 the next day), `null` past the range of Temporal's wall clocks.
 */
const wallWith = (
  zoned: Temporal.ZonedDateTime,
  unit: Unit,
  value: number
): Temporal.PlainDateTime | null => {
  const wall = zoned.toPlainDateTime();

  try {
    return unit === "date"
      ? wall.with({ day: 1 }).add({ days: value - 1 })
      : wall.with({ [unit]: 0 }).add({ [`${unit}s`]: value });
  } catch {
    return null;
  }
};

/**
 * The epoch of a wall clock in a time zone: at an offset when it's valid (`with`'s `"prefer"`), the
 * `"compatible"` one otherwise, `NaN` past the range of dates.
 */
const resolve = (wall: Temporal.PlainDateTime | null, zone: string, offset?: string): number => {
  if (!wall) return NaN;

  try {
    return Temporal.ZonedDateTime.from(
      {
        year: wall.year,
        month: wall.month,
        day: wall.day,
        hour: wall.hour,
        minute: wall.minute,
        second: wall.second,
        millisecond: wall.millisecond,
        timeZone: zone,
        ...(offset ? { offset } : {}),
      },
      { offset: "prefer", disambiguation: "compatible" }
    ).epochMilliseconds;
  } catch {
    return NaN;
  }
};

/**
 * The `Wall` (a 0-indexed month) of a Temporal wall clock.
 */
const wallOf = (wall: Temporal.PlainDateTime): Wall => [
  wall.year,
  wall.month - 1,
  wall.day,
  wall.hour,
  wall.minute,
  wall.second,
  wall.millisecond,
];

/**
 * The 400 years after which the calendar repeats itself, in milliseconds.
 */
const cycle = 12_622_780_800_000;

/**
 * Checks `set` and the unit's setter against Temporal, and `fromWall` with and without the
 * instance's offset.
 *
 * NOTE: Temporal can't resolve wall clocks within a day of the ends of the range of dates, there
 * the expected epoch is resolved `cycles` 400 years toward the Unix Epoch and moved back (the
 * offsets there are the fixed local mean time), `NaN` past the range.
 */
const check = (zone: string, epoch: number, unit: Unit, value: number, cycles = 0): void => {
  const instance = yuga.tz(epoch, zone);
  const zoned = Temporal.Instant.fromEpochMilliseconds(epoch - cycles * cycle).toZonedDateTimeISO(
    zone
  );
  const wall = wallWith(zoned, unit, value);
  const back = (moved: number) => {
    const result = moved + cycles * cycle;

    return Math.abs(result) <= 8.64e15 ? result : NaN;
  };
  const expected = back(resolve(wall, zone, zoned.offset));
  const inRange = unit === "date" ? value >= 1 && value <= 28 : value >= 0 && value <= 59;

  // NOTE: In range, the same as `with` itself.
  if (inRange && (unit !== "hour" || value < 24))
    expect(expected).toBe(
      back(zoned.with({ [unit === "date" ? "day" : unit]: value }).epochMilliseconds)
    );

  expect(instance.set(unit, value).valueOf()).toBe(expected);
  expect(instance[unit](value).valueOf()).toBe(expected);

  if (wall) {
    const moved = wallOf(wall);

    moved[0] += cycles * 400;
    expect(fromWall(moved, zone, instance)).toBe(expected);
    expect(fromWall(moved, zone)).toBe(back(resolve(wall, zone)));
  }
};

/**
 * An instant within a day of a transition (mostly within 90 minutes), shrinking toward the
 * transition itself.
 */
const nearTransition = fc
  .record({
    zone: fc.constantFrom(...zones),
    index: fc.nat(),
    minutes: fc.oneof(fc.integer({ min: -90, max: 90 }), fc.integer({ min: -1440, max: 1440 })),
    milliseconds: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 59_999 })),
  })
  .map(({ zone, index, minutes, milliseconds }) => {
    const list = transitions[zone];

    return { zone, epoch: list[index % list.length]! + minutes * 6e4 + milliseconds };
  });

/**
 * Mocks the transitions of a zone: the nearest of the real one and a fake one every 12 hours (the
 * offsets stay the real ones), `null` past the range of dates.
 */
const mockTransitions = (zone: string) => {
  const step = 432e5;
  const { prototype } = Temporal.ZonedDateTime;
  const getTimeZoneTransition = <
    (this: Temporal.ZonedDateTime, direction: string) => Temporal.ZonedDateTime | null
  >prototype.getTimeZoneTransition;

  return vi.spyOn(prototype, "getTimeZoneTransition").mockImplementation(<
    typeof prototype.getTimeZoneTransition
  >function (this: Temporal.ZonedDateTime, direction: string) {
    if (this.timeZoneId !== zone) return getTimeZoneTransition.call(this, direction);

    const next = direction === "next";
    const previous = Math.floor(this.epochMilliseconds / step) * step;
    const fake = next ? previous + step : previous;
    const real: Temporal.ZonedDateTime | null = getTimeZoneTransition.call(this, direction);
    const epoch = real
      ? next
        ? Math.min(real.epochMilliseconds, fake)
        : Math.max(real.epochMilliseconds, fake)
      : fake;

    return Math.abs(epoch) > 8.64e15
      ? null
      : Temporal.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);
  });
};

describe("set across a change of offset", () => {
  test.prop([nearTransition, field], { numRuns: 3000 })(
    "the same as Temporal's with, and toZonedDateTime without the offset",
    ({ zone, epoch }, { unit, value }) => {
      check(zone, epoch, unit, value);
    }
  );

  test.prop(
    [
      fc.constantFrom(...zones),
      fc.constantFrom(
        -8.64e15,
        -8.64e15 + 1,
        -8.64e15 + 864e5,
        8.64e15 - 864e5,
        8.64e15 - 1,
        8.64e15
      ),
      field,
    ],
    { numRuns: 500 }
  )("at the ends of the range of dates", (zone, epoch, { unit, value }) => {
    check(zone, epoch, unit, value, Math.sign(epoch));
  });

  it("should move a skipped time forward and keep a valid offset", () => {
    // NOTE: Berlin springs forward at 02:00 on 2024-03-31, falls back at 03:00 on 2024-10-27.
    const spring = yuga.tz("2024-03-31 01:50", "Europe/Berlin");
    const fall = yuga.tz(Date.parse("2024-10-27T02:50:00+01:00"), "Europe/Berlin");

    expect(spring.set("minute", 70).format()).toBe("2024-03-31T03:10:00+02:00");
    expect(spring.set("hour", 2).format()).toBe("2024-03-31T03:50:00+02:00");
    expect(yuga.tz("2024-03-31 03:10", "Europe/Berlin").set("hour", 1).format()).toBe(
      "2024-03-31T01:10:00+01:00"
    );
    expect(fall.set("minute", 10).format()).toBe("2024-10-27T02:10:00+01:00");
    expect(fall.set("hour", 1).set("hour", 2).format()).toBe("2024-10-27T02:50:00+02:00");
    // NOTE: Apia skipped December 30th, 2011, its noon moves forward by the day.
    expect(yuga.tz("2011-12-29 12:00", "Pacific/Apia").set("hour", 36).format()).toBe(
      "2011-12-31T12:00:00+14:00"
    );
  });

  it("should fall back to Temporal for two transitions within a day", () => {
    // NOTE: No time zone has two transitions within a day of each other (yet), Dubai pretends to
    // have one every 12 hours (its offset stays +04:00). It isn't read anywhere else in this file, so
    // its offset windows aren't cached yet.
    const zone = "Asia/Dubai";
    const step = 432e5;
    const { prototype } = Temporal.ZonedDateTime;
    // NOTE: The core only passes a direction, not the options object of the last overload.
    const getTimeZoneTransition = <
      (this: Temporal.ZonedDateTime, direction: string) => Temporal.ZonedDateTime | null
    >prototype.getTimeZoneTransition;
    const spy = vi.spyOn(prototype, "getTimeZoneTransition").mockImplementation(<
      typeof prototype.getTimeZoneTransition
    >function (this: Temporal.ZonedDateTime, direction: string) {
      if (this.timeZoneId !== zone) return getTimeZoneTransition.call(this, direction);

      const previous = Math.floor(this.epochMilliseconds / step) * step;

      return Temporal.Instant.fromEpochMilliseconds(
        direction === "next" ? previous + step : previous
      ).toZonedDateTimeISO(zone);
    });

    try {
      const instance = yuga.tz("2024-05-15 10:00", zone);
      const wall: Wall = [2024, 4, 16, 3, 0, 0, 0];

      expect(instance.set("hour", 27).format()).toBe("2024-05-16T03:00:00+04:00");
      expect(fromWall(wall, zone)).toBe(Date.parse("2024-05-16T03:00:00+04:00"));
      expect(fromWall(wall, zone, instance)).toBe(Date.parse("2024-05-16T03:00:00+04:00"));
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  describe("with a transition every 12 hours added to the real ones", () => {
    it("should prefer the offset of the instance only when it's valid for the wall clock", () => {
      // NOTE: Chicago falls back at 02:00 CDT on 2024-11-03. Not read anywhere else in this file.
      const zone = "America/Chicago";
      const spy = mockTransitions(zone);

      try {
        const second = yuga("2024-11-03T07:30:00Z").tz(zone);
        const first = yuga("2024-11-03T06:30:00Z").tz(zone);

        expect(fromWall([2024, 10, 3, 1, 30, 0, 0], zone, second)).toBe(
          Date.parse("2024-11-03T01:30:00-06:00")
        );
        expect(fromWall([2024, 10, 3, 3, 0, 0, 0], zone, first)).toBe(
          Date.parse("2024-11-03T03:00:00-06:00")
        );
      } finally {
        spy.mockRestore();
      }
    });

    it("should be NaN past the range of dates, with and without an instance", () => {
      const zone = "Pacific/Honolulu";
      const spy = mockTransitions(zone);

      try {
        const wall: Wall = [275760, 8, 13, 0, 0, 0, 0];

        expect(fromWall(wall, zone)).toBeNaN();
        expect(fromWall(wall, zone, yuga(8.6e15).tz("Pacific/Honolulu"))).toBeNaN();
      } finally {
        spy.mockRestore();
      }
    });
  });
});
