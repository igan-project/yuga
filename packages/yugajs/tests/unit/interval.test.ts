import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
// cspell:ignore mai juin
import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { iso as isoExtension } from "@/addons/iso/index.js";
import { Yuga, yuga as core, type yuga as yugaType } from "@/index.js";
import { interval } from "@/addons/interval/index.js";
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { DateTime, Duration, Interval } from "luxon";
import { Temporal as Oracle } from "temporal-polyfill/implementation";
import { describe, expect, it, vi } from "vitest";
import { inspect } from "./helpers.js";
import { zones } from "./arbitraries.js";
import { checkRatio, useSystemZone } from "./helpers.js";

const yuga = core.with(
  interval,
  recurrence,
  chronology,
  isoExtension,
  diff,
  bounds,
  rfc2822,
  setters,
  get,
  zoneNames
);

// NOTE: A unit only an addon knows, the decade of the year, by `startOf`, `endOf` and `diff`.
const decade = (value: yugaType.Yuga) => Math.floor(value.year() / 10);
// NOTE: `startOf`, `endOf` and `diff` are the addons', on the factory's own class.
const diffProto = <Record<string, Function>>Object.getPrototypeOf(yuga());
const original = {
  startOf: diffProto["startOf"]!,
  endOf: diffProto["endOf"]!,
  diff: diffProto["diff"]!,
};

diffProto["startOf"] = function (this: yugaType.Yuga<"bounds" | "setters">, unit: string) {
  return unit === "decade"
    ? this.year(decade(this) * 10).startOf("year")
    : original.startOf.call(this, unit);
};
diffProto["endOf"] = function (this: yugaType.Yuga<"bounds" | "setters">, unit: string) {
  return unit === "decade"
    ? this.year(decade(this) * 10 + 9).endOf("year")
    : original.endOf.call(this, unit);
};
diffProto["diff"] = function (
  this: yugaType.Yuga,
  that: yugaType.Yuga,
  unit: string,
  ...rest: unknown[]
) {
  return unit === "decade"
    ? decade(this) - decade(yuga(that))
    : original.diff.call(this, that, unit, ...rest);
};

type YugaInterval = yugaType.Interval;

const day = 864e5;
const hour = 36e5;

/**
 * The epochs of the ends of an interval (yugajs or Luxon), `null` for none.
 */
const ends = (value: YugaInterval | Interval | null) =>
  value && value.start && value.end ? [+value.start, +value.end] : null;

const endsOf = (list: (YugaInterval | Interval | null)[]) => list.map(ends);

/**
 * A Luxon interval of the same moments, in a time zone.
 */
const luxon = (value: YugaInterval, zone = value.tz()) =>
  Interval.fromDateTimes(
    DateTime.fromMillis(+value.start, { zone }),
    DateTime.fromMillis(+value.end, { zone })
  );

/**
 * An interval between two wall clocks in New York.
 */
const newYork = (start: string, end: string) =>
  yuga.interval(yuga.tz(start, "America/New_York"), yuga.tz(end, "America/New_York"));

const between = (start: number, end: number, zone?: string) =>
  zone ? yuga.interval(yuga.tz(start, zone), yuga.tz(end, zone)) : yuga.interval(start, end);

const iso = (value: YugaInterval | null) => value?.toISOString() ?? null;

// NOTE: The reference is the previous reading: a `/` in an annotation (`[Europe/Paris]`) isn't the
// interval's, a duration is `[+-]?P` in any case. Both are the ends of a string without a `]` too.
const isDuration = (part: string) => /^[+-]?P/i.test(part);
const reference = (text: string) => {
  const [start = "", end, extra] = text.split(/\/(?![^[]*\])/);
  return end === undefined || extra !== undefined
    ? yuga.interval(null, null)
    : isDuration(start)
      ? yuga.interval({ end, duration: start })
      : isDuration(end)
        ? yuga.interval({ start, duration: end })
        : yuga.interval(start, end);
};

// NOTE: Luxon reads IANA names, not the fixed offsets of the list (`+05:30`).
const namedZones = zones.filter((zone) => /^[A-Z]/.test(zone));

/**
 * Intervals between 2023 and 2025 (every DST change of those years), up to 120 days long, a tenth
 * of them empty, in one of the time zones.
 */
const spanOf = (maxLength = 120 * day) =>
  fc
    .tuple(
      fc.integer({ min: Date.UTC(2023, 0, 1), max: Date.UTC(2025, 0, 1) }),
      fc.oneof(
        { weight: 9, arbitrary: fc.integer({ min: 1, max: maxLength }) },
        { weight: 1, arbitrary: fc.constant(0) }
      )
    )
    .map(([start, length]) => [start, start + length] as const);

/**
 * The hours an interval touches by Temporal's wall-clock hours and their offsets, as many as the
 * minutes' steps find (a transition is on a quarter hour, the last moment is the one before the
 * end, never empty).
 */
const touched = (start: number, end: number, zone: string) => {
  const keys = new Set<string>();
  const add = (epoch: number) => {
    const at = Oracle.Instant.fromEpochMilliseconds(epoch).toZonedDateTimeISO(zone);

    keys.add(
      `${at.toPlainDateTime().round({ smallestUnit: "hour", roundingMode: "floor" })}${at.offset}`
    );
  };

  for (let epoch = start; epoch < end; epoch += 9e5) add(epoch);
  add(end - 1);

  return keys.size;
};

/**
 * An interval in Chatham, from 2023-01-01 by default.
 */
const chatham = (end: number, from = 1672531200000) => between(from, end, "Pacific/Chatham");

const zoneArbitrary = fc.constantFrom(...namedZones);

describe("Creating", () => {
  it("should take two parsables, in the start's time zone and locale", () => {
    const start = yuga.tz("2024-05-15 10:00", "Asia/Tokyo").locale("fr");
    const value = yuga.interval(start, "2024-05-15T12:00:00Z");

    expect(value.start).toBe(start);
    expect(value.end.tz()).toBe("Asia/Tokyo");
    expect(value.end.locale()).toBe("fr");
    expect(value.toISOString()).toBe("2024-05-15T01:00:00.000Z/2024-05-15T12:00:00.000Z");
    expect(yuga.interval(new Date(0), 1000).length()).toBe(1000);
    // NOTE: The same instance when it's already in the start's time zone and locale.
    const end = yuga("2024-05-16");

    expect(yuga.interval("2024-05-15", end).end).toBe(end);
  });

  it("should take an end of now when only one parsable is given", () => {
    // NOTE: Not in the types, a single string is an ISO 8601 interval.
    const value = yuga.interval(<never>new Date(+yuga() - hour));

    expect(value.length("minute")).toBe(60);
  });

  it("should take every pair of start, end and duration, against Luxon", () => {
    const start = "2024-03-09T02:30:00";
    const end = "2024-04-30T10:00:00";
    const durations: [NonNullable<Parameters<typeof yuga.duration>[0]>, object][] = [
      [{ hours: 30 }, { hours: 30 }],
      [{ days: 1 }, { days: 1 }],
      [
        { months: 1, days: 2 },
        { months: 1, days: 2 },
      ],
      ["P1M2DT3H", { months: 1, days: 2, hours: 3 }],
      [yuga.duration({ weeks: 2 }), { weeks: 2 }],
      [Temporal.Duration.from({ months: 1 }), { months: 1 }],
      [5000, { milliseconds: 5000 }],
    ];

    expect(ends(yuga.interval({ start, end }))).toEqual(
      ends(Interval.fromDateTimes(DateTime.fromISO(start), DateTime.fromISO(end)))
    );

    for (const [mine, theirs] of durations) {
      expect(ends(yuga.interval({ start, duration: mine }))).toEqual(
        ends(Interval.after(DateTime.fromISO(start), theirs))
      );
      expect(ends(yuga.interval({ duration: mine, end }))).toEqual(
        ends(Interval.before(DateTime.fromISO(end), theirs))
      );
    }
  });

  it("should add a number of milliseconds exactly, the same as Luxon", () => {
    const start = "2024-01-31T00:00:00Z";

    for (const ms of [5e9, 1, 40 * day + 1, 400 * day]) {
      expect(ends(yuga.interval({ start, duration: ms }))).toEqual(
        ends(Interval.after(DateTime.fromISO(start), ms))
      );
    }
    expect(yuga.interval({ start, duration: 5e9 }).length()).toBe(5e9);
  });

  it("should round-trip its duration", () => {
    const value = yuga.interval("2024-01-31T00:00Z/2024-03-02T00:00Z");

    expect(yuga.interval({ start: value.start, duration: value.duration() }).isSame(value)).toBe(
      true
    );
    expect(yuga.interval({ duration: value.duration(), end: value.end }).isSame(value)).toBe(true);
  });

  it("should be invalid without a duration or an end", () => {
    const end = "2024-05-15";

    expect(yuga.interval(<never>{ end }).isValid()).toBe(false);
    expect(yuga.interval(<never>{ start: end, duration: undefined }).isValid()).toBe(false);
    expect(yuga.interval(<never>{ start: end }).isValid()).toBe(false);
    expect(yuga.interval(<never>{ duration: { hours: 1 } }).isValid()).toBe(false);
  });

  it("should subtract the duration from the end (the original addon adds it)", () => {
    expect(
      yuga.interval({ duration: { hours: 2 }, end: "2024-05-15T12:00:00Z" }).toISOString()
    ).toBe("2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z");
  });

  it("should keep a duration's months rather than rebalance it", () => {
    expect(
      yuga
        .interval({
          start: "2024-01-31",
          duration: yuga.duration({ months: 1 }),
        })
        .end.format("YYYY-MM-DD")
    ).toBe("2024-02-29");
  });

  it("should end where the start plus the duration does, across a DST gap", () => {
    // NOTE: Santiago skipped 1973-09-30 00:00 (to 01:00), on the way from 1971-01-30 to 1973-10-28.
    const start = yuga.tz("1971-01-30T00:00", "America/Santiago");
    const parts = { years: 2, months: 8, days: 28 };
    const value = yuga.interval({ start, duration: parts });

    expect(value.end.format()).toBe("1973-10-28T00:00:00-03:00");
    expect(+value.end).toBe(+start.add(yuga.duration(parts)));
    expect(+yuga.interval({ duration: parts, end: value.end }).start).toBe(
      +value.end.subtract(yuga.duration(parts))
    );
    // NOTE: The steps of a split too.
    expect(
      yuga.interval({ start, end: "1980-01-01T00:00-03:00" }).splitBy(parts)[0]?.end.format()
    ).toBe("1973-10-28T00:00:00-03:00");
  });

  it("should read every ISO 8601 form, against Luxon", () => {
    const forms = [
      "2024-05-15T10:00Z/2024-05-15T12:00Z",
      "2024-05-15T10:00:00+02:00/2024-05-17T12:00:00-05:00",
      "2024-05-15T10:00Z/PT2H",
      "2024-03-09T10:00/P1DT2H",
      "PT2H/2024-05-15T12:00Z",
      "P1M/2024-03-31T12:00",
      "2024-05-15/2024-06-15",
      "2024-05-15T10:00Z/PT0.5H",
      "2024-05-15T10:00Z/P0.5D",
      "2024-05-15T10:00Z/P1.5W",
    ];

    for (const form of forms) {
      expect([form, ends(yuga.interval(form))]).toEqual([form, ends(Interval.fromISO(form))]);
    }
  });

  it("should split and tell durations the same as the regex it replaced", () => {
    const forms = [
      "2024-05-15T10:00:00Z/2024-06-15T10:00:00Z",
      "2024-05-15T10:00:00.000+05:45/2024-06-15T10:00:00.000-03:30",
      "2024-05-15T10:00Z/PT2H",
      "2024-05-15T10:00Z/pt2h",
      "2024-05-15T10:00Z/+P1D",
      "2024-05-15T10:00Z/-P1D",
      "P1D/2024-05-15T10:00Z",
      "p1d/2024-05-15T10:00Z",
      "-p1d/2024-05-15T10:00Z",
      "+P1D/2024-05-15T10:00Z",
      "2024-05-15T10:00Z/+",
      "2024-05-15T10:00Z/-",
      "/2024-05-15T10:00Z",
      "/",
      "//",
      "a/b/c",
      "2024-05-15/2024-05-16/2024-05-17",
      "2024-05-15T10:00[Europe/Paris]/2024-05-15T12:00[Europe/Paris]",
      "2024-05-15T10:00+02:00[Europe/Paris]/PT1H",
      "2024-05-15T10:00Z]/2024-05-15T12:00Z",
      "2024-05-15T10:00Z/2024-05-15T12:00Z]",
      "[2024-05-15T10:00Z/2024-05-15T12:00Z",
      "2024-05-15T10:00Z/[2024-05-15T12:00Z]",
      "",
    ];

    for (const form of forms) {
      expect([form, iso(yuga.interval(form))]).toEqual([form, iso(reference(form))]);
    }
  });

  it("should read a shortened end with the start's missing parts", () => {
    useSystemZone("America/New_York");

    const cases: [string, string][] = [
      ["2024-05-15T10:00Z/12:00", "2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z"],
      ["2024-05-15T10:00+02:00/12:30", "2024-05-15T08:00:00.000Z/2024-05-15T10:30:00.000Z"],
      ["2024-05-15T10:00Z/12:00+01:00", "2024-05-15T10:00:00.000Z/2024-05-15T11:00:00.000Z"],
      ["2024-05-15T10:00Z/17T08:00", "2024-05-15T10:00:00.000Z/2024-05-17T08:00:00.000Z"],
      ["2024-05-15T10:00Z/06-01T08:00", "2024-05-15T10:00:00.000Z/2024-06-01T08:00:00.000Z"],
      ["2024-05-15T10:00Z/17", "2024-05-15T10:00:00.000Z/2024-05-17T10:00:00.000Z"],
      // NOTE: In the system's time zone (New York) without an offset.
      ["2024-05-15/17", "2024-05-15T04:00:00.000Z/2024-05-17T04:00:00.000Z"],
      ["2024-05-15/06-17", "2024-05-15T04:00:00.000Z/2024-06-17T04:00:00.000Z"],
      ["2024-05-15T10:00/12:00", "2024-05-15T14:00:00.000Z/2024-05-15T16:00:00.000Z"],
      // NOTE: ISO 8601's decimal comma, which Luxon doesn't read.
      ["2024-05-15T10:00Z/PT0,5H", "2024-05-15T10:00:00.000Z/2024-05-15T10:30:00.000Z"],
      ["P0,5D/2024-05-15T12:00Z", "2024-05-15T00:00:00.000Z/2024-05-15T12:00:00.000Z"],
      ["2024-05-15 10:00/12:00", "2024-05-15T14:00:00.000Z/2024-05-15T16:00:00.000Z"],
      ["2024-05-15 10:00Z/17 08:00", "2024-05-15T10:00:00.000Z/2024-05-17T08:00:00.000Z"],
    ];

    for (const [form, expected] of cases)
      expect([form, yuga.interval(form).toISOString()]).toEqual([form, expected]);
  });

  it("should be invalid for anything else", () => {
    for (const form of ["2024-05-15", "a/b/c", "PT1H/PT2H", "2024-05-15/PX", "x/2024-05-15", ""]) {
      expect([form, yuga.interval(form).isValid()]).toEqual([form, false]);
    }
    expect(yuga.interval("2024-05-16", "2024-05-15").isValid()).toBe(false);
    expect(yuga.interval(null, "2024-05-15").isValid()).toBe(false);
    expect(yuga.interval({ start: "2024-05-15", duration: "nope" }).isValid()).toBe(false);
  });

  it("should tell intervals apart", () => {
    const value = yuga.interval("2024-05-15", "2024-05-16");

    expect(yuga.isInterval(value)).toBe(true);
    expect(yuga.isInterval(Interval.fromISO("2024-05-15/2024-05-16"))).toBe(false);
    expect(yuga.isInterval({ start: value.start, end: value.end })).toBe(false);
    expect(yuga.isInterval(null)).toBe(false);
    // NOTE: An interval is an object with a start and an end, so it can be copied.
    expect(yuga.isInterval(yuga.interval(value))).toBe(true);
    expect(iso(yuga.interval(value))).toBe(iso(value));
  });

  it("should install the duration addon", () => {
    expect(yuga.interval("2024-05-15", "2024-05-16").duration().asHours()).toBe(24);
    expect(yuga.duration({ hours: 1 }).asMinutes()).toBe(60);
  });
});

describe("Reading", () => {
  it("should be valid when empty (the original addon isn't)", () => {
    const empty = yuga.interval("2024-05-15", "2024-05-15");

    expect(empty.isValid()).toBe(true);
    expect(empty.isEmpty()).toBe(true);
    expect(empty.length()).toBe(0);
    expect(yuga.interval("2024-05-15", "2024-05-16").isEmpty()).toBe(false);
  });

  it("should count the units it touches", () => {
    // NOTE: The end isn't in the interval, it doesn't touch February (the issue's example said 2).
    expect(yuga.interval("2024-01-31", "2024-02-01").count("month")).toBe(1);
    expect(yuga.interval("2024-01-31T10:00/2024-02-02T10:00").count("date")).toBe(3);
    expect(yuga.interval("2024-01-31T10:00/2024-02-02T10:00").count("D")).toBe(3);
    expect(yuga.interval("2024-01-31T10:00/2024-02-02T10:00").count("Days")).toBe(3);
    expect(yuga.interval("2024-01-31/2024-07-01").count("quarter")).toBe(2);
    // NOTE: An addon's units are `diff`'s (decades), unknown ones `NaN`.
    expect(yuga.interval("2019-12-31/2020-01-02").count(<never>"decade")).toBe(2);
    expect(yuga.interval("2020-01-31/2024-07-01").count(<never>"decade")).toBe(1);
    expect(yuga.interval("2024-01-31/2024-07-01").count(<never>"bogus")).toBeNaN();
    expect(yuga.interval("2024-05-13", "2024-05-20").count(<never>"isoWeeks")).toBe(1);
    expect(yuga.interval("2024-01-31", "2024-02-01T00:00:00.001").count("month")).toBe(2);
    expect(yuga.interval("2024-01-31T10:00", "2024-02-02T10:00").count("day")).toBe(3);
    // NOTE: DST started on 2024-03-10 in New York.
    expect(newYork("2024-03-10", "2024-03-11").count("hour")).toBe(23);
    expect(yuga.interval("2024-05-15", "2024-05-16").count()).toBe(day);
    expect(yuga.interval("2024-05-13", "2024-05-20").count("isoWeek")).toBe(1);
    expect(yuga.interval("2024-05-13", "2024-05-20").count("week")).toBe(2);
    expect(yuga.interval("2024-05-16", "2024-05-15").count("day")).toBeNaN();
  });

  it("should count the hours of a transition off the hour, the same as Temporal", () => {
    // NOTE: Chatham's DST ends at 2023-04-01T14:00Z (03:45 is 02:45 again). The hours are wall hours
    // at one offset: the second pass of 02:00 is another hour once the interval reaches it.
    const fall = 1680357600000;

    expect(chatham(fall).count("hour")).toBe(2175);
    expect(chatham(fall + 1).count("hour")).toBe(2176);
    expect(chatham(fall + hour).count("hour")).toBe(2177);
    expect(touched(1672531200000, fall, "Pacific/Chatham")).toBe(2175);
    expect(touched(1672531200000, fall + 1, "Pacific/Chatham")).toBe(2176);
    expect(touched(1672531200000, fall + hour, "Pacific/Chatham")).toBe(2177);
    // NOTE: Chatham's DST starts on 2023-09-23 (02:45 is 03:45).
    const spring = Date.UTC(2022, 11, 20);

    expect(chatham(1695477600000, spring).count("hour")).toBe(
      touched(spring, 1695477600000, "Pacific/Chatham")
    );
    expect(chatham(1695477600000, spring).count("hour")).toBe(6664);
    expect(chatham(fall).count("day")).toBe(92);
    expect(chatham(fall).length("hour")).toBe(2174);
    // NOTE: Lord Howe's DST ends on 2024-04-07 at 02:00 (a half hour back) and starts on 2023-10-01.
    for (const [from, to] of [
      [Date.UTC(2024, 3, 6), Date.UTC(2024, 3, 6, 15, 30)],
      [Date.UTC(2024, 3, 6), Date.UTC(2024, 3, 6, 15, 30) + 1],
      [Date.UTC(2024, 3, 6), Date.UTC(2024, 3, 6, 16, 30)],
      [Date.UTC(2023, 8, 30), Date.UTC(2023, 9, 1, 15)],
      [Date.UTC(2023, 8, 30), Date.UTC(2023, 9, 1, 15) + hour],
    ] as const)
      expect(between(from, to, "Australia/Lord_Howe").count("hour")).toBe(
        touched(from, to, "Australia/Lord_Howe")
      );
  });

  it("should count the hours of a long interval and of a local mean time, as Temporal does", () => {
    // NOTE: Temporal's wall hours with their offsets (15 minutes' steps, counted once).
    expect(chatham(1680357600000, Date.UTC(1994, 3, 1)).count("hour")).toBe(254280);
    expect(chatham(1680357600000, Date.UTC(1963, 3, 1)).count("hour")).toBe(526072);
    // NOTE: A local mean time has an offset with seconds, an hour starts at the wall clock's.
    expect(between(-1110063679813, -1110060079812, "America/St_Johns").count("hour")).toBe(2);
    expect(between(-1618717768792, -1618714168791, "Europe/Moscow").count("hour")).toBe(2);
    expect(between(-1691971200000, -1691971200000 + 5 * hour, "Europe/Dublin").count("hour")).toBe(
      6
    );
  });

  it("should count the hours of an interval of 200 years in Chatham as the hours it lasts", () => {
    // NOTE: Past a stride of a week between probes (190 years) the transitions off the hour aren't
    // looked for: the wall hours at both ends and the hours between them are the elapsed ones.
    const from = Date.UTC(1824, 0, 1);
    const to = Date.UTC(2024, 0, 1);

    expect(between(from, to, "Pacific/Chatham").count("hour")).toBe((to - from) / hour);
    expect(between(from, to, "Pacific/Chatham").count("hour")).toBe(
      between(from, to, "UTC").count("hour")
    );
  });

  test.prop(
    [
      fc.constantFrom("Pacific/Chatham", "Australia/Lord_Howe", "America/New_York", "Europe/Paris"),
      fc.integer({ min: Date.UTC(2023, 0, 1), max: Date.UTC(2025, 0, 1) }),
      fc.integer({ min: -3 * hour, max: 3 * hour }),
      fc.oneof(fc.integer({ min: 1, max: 8 * hour }), fc.constantFrom(1, hour, hour + 1)),
    ],
    { numRuns: 200 }
  )(
    "should count the hours as Temporal's wall hours near a transition",
    (zone, from, near, length) => {
      const transition = Oracle.Instant.fromEpochMilliseconds(from)
        .toZonedDateTimeISO(zone)
        .getTimeZoneTransition("next");
      const start = (transition ? transition.epochMilliseconds : from) + near;

      expect(between(start, start + length, zone).count("hour")).toBe(
        touched(start, start + length, zone)
      );
    }
  );

  test.prop([spanOf(), zoneArbitrary], { numRuns: 300 })(
    "should count and measure the same as Luxon",
    ([start, end], zone) => {
      const value = between(start, end, zone);
      const theirs = luxon(value);

      for (const [mine, unit] of <const>[
        ["millisecond", "milliseconds"],
        ["hour", "hours"],
        ["day", "days"],
        ["isoWeek", "weeks"],
        ["month", "months"],
        ["year", "years"],
      ]) {
        // NOTE: Luxon takes the hours of a transition off the hour (Chatham's 45 minutes, Lord Howe's
        // 30) for the wall clock after it, yugajs counts the hour on both sides (see "should count
        // the hours of a transition off the hour").
        if (mine === "hour" && (zone === "Pacific/Chatham" || zone === "Australia/Lord_Howe"))
          continue;

        expect(value.count(mine)).toBe(theirs.count(unit));
      }
      for (const [mine, unit] of <const>[
        ["millisecond", "milliseconds"],
        ["minute", "minutes"],
        ["hour", "hours"],
      ]) {
        expect(value.length(mine, true)).toBeCloseTo(theirs.length(unit), 9);
      }
    }
  );

  it("should be NaN when invalid", () => {
    const value = yuga.interval("2024-05-16", "2024-05-15");

    expect(value.length()).toBeNaN();
    expect(value.duration().asMilliseconds()).toBeNaN();
  });

  it("should give a duration that is valid, an invalid one when the interval is (#495)", () => {
    const valid = yuga.interval("2024-05-15", "2024-05-16");
    const invalid = yuga.interval("2024-05-16", "2024-05-15");

    expect(valid.duration().isValid()).toBe(true);
    expect(invalid.duration().isValid()).toBe(false);
    expect(invalid.duration().toISOString()).toBe("Invalid Duration");
    expect(invalid.duration().toJSON()).toBeNull();
    expect(invalid.start.add(invalid.duration()).isValid()).toBe(false);
  });

  it("should have the same shape as a rule's duration, a method (#495)", () => {
    const rule = yuga.recurrence({ frequency: "day", duration: "PT1H" }, "2024-05-15");

    expect(typeof yuga.interval("2024-05-15", "2024-05-16").duration).toBe("function");
    expect(typeof rule.duration).toBe("function");
    expect(rule.duration()).toBeInstanceOf(Object);
    expect(rule.duration()!.asHours()).toBe(1);
  });

  it("should be an invalid interval for an invalid duration (#495)", () => {
    expect(yuga.interval({ start: "2024-05-15", duration: yuga.duration("x") }).isValid()).toBe(
      false
    );
    expect(yuga.interval({ duration: yuga.duration("x"), end: "2024-05-15" }).isValid()).toBe(
      false
    );
    expect(yuga.interval("2024-05-15", "2024-05-16").splitBy(yuga.duration("x"))).toEqual([]);
  });
});

describe("Comparing", () => {
  it("should give no value, never throw, for a number, an object or an instance where an interval is taken", () => {
    const f = core.with(interval);
    const value = f.interval("2024-05-15/2024-05-16");
    const others = [5, null, undefined, {}, "garbage", NaN, [], true, f("2024-05-15")];

    for (const other of <never[]>others) {
      expect(value.overlaps(other)).toBe(false);
      expect(value.overlaps(other, "day")).toBe(false);
      expect(value.abuts(other)).toBe(false);
      expect(value.engulfs(other)).toBe(false);
      expect(value.isSame(other)).toBe(false);
      expect(value.intersection(other)).toBeNull();
      expect(value.union(other).isValid()).toBe(false);
      expect(value.difference(other)).toHaveLength(1);
      expect(value.difference(other)[0]!.isSame(value)).toBe(true);
    }
  });

  test.prop([spanOf(), spanOf(), fc.integer({ min: -day, max: day }), zoneArbitrary], {
    numRuns: 300,
  })("should compare the same as Luxon", ([start, end], [otherStart, otherEnd], shift, zone) => {
    const value = between(start, end, zone);
    const other = between(otherStart, otherEnd, zone);
    const theirs = luxon(value);
    const theirOther = luxon(other);

    for (const point of [start, end, start + shift, end + shift, otherStart]) {
      expect(value.contains(point)).toBe(theirs.contains(DateTime.fromMillis(point)));
      expect(value.isBefore(point)).toBe(theirs.isBefore(DateTime.fromMillis(point)));
      expect(value.isAfter(point)).toBe(theirs.isAfter(DateTime.fromMillis(point)));
    }

    expect(value.overlaps(other)).toBe(theirs.overlaps(theirOther));
    expect(value.abuts(other)).toBe(theirs.abutsStart(theirOther) || theirs.abutsEnd(theirOther));
    expect(value.engulfs(other)).toBe(theirs.engulfs(theirOther));
    expect(value.isSame(other)).toBe(theirs.equals(theirOther));
    expect(value.isSame(value)).toBe(true);
  });

  it("should compare abutting and empty intervals", () => {
    const value = yuga.interval("2024-05-15", "2024-05-16");
    const next = yuga.interval("2024-05-16", "2024-05-17");
    const empty = yuga.interval("2024-05-15T12:00", "2024-05-15T12:00");

    expect(value.overlaps(next)).toBe(false);
    expect(value.abuts(next)).toBe(true);
    expect(next.abuts(value)).toBe(true);
    expect(value.contains("2024-05-16")).toBe(false);
    expect(value.contains("2024-05-15")).toBe(true);
    expect(value.isBefore("2024-05-16")).toBe(true);
    expect(next.isAfter("2024-05-15T23:59")).toBe(true);
    expect(value.engulfs(empty)).toBe(true);
    expect(empty.contains("2024-05-15T12:00")).toBe(false);
  });

  it("should compare by unit", () => {
    const value = yuga.interval("2024-05-15T10:00", "2024-05-16T00:00");
    const later = yuga.interval("2024-05-15T20:00", "2024-05-15T21:00");
    const tomorrow = yuga.interval("2024-05-16T08:00", "2024-05-16T09:00");

    expect(value.contains("2024-05-15T05:00")).toBe(false);
    expect(value.contains("2024-05-15T05:00", "day")).toBe(true);
    // NOTE: It ends at midnight, it doesn't touch the 16th.
    expect(value.contains("2024-05-16T05:00", "day")).toBe(false);
    expect(value.contains("2024-05-31", "month")).toBe(true);
    expect(value.overlaps(tomorrow)).toBe(false);
    expect(value.overlaps(tomorrow, "day")).toBe(false);
    expect(value.overlaps(tomorrow, "week")).toBe(true);
    expect(value.isSame(later)).toBe(false);
    expect(value.isSame(later, "day")).toBe(true);
    expect(value.isSame(tomorrow, "day")).toBe(false);
    expect(value.isSame(tomorrow, "month")).toBe(true);
  });

  it("should compare by unit in the interval's time zone", () => {
    // NOTE: 23:00 to 23:30 in New York is the next day in Tokyo.
    const value = newYork("2024-05-15T10:00", "2024-05-15T11:00");
    const other = newYork("2024-05-15T23:00", "2024-05-15T23:30").tz("Asia/Tokyo");

    expect(value.isSame(other, "day")).toBe(true);
    expect(value.overlaps(other, "day")).toBe(true);
    expect(other.isSame(value, "day")).toBe(false);
    expect(other.overlaps(value, "day")).toBe(false);
  });

  it("should be false for invalid intervals", () => {
    const valid = yuga.interval("2024-05-15", "2024-05-20");
    const invalid = yuga.interval("2024-05-18", "2024-05-16");

    for (const [a, b] of [
      [valid, invalid],
      [invalid, valid],
    ] as const) {
      expect(a.overlaps(b)).toBe(false);
      expect(a.overlaps(b, "day")).toBe(false);
      expect(a.engulfs(b)).toBe(false);
      expect(a.abuts(b)).toBe(false);
      expect(a.isSame(b)).toBe(false);
      expect(a.intersection(b)).toBeNull();
      expect(a.union(b).isValid()).toBe(false);
    }
    expect(invalid.contains("2024-05-17")).toBe(false);
    expect(invalid.isBefore("2024-05-30")).toBe(false);
    expect(invalid.isAfter("2024-05-01")).toBe(false);
  });
});

describe("Combining", () => {
  test.prop([spanOf(), spanOf(), spanOf(), zoneArbitrary], { numRuns: 300 })(
    "should combine the same as Luxon",
    (first, second, third, zone) => {
      const value = between(...first, zone);
      const others = [between(...second, zone), between(...third, zone)];
      const theirs = luxon(value);
      const theirOthers = others.map((other) => luxon(other));

      expect(ends(value.intersection(others[0]!))).toEqual(
        ends(theirs.intersection(theirOthers[0]!))
      );
      expect(ends(value.union(others[0]!))).toEqual(ends(theirs.union(theirOthers[0]!)));
      expect(endsOf(value.difference(...others))).toEqual(
        endsOf(theirs.difference(...theirOthers))
      );
    }
  );

  test.prop([fc.array(spanOf(30 * day), { maxLength: 8 })], { numRuns: 300 })(
    "should merge and xor the same as Luxon",
    (spans) => {
      // NOTE: Luxon keeps an empty interval apart when it sorts after a longer one with the same
      // start, yugajs merges it (see the test below).
      const list = spans.filter(([start, end]) => start < end).map(([s, e]) => between(s, e));
      const theirs = list.map((value) => luxon(value));

      expect(endsOf(yuga.interval.merge(list))).toEqual(endsOf(Interval.merge(theirs)));
      expect(endsOf(yuga.interval.xor(list))).toEqual(endsOf(Interval.xor(theirs)));
    }
  );

  it("should merge overlapping, abutting and empty intervals", () => {
    const list = [
      yuga.interval("2024-05-20", "2024-05-22"),
      yuga.interval("2024-05-15", "2024-05-17"),
      yuga.interval("2024-05-15", "2024-05-15"),
      yuga.interval("2024-05-17", "2024-05-18"),
      yuga.interval("2024-05-16", "2024-05-16T12:00"),
      yuga.interval("2024-05-30", "2024-05-29"),
    ];

    expect(yuga.interval.merge(list).map((value) => value.format("YYYY-MM-DD", "/"))).toEqual([
      "2024-05-15/2024-05-18",
      "2024-05-20/2024-05-22",
    ]);
    expect(yuga.interval.merge([])).toEqual([]);
  });

  it("should xor, empty intervals covering nothing", () => {
    const list = [
      yuga.interval("2024-05-15", "2024-05-18"),
      yuga.interval("2024-05-17", "2024-05-20"),
      yuga.interval("2024-05-17", "2024-05-17"),
      yuga.interval("2024-05-25", "2024-05-24"),
    ];

    expect(yuga.interval.xor(list).map((value) => value.format("YYYY-MM-DD", "/"))).toEqual([
      "2024-05-15/2024-05-17",
      "2024-05-18/2024-05-20",
    ]);
    expect(yuga.interval.xor([list[0]!, list[0]!])).toEqual([]);
  });

  it("should take the difference of overlapping others", () => {
    const value = yuga.interval("2024-05-01", "2024-05-11");
    const parts = value.difference(
      yuga.interval("2024-05-03", "2024-05-07"),
      yuga.interval("2024-05-05", "2024-05-09")
    );

    expect(parts.map((part) => part.format("D", "-"))).toEqual(["1-3", "9-11"]);
    expect(value.difference().map(iso)).toEqual([iso(value)]);
    expect(value.difference(value)).toEqual([]);
  });

  it("should keep the time zone and locale of the first interval", () => {
    const tokyo = yuga.interval("2024-05-15T10:00Z/PT2H").tz("Asia/Tokyo").locale("fr");
    const other = yuga.interval("2024-05-15T11:00Z/PT2H");

    expect(tokyo.union(other).tz()).toBe("Asia/Tokyo");
    expect(tokyo.intersection(other)!.locale()).toBe("fr");
    expect(yuga.interval.merge([other, tokyo])[0]!.tz()).toBe("Asia/Tokyo");
  });
});

describe("Splitting", () => {
  // NOTE: Fractions of a unit are time (half a day is 12 hours, a month is 30 days), Luxon's.
  // The 30 s timeout is headroom: it takes about 300 ms here, and once took 5.6 s on a GitHub runner
  // under coverage, past the default 5 s.
  test.prop([spanOf(200 * day), zoneArbitrary, fc.constantFrom(1, 2, 3, 0.5, 1.5, 0.25)], {})(
    "should split by a duration the same as Luxon",
    ([start, end], zone, amount) => {
      const value = between(start, end, zone);
      const theirs = luxon(value);

      for (const unit of <const>["hours", "days", "weeks", "months"]) {
        if (unit === "hours" && end - start > 20 * day) continue;

        expect(endsOf(value.splitBy({ [unit]: amount }))).toEqual(
          endsOf(theirs.splitBy({ [unit]: amount }))
        );
        expect(endsOf(value.splitBy(amount, unit))).toEqual(
          endsOf(theirs.splitBy({ [unit]: amount }))
        );
      }
    },
    30_000
  );

  test.prop([spanOf(), fc.array(fc.integer({ min: -10 * day, max: 130 * day }), { maxLength: 5 })])(
    "should split at moments the same as Luxon, without its empty intervals",
    ([start, end], offsets) => {
      const value = between(start, end);
      const dates = offsets.map((offset) => start + offset);
      const theirs = luxon(value)
        .splitAt(...dates.map((date) => DateTime.fromMillis(date)))
        .filter((part) => !part.isEmpty());

      expect(endsOf(value.splitAt(...dates))).toEqual(endsOf(theirs));
    }
  );

  test.prop([spanOf(), fc.integer({ min: 1, max: 12 })])(
    "should divide equally the same as Luxon, to the millisecond",
    ([start, end], parts) => {
      // NOTE: Luxon divides a millisecond (into empty intervals once rounded), yugajs doesn't.
      fc.pre(end - start >= parts);

      const value = between(start, end);
      const theirs = luxon(value)
        .divideEqually(parts)
        .map((part) => [Math.round(+part.start!), Math.round(+part.end!)]);

      expect(endsOf(value.divideEqually(parts))).toEqual(theirs);
    }
  );

  it("should split by fractions of a unit, the same as Luxon", () => {
    const value = yuga.interval("2024-05-15T00:00Z/2024-05-17T00:00Z");
    const theirs = luxon(value);

    for (const amount of [0.5, 0.25, 1.5, 0.3]) {
      const expected = endsOf(theirs.splitBy({ days: amount }));

      expect(endsOf(value.splitBy(amount, "day"))).toEqual(expected);
      expect(endsOf(value.splitBy({ days: amount }))).toEqual(expected);
    }
    expect(value.splitBy(0.5, "day").map((part) => part.length("hour"))).toEqual([12, 12, 12, 12]);
    expect(value.splitBy(1.5, "day").map((part) => part.length("hour"))).toEqual([36, 12]);
    expect(value.splitBy(1, "date")).toHaveLength(2);
    expect(value.splitBy(1, "quarter")).toHaveLength(1);
  });

  it("should split across a day a time zone skips, the same as Luxon", () => {
    // NOTE: Apia skipped 2011-12-30 (UTC-10 to UTC+14), Kwajalein 1993-08-21 (UTC-12 to UTC+12).
    for (const [zone, start, end] of [
      ["Pacific/Apia", "2011-12-28T12:00", "2012-01-03T12:00"],
      ["Pacific/Kwajalein", "1993-08-18T12:00", "1993-08-24T12:00"],
    ] as const) {
      const value = yuga.interval(yuga.tz(start, zone), yuga.tz(end, zone));
      const parts = value.splitBy(1, "day");

      // NOTE: Luxon has an empty piece where the skipped day was.
      expect(endsOf(parts)).toEqual(
        endsOf(
          luxon(value)
            .splitBy({ days: 1 })
            .filter((part) => !part.isEmpty())
        )
      );
      expect(parts.map((part) => part.length("hour"))).toEqual([24, 24, 24, 24, 24]);
      expect([...value.iterate({ days: 1 })]).toHaveLength(5);
    }
  });

  it("should end at the end of the range of dates", () => {
    const value = yuga.interval(8.64e15 - day * 1.5, 8.64e15);

    expect(endsOf(value.splitBy(1, "day"))).toEqual([
      [8.64e15 - day * 1.5, 8.64e15 - day / 2],
      [8.64e15 - day / 2, 8.64e15],
    ]);
  });

  it("should keep month ends", () => {
    const value = yuga.interval("2024-01-31", "2024-06-01");
    const expected = ["01-31", "02-29", "03-31", "04-30", "05-31"];

    expect(value.splitBy(1, "month").map((part) => part.start.format("MM-DD"))).toEqual(expected);
    expect(value.splitBy({ months: 1 }).map((part) => part.start.format("MM-DD"))).toEqual(
      expected
    );
    expect(value.splitBy("P1M").map((part) => part.start.format("MM-DD"))).toEqual(expected);
    expect([...value.iterate(1, "month")].map((date) => date.format("MM-DD"))).toEqual(expected);
  });

  it("should split by milliseconds without a unit", () => {
    expect(endsOf(yuga.interval(0, 10).splitBy(4))).toEqual([
      [0, 4],
      [4, 8],
      [8, 10],
    ]);
  });

  it("should split nothing that doesn't move forward, is empty or invalid", () => {
    const value = yuga.interval("2024-05-15", "2024-05-16");

    for (const step of [0, -1, Number.NaN]) {
      expect(value.splitBy(step, "hour")).toEqual([]);
      expect([...value.iterate(step, "hour")]).toEqual([]);
    }
    expect(value.splitBy({ hours: 0 })).toEqual([]);
    expect(value.splitBy("nope")).toEqual([]);
    expect(value.splitBy(yuga.duration({ hours: -1 }))).toEqual([]);
    expect(yuga.interval("2024-05-15", "2024-05-15").splitBy(1, "hour")).toEqual([]);
    expect(yuga.interval("2024-05-16", "2024-05-15").splitBy(1, "hour")).toEqual([]);
    expect(yuga.interval("2024-05-15", "2024-05-15").splitAt("2024-05-15")).toEqual([]);
    expect(yuga.interval("2024-05-16", "2024-05-15").divideEqually(2)).toEqual([]);
    expect(value.divideEqually(0)).toEqual([]);
    expect(value.divideEqually(Number.NaN)).toEqual([]);
  });

  it("should divide into at most one part per millisecond", () => {
    expect(endsOf(yuga.interval(0, 3).divideEqually(10))).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
    expect(yuga.interval(0, 10).divideEqually(2.9)).toHaveLength(2);
    expect(yuga.interval(0, 10).divideEqually(1e9)).toHaveLength(10);
    // NOTE: Luxon gives none for `Infinity` too, a whole hour would be 3.6 million parts.
    expect(yuga.interval(0, hour).divideEqually(Infinity)).toEqual([]);
    expect(yuga.interval(0, hour).divideEqually(-Infinity)).toEqual([]);
  });

  it("should iterate lazily", () => {
    const value = yuga.interval("2024-01-01", "3024-01-01");
    const steps = value.iterate(1, "day");

    expect(steps.next().value?.format("YYYY-MM-DD")).toBe("2024-01-01");
    expect(steps.next().value?.format("YYYY-MM-DD")).toBe("2024-01-02");
    // NOTE: DST started on 2024-03-10 in New York, its 23 hours.
    expect(
      [...newYork("2024-03-10", "2024-03-11").iterate({ hours: 6 })].map((date) =>
        date.format("HH")
      )
    ).toEqual(["00", "07", "13", "19"]);
  });

  it("should iterate by day", () => {
    const week = yuga.interval("2024-05-13", "2024-05-20");
    const days = [...week.iterate(1, "day")].map(String);
    const looped: string[] = [];

    for (const date of week) looped.push(String(date));

    expect([...week].map((date) => date.format("ddd D"))).toEqual([
      "Mon 13",
      "Tue 14",
      "Wed 15",
      "Thu 16",
      "Fri 17",
      "Sat 18",
      "Sun 19",
    ]);
    expect(looped).toEqual(days);
    expect([...week].map(String)).toEqual(days);
    expect(Array.from(week, String)).toEqual(days);

    const [first, second] = week;

    expect([String(first), String(second)]).toEqual(days.slice(0, 2));
  });

  it("should iterate by day across a DST change", () => {
    const value = yuga.interval(
      yuga.tz("2024-03-09", "America/New_York").locale("fr"),
      yuga.tz("2024-03-12", "America/New_York")
    );
    const days = [...value];

    expect(days.map(String)).toEqual([...value.iterate(1, "day")].map(String));
    expect(days.map((date) => date.format("ddd YYYY-MM-DD HH:mm Z"))).toEqual([
      "sam. 2024-03-09 00:00 -05:00",
      "dim. 2024-03-10 00:00 -05:00",
      "lun. 2024-03-11 00:00 -04:00",
    ]);
  });

  it("should iterate nothing by day when invalid, empty or reversed", () => {
    for (const value of [
      yuga.interval("nope", "2024-05-15"),
      yuga.interval("2024-05-15", "2024-05-15"),
      yuga.interval("2024-05-16", "2024-05-15"),
    ]) {
      expect([...value]).toEqual([]);
      expect(Array.from(value)).toEqual([]);
    }
  });

  it("should iterate by day up to 100,000 days", () => {
    expect([...yuga.interval("-100000-01-01", "+100000-01-01")]).toEqual([]);
    expect(Array.from(yuga.interval(-8.64e15, 8.64e15))).toEqual([]);
    // NOTE: No longer than splitting 100,000 days, the days past the cap aren't stepped through.
    checkRatio(
      () => Array.from(yuga.interval(-8.64e15, 8.64e15)),
      () =>
        yuga
          .interval(0, 1e5 * day)
          .utc()
          .splitBy(1, "day"),
      4
    );

    expect([...yuga.interval(0, 1e5 * day).utc()]).toHaveLength(1e5);
    expect([...yuga.interval(0, 1e5 * day + 1).utc()]).toEqual([]);

    // NOTE: From summer to winter the span is an hour longer than its 100,000 days.
    const summer = yuga.tz("2024-05-01", "America/New_York");
    const winter = summer.add(1e5, "day");

    expect(winter.utcOffset()).toBe(summer.utcOffset() - 60);
    expect([...yuga.interval(summer, winter)]).toHaveLength(1e5);
    expect([...yuga.interval(summer, winter.add(1, "ms"))]).toEqual([]);
  });

  it("should not clone while iterating when no instance is subscribed", () => {
    const value = yuga.interval("2024-05-13", "2024-05-16");
    const clone = vi.spyOn(Yuga.prototype, "clone");

    expect([...value.iterate(1, "day")]).toHaveLength(3);
    expect([...value.iterate({ hours: 12 })]).toHaveLength(6);
    expect([...value]).toHaveLength(3);
    expect(clone).not.toHaveBeenCalled();
    clone.mockRestore();
  });

  it("should iterate afresh each time", () => {
    const value = yuga.interval("2024-05-13", "2024-05-16");

    expect(value[Symbol.iterator]()).not.toBe(value[Symbol.iterator]());
    expect([...value].map(String)).toEqual([...value].map(String));
    expect([...value]).toHaveLength(3);
  });
});

describe("Changing", () => {
  const value = yuga.interval("2024-05-15T10:00", "2024-05-15T12:00");

  it("should change an end", () => {
    expect(value.withStart("2024-05-15T11:00").length("hour")).toBe(1);
    expect(value.withStart((start) => start.subtract(1, "hour")).length("hour")).toBe(3);
    expect(value.withEnd("2024-05-15T11:00").length("hour")).toBe(1);
    expect(value.withEnd((end) => end.add(1, "day")).length("hour")).toBe(26);
    expect(value.withEnd("2024-05-15T09:00").isValid()).toBe(false);
  });

  it("should be frozen", () => {
    expect(Object.isFrozen(value)).toBe(true);
    expect(() => {
      (<{ start: unknown }>value).start = null;
    }).toThrow(TypeError);
  });

  it("should take any parsable as a new end, now when undefined", () => {
    expect(value.withEnd(undefined).end.isAfter("2026-01-01")).toBe(true);
    expect(value.withStart(undefined).isValid()).toBe(false);
  });

  it("should change the time zone and locale", () => {
    // NOTE: From and back to the system's time zone, New York.
    useSystemZone("America/New_York");

    const local = yuga.interval("2024-05-15T10:00", "2024-05-15T12:00");

    expect(local.tz()).toBe("America/New_York");
    expect(local.tz("Asia/Tokyo").format("HH:mm")).toBe("23:00 – 01:00");
    expect(local.tz("Asia/Tokyo", true).format("HH:mm")).toBe("10:00 – 12:00");
    expect(local.utc().format("HH:mm")).toBe("14:00 – 16:00");
    expect(local.utc(true).toISOString()).toBe("2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z");
    expect(local.utc().local().format("HH:mm")).toBe("10:00 – 12:00");
    expect(local.utc().local(true).format("HH:mm")).toBe("14:00 – 16:00");
    expect(local.locale()).toBe("en");
    expect(local.locale("fr").format("dddd")).toBe("mercredi – mercredi");
    expect(local.locale("fr").end.locale()).toBe("fr");
  });
});

/**
 * `Intl`'s thin and narrow no-break spaces as plain ones.
 */
const spaces = (text: string) => text.replaceAll(/[\u2009\u202f\u00a0]/g, " ");

/**
 * The ranges of the same two instants in the same options, the text of CLDR in every engine with
 * the pack of the language (Safari's own data differs from it, in 85 of the 193 locales measured).
 */
describe("Range packs", () => {
  // NOTE: Every engine writes the same range here (Node.js, Chromium, Firefox and WebKit), from CLDR
  // 48 with the thin spaces plain. The locales are only loaded with a pack in this describe, so the
  // others are the engine's own: `load` merges the pack over the locale of the tag and its language.
  const pairs: Record<string, [string, string]> = {
    sameDayPm: ["2024-05-15T14:05:00Z", "2024-05-15T16:30:00Z"],
    sameDayAmPm: ["2024-05-15T09:05:00Z", "2024-05-15T14:30:00Z"],
    sameMonth: ["2024-05-15T10:00:00Z", "2024-05-17T12:00:00Z"],
    sameYear: ["2024-05-15T10:00:00Z", "2024-08-03T12:00:00Z"],
    diffYear: ["2024-12-30T10:00:00Z", "2025-01-02T12:00:00Z"],
  };
  const styles: Record<string, Intl.DateTimeFormatOptions | undefined> = {
    default: undefined,
    "d-long": { dateStyle: "long" },
    "d-short": { dateStyle: "short" },
    "dt-full-short": { dateStyle: "full", timeStyle: "short" },
    "dt-long-short": { dateStyle: "long", timeStyle: "short" },
    "dt-medium-short": { dateStyle: "medium", timeStyle: "short" },
    "dt-medium-medium": { dateStyle: "medium", timeStyle: "medium" },
    "t-short": { timeStyle: "short" },
    hm: { hour: "numeric", minute: "2-digit" },
    mdy: { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" },
  };
  // NOTE: The pack is registered over a locale of its own (`de-x-range`, formatted as `de`), the
  // locales the other tests use stay the engine's own.
  const written = async (tag: string, style: string, pair: string) => {
    const [start, end] = pairs[pair]!;
    const pack = (await (await import("@/addons/interval/packs.js")).default[tag]!()).default;
    const name = yuga.locale(`${tag}-x-range`, pack, true)!;

    return yuga.interval(yuga.utc(start), yuga.utc(end)).locale(name).formatRange(styles[style]);
  };

  // cspell:disable
  // prettier-ignore
  const cases: [tag: string, style: string, pair: string, text: string][] = [
    ["ak", "default", "sameDayPm", "15, Kɔtɔnimma, 2024"],
    ["ar", "d-long", "sameDayPm", "15 مايو 2024"],
    ["ar", "dt-full-short", "sameDayPm", "الأربعاء، 15 مايو 2024، 2:05–4:30 م"],
    ["ar", "dt-full-short", "sameMonth", "الأربعاء، 15 مايو 2024 في 10:00 ص – الجمعة، 17 مايو 2024 في 12:00 م"],
    ["ar", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["ar-AE", "d-long", "sameDayPm", "15 مايو 2024"],
    ["ar-AE", "dt-full-short", "sameDayPm", "الأربعاء، 15 مايو 2024، 2:05–4:30 م"],
    ["ar-AE", "dt-full-short", "sameMonth", "الأربعاء، 15 مايو 2024 في 10:00 ص – الجمعة، 17 مايو 2024 في 12:00 م"],
    ["ar-AE", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["ar-DZ", "d-long", "sameDayPm", "15 ماي 2024"],
    ["ar-DZ", "dt-full-short", "sameDayPm", "الأربعاء، 15 ماي 2024، 2:05–4:30 م"],
    ["ar-DZ", "dt-full-short", "sameMonth", "الأربعاء، 15 ماي 2024 في 10:00 ص – الجمعة، 17 ماي 2024 في 12:00 م"],
    ["ar-DZ", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["ar-EG", "d-long", "sameDayPm", "١٥ مايو ٢٠٢٤"],
    ["ar-EG", "dt-full-short", "sameDayPm", "الأربعاء، ١٥ مايو ٢٠٢٤، ٢:٠٥–٤:٣٠ م"],
    ["ar-EG", "dt-full-short", "sameMonth", "الأربعاء، ١٥ مايو ٢٠٢٤ في ١٠:٠٠ ص – الجمعة، ١٧ مايو ٢٠٢٤ في ١٢:٠٠ م"],
    ["ar-EG", "default", "sameDayPm", "١٥\u200f/٠٥\u200f/٢٠٢٤"],
    ["ar-IQ", "d-long", "sameDayPm", "١٥ أيار ٢٠٢٤"],
    ["ar-IQ", "dt-full-short", "sameDayPm", "الأربعاء، ١٥ أيار ٢٠٢٤، ٢:٠٥–٤:٣٠ م"],
    ["ar-IQ", "dt-full-short", "sameMonth", "الأربعاء، ١٥ أيار ٢٠٢٤ في ١٠:٠٠ ص – الجمعة، ١٧ أيار ٢٠٢٤ في ١٢:٠٠ م"],
    ["ar-IQ", "default", "sameDayPm", "١٥\u200f/٠٥\u200f/٢٠٢٤"],
    ["ar-KW", "d-long", "sameDayPm", "١٥ مايو ٢٠٢٤"],
    ["ar-KW", "dt-full-short", "sameDayPm", "الأربعاء، ١٥ مايو ٢٠٢٤، ٢:٠٥–٤:٣٠ م"],
    ["ar-KW", "dt-full-short", "sameMonth", "الأربعاء، ١٥ مايو ٢٠٢٤ في ١٠:٠٠ ص – الجمعة، ١٧ مايو ٢٠٢٤ في ١٢:٠٠ م"],
    ["ar-KW", "default", "sameDayPm", "١٥\u200f/٠٥\u200f/٢٠٢٤"],
    ["ar-LY", "d-long", "sameDayPm", "15 مايو 2024"],
    ["ar-LY", "dt-full-short", "sameDayPm", "الأربعاء، 15 مايو 2024، 2:05–4:30 م"],
    ["ar-LY", "dt-full-short", "sameMonth", "الأربعاء، 15 مايو 2024 في 10:00 ص – الجمعة، 17 مايو 2024 في 12:00 م"],
    ["ar-LY", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["ar-MA", "t-short", "sameMonth", "15\u200f/5\u200f/2024، 10:00 – 17\u200f/5\u200f/2024، 12:00"],
    ["ar-MA", "dt-full-short", "sameDayPm", "الأربعاء، 15 ماي 2024، 14:05–16:30"],
    ["ar-MA", "dt-full-short", "sameMonth", "الأربعاء، 15 ماي 2024 في 10:00 – الجمعة، 17 ماي 2024 في 12:00"],
    ["ar-MA", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["ar-PS", "d-long", "sameDayPm", "١٥ أيار ٢٠٢٤"],
    ["ar-PS", "dt-full-short", "sameDayPm", "الأربعاء، ١٥ أيار ٢٠٢٤، ٢:٠٥–٤:٣٠ م"],
    ["ar-PS", "dt-full-short", "sameMonth", "الأربعاء، ١٥ أيار ٢٠٢٤ في ١٠:٠٠ ص – الجمعة، ١٧ أيار ٢٠٢٤ في ١٢:٠٠ م"],
    ["ar-PS", "default", "sameDayPm", "١٥\u200f/٠٥\u200f/٢٠٢٤"],
    ["ar-TN", "d-long", "sameDayPm", "15 ماي 2024"],
    ["ar-TN", "dt-full-short", "sameDayPm", "الأربعاء، 15 ماي 2024، 2:05–4:30 م"],
    ["ar-TN", "dt-full-short", "sameMonth", "الأربعاء، 15 ماي 2024 في 10:00 ص – الجمعة، 17 ماي 2024 في 12:00 م"],
    ["ar-TN", "default", "sameDayPm", "15\u200f/05\u200f/2024"],
    ["bg", "t-short", "sameDayPm", "14:05 ч. – 16:30 ч."],
    ["bg", "dt-full-short", "sameDayPm", "сряда, 15 май 2024 г., 14:05 ч. – 16:30 ч."],
    ["bg", "dt-long-short", "sameDayPm", "15 май 2024 г., 14:05 ч. – 16:30 ч."],
    ["bg", "default", "sameDayPm", "15.05.2024 г."],
    ["ca", "dt-full-short", "sameMonth", "dimecres, 15 de maig del 2024, a les 10:00 – divendres, 17 de maig del 2024, a les 12:00"],
    ["ca", "dt-long-short", "sameMonth", "15 de maig del 2024, a les 10:00 – 17 de maig del 2024, a les 12:00"],
    ["ca", "d-long", "sameDayPm", "15 de maig del 2024"],
    ["da", "default", "sameYear", "15. maj–3. aug. 2024"],
    ["da", "d-long", "sameYear", "15. maj–3. august 2024"],
    ["da", "d-short", "sameMonth", "15.05.2024–17.05.2024"],
    ["da", "default", "sameDayPm", "15. maj 2024"],
    ["de", "t-short", "sameDayPm", "14:05–16:30 Uhr"],
    ["de", "dt-full-short", "sameDayPm", "Mittwoch, 15. Mai 2024, 14:05–16:30 Uhr"],
    ["de", "dt-long-short", "sameDayPm", "15. Mai 2024, 14:05–16:30 Uhr"],
    ["de", "default", "sameDayPm", "15.05.2024"],
    ["el", "t-short", "sameDayPm", "2:05–4:30 μ.μ."],
    ["el", "t-short", "sameMonth", "15/5/2024, 10:00 π.μ. - 17/5/2024, 12:00 μ.μ."],
    ["el", "dt-full-short", "sameDayPm", "Τετάρτη 15 Μαΐου 2024, 2:05–4:30 μ.μ."],
    ["el", "default", "sameDayPm", "15 Μαΐ 2024"],
    ["en", "dt-medium-short", "sameMonth", "May 15, 2024, 10:00 AM – May 17, 2024, 12:00 PM"],
    ["en", "mdy", "sameMonth", "May 15, 2024, 10:00 AM – May 17, 2024, 12:00 PM"],
    ["en", "default", "sameDayPm", "May 15, 2024"],
    ["en-AU", "default", "sameMonth", "15–17 May 2024"],
    ["en-AU", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-AU", "mdy", "sameMonth", "15 May 2024, 10:00 am – 17 May 2024, 12:00 pm"],
    ["en-AU", "default", "sameDayPm", "15 May 2024"],
    ["en-CA", "default", "sameMonth", "May 15–17, 2024"],
    ["en-CA", "d-long", "sameMonth", "May 15–17, 2024"],
    ["en-CA", "t-short", "sameDayPm", "2:05–4:30 p.m."],
    ["en-CA", "default", "sameDayPm", "May 15, 2024"],
    ["en-GB", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-GB", "dt-full-short", "sameDayPm", "Wednesday, 15 May 2024, 14:05–16:30"],
    ["en-GB", "dt-long-short", "sameDayPm", "15 May 2024, 14:05–16:30"],
    ["en-GB", "default", "sameDayPm", "15 May 2024"],
    ["en-IE", "default", "sameMonth", "15–17 May 2024"],
    ["en-IE", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-IE", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-IE", "default", "sameDayPm", "15 May 2024"],
    ["en-IL", "default", "sameMonth", "15–17 May 2024"],
    ["en-IL", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-IL", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-IL", "default", "sameDayPm", "15 May 2024"],
    ["en-IN", "default", "sameMonth", "15–17 May 2024"],
    ["en-IN", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-IN", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-IN", "default", "sameDayPm", "15 May 2024"],
    ["en-NZ", "default", "sameMonth", "15–17 May 2024"],
    ["en-NZ", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-NZ", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-NZ", "default", "sameDayPm", "15 May 2024"],
    ["en-SG", "default", "sameMonth", "15–17 May 2024"],
    ["en-SG", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-SG", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-SG", "default", "sameDayPm", "15 May 2024"],
    ["en-TT", "default", "sameMonth", "15–17 May 2024"],
    ["en-TT", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-TT", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-TT", "default", "sameDayPm", "15 May 2024"],
    ["en-ZA", "default", "sameMonth", "15–17 May 2024"],
    ["en-ZA", "d-long", "sameMonth", "15–17 May 2024"],
    ["en-ZA", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-ZA", "default", "sameDayPm", "15 May 2024"],
    ["es", "default", "sameMonth", "15–17 may 2024"],
    ["es", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es", "t-short", "sameDayPm", "14:05–16:30"],
    ["es", "default", "sameDayPm", "15 may 2024"],
    ["es-419", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-419", "default", "sameDayPm", "15 may 2024"],
    ["es-AR", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-AR", "t-short", "sameDayPm", "2:05–4:30 p. m."],
    ["es-AR", "dt-full-short", "sameDayPm", "miércoles, 15 de mayo de 2024, 2:05–4:30 p. m."],
    ["es-AR", "default", "sameDayPm", "15 may 2024"],
    ["es-CL", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-CL", "t-short", "sameDayPm", "2:05–4:30 p. m."],
    ["es-CL", "t-short", "sameMonth", "15-05-2024, 10:00 a. m. a el 17-05-2024, 12:00 p. m."],
    ["es-CL", "default", "sameDayPm", "15-05-2024"],
    ["es-DO", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-DO", "default", "sameDayPm", "15 may 2024"],
    ["es-MX", "default", "sameMonth", "15–17 de may de 2024"],
    ["es-MX", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-MX", "t-short", "sameDayPm", "2:05–4:30 p.m."],
    ["es-MX", "default", "sameDayPm", "15 may 2024"],
    ["es-PE", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-PE", "default", "sameDayPm", "15 may. 2024"],
    ["es-PR", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-PR", "default", "sameDayPm", "05/15/2024"],
    ["es-VE", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-VE", "default", "sameDayPm", "15 may. 2024"],
    ["fr", "dt-medium-short", "sameMonth", "15 mai 2024, 10:00 – 17 mai 2024, 12:00"],
    ["fr", "mdy", "sameMonth", "15 mai 2024, 10:00 – 17 mai 2024, 12:00"],
    ["fr", "default", "sameDayPm", "15 mai 2024"],
    ["fr-CA", "t-short", "sameMonth", "2024-05-15 10 h 00 – 2024-05-17 12 h 00"],
    ["fr-CA", "dt-full-short", "sameMonth", "mercredi 15 mai 2024 à 10 h 00 – vendredi 17 mai 2024 à 12 h 00"],
    ["fr-CA", "dt-long-short", "sameMonth", "15 mai 2024 à 10 h 00 – 17 mai 2024 à 12 h 00"],
    ["fr-CA", "default", "sameDayPm", "15 mai 2024"],
    ["gu", "default", "sameDayPm", "15 મે, 2024"],
    ["hi-Latn", "t-short", "sameDayAmPm", "9:05 AM – 2:30 PM"],
    ["hi-Latn", "t-short", "sameMonth", "15/5/2024, 10:00 AM – 17/5/2024, 12:00 PM"],
    ["hi-Latn", "dt-full-short", "sameDayAmPm", "Budhwaar, 15 May 2024 9:05 AM – 2:30 PM"],
    ["hi-Latn", "default", "sameDayPm", "15 May, 2024"],
    ["hr", "d-short", "sameDayPm", "15. 05. 2024."],
    ["hr", "d-long", "sameDayPm", "15. svibnja 2024."],
    ["ja", "default", "sameDayPm", "2024/05/15"],
    ["kk-Arab", "default", "sameDayPm", "2024، 15- مامىر"],
    ["kn", "default", "sameMonth", "ಮೇ 15–17,2024"],
    ["lt", "default", "sameDayPm", "2024-05-15"],
    ["ml", "default", "sameDayPm", "2024 മേയ് 15"],
    ["mr", "default", "sameDayPm", "१५ मे, २०२४"],
    ["pl", "dt-full-short", "sameMonth", "środa, 15 maja 2024 10:00 – piątek, 17 maja 2024 12:00"],
    ["pl", "dt-long-short", "sameMonth", "15 maja 2024 10:00 – 17 maja 2024 12:00"],
    ["pl", "dt-medium-short", "sameMonth", "15 maj 2024, 10:00 – 17 maj 2024, 12:00"],
    ["pl", "default", "sameDayPm", "15 maj 2024"],
    ["pt-AO", "d-long", "sameMonth", "15–17 de maio de 2024"],
    ["pt-AO", "default", "sameDayPm", "15/05/2024"],
    ["pt-PT", "d-long", "sameMonth", "15–17 de maio de 2024"],
    ["pt-PT", "default", "sameDayPm", "15/05/2024"],
    ["ru", "default", "sameMonth", "15–17 мая 2024 г."],
    ["ru", "d-long", "sameMonth", "15–17 мая 2024 г."],
    ["ru", "d-short", "sameMonth", "15.05.2024–17.05.2024"],
    ["ru", "default", "sameDayPm", "15 мая 2024 г."],
    ["sk", "default", "sameMonth", "15. 5. 2024 – 17. 5. 2024"],
    ["sk", "d-short", "sameDayPm", "15. 5. 2024"],
    ["sk", "d-short", "sameMonth", "15. 5. 2024 – 17. 5. 2024"],
    ["sk", "default", "sameDayPm", "15. 5. 2024"],
    ["sv", "dt-full-short", "sameMonth", "onsdag 15 maj 2024 kl. 10:00–fredag 17 maj 2024 kl. 12:00"],
    ["sv", "dt-long-short", "sameMonth", "15 maj 2024 kl. 10:00–17 maj 2024 kl. 12:00"],
    ["sv", "default", "sameDayPm", "15 maj 2024"],
    ["sv-FI", "dt-full-short", "sameMonth", "onsdag 15 maj 2024 kl. 10.00–fredag 17 maj 2024 kl. 12.00"],
    ["sv-FI", "dt-long-short", "sameMonth", "15 maj 2024 kl. 10.00–17 maj 2024 kl. 12.00"],
    ["sv-FI", "default", "sameDayPm", "15 maj 2024"],
    ["ta", "dt-full-short", "sameMonth", "புதன், 15 மே, 2024 அன்று 10:00 AM – வெள்ளி, 17 மே, 2024 அன்று 12:00 PM"],
    ["ta", "dt-long-short", "sameMonth", "15 மே, 2024 அன்று 10:00 AM – 17 மே, 2024 அன்று 12:00 PM"],
    ["ta", "default", "sameDayPm", "15 மே, 2024"],
    ["te", "d-long", "sameDayPm", "15 మే, 2024"],
    ["te", "dt-full-short", "sameDayPm", "15, మే 2024, బుధవారం 2:05–4:30 PM"],
    ["te", "dt-long-short", "sameMonth", "15 మే, 2024 10:00 AMకి – 17 మే, 2024 12:00 PMకి"],
    ["te", "default", "sameMonth", "15–17 మే, 2024"],
    ["vi", "default", "sameDayPm", "15 thg 5, 2024"],
    ["vi", "d-long", "sameDayPm", "15 tháng 5, 2024"],
    ["vi", "dt-full-short", "sameDayPm", "14:05–16:30 Thứ Tư, 15 tháng 5, 2024"],
    ["vi", "default", "sameMonth", "15 – 17 thg 5, 2024"],
    ["zh", "t-short", "sameDayPm", "14:05–16:30"],
    ["zh", "dt-full-short", "sameDayPm", "2024年5月15日星期三 14:05–16:30"],
    ["zh", "dt-long-short", "sameDayPm", "2024/5/15 14:05–16:30"],
    ["zh", "default", "sameDayPm", "2024年5月15日"],
    ["zh-HK", "t-short", "sameMonth", "15/5/2024 上午10:00 – 17/5/2024 下午12:00"],
    ["zh-HK", "dt-full-short", "sameMonth", "2024年5月15日 星期三 上午10:00 – 2024年5月17日 星期五 下午12:00"],
    ["zh-HK", "dt-long-short", "sameMonth", "15/5/2024 上午10:00 – 17/5/2024 下午12:00"],
    ["zh-HK", "default", "sameDayPm", "2024年5月15日"],
    ["zh-Hant", "t-short", "sameMonth", "2024/5/15 上午10:00 – 2024/5/17 中午12:00"],
    ["zh-Hant", "dt-full-short", "sameMonth", "2024年5月15日 星期三 上午10:00 – 2024年5月17日 星期五 中午12:00"],
    ["zh-Hant", "dt-long-short", "sameMonth", "2024/5/15 上午10:00 – 2024/5/17 中午12:00"],
    ["zh-Hant", "default", "sameDayPm", "2024年5月15日"],
    ["zh-MO", "t-short", "sameDayPm", "下午2:05至4:30"],
    ["zh-MO", "t-short", "sameMonth", "15/5/2024 上午10:00 – 17/5/2024 下午12:00"],
    ["zh-MO", "dt-full-short", "sameDayPm", "2024年5月15日 星期三 下午2:05至4:30"],
    ["zh-MO", "default", "sameDayPm", "2024年5月15日"],
    ["zh-SG", "t-short", "sameMonth", "2024年5月15日 上午10:00至2024年5月17日 下午12:00"],
    ["zh-SG", "dt-full-short", "sameMonth", "2024年5月15日星期三 上午10:00至2024年5月17日星期五 下午12:00"],
    ["zh-SG", "dt-long-short", "sameMonth", "2024年5月15日 上午10:00至2024年5月17日 下午12:00"],
    ["zh-SG", "default", "sameDayPm", "2024年5月15日"],
  ];
  // cspell:enable

  it.each(cases)(
    "should write %s's %s range of %s as CLDR does with its pack",
    async (tag, style, pair, text) => {
      expect(spaces(await written(tag, style, pair))).toBe(spaces(text));
    }
  );

  it("should have a pack with rules for every language it lists", async () => {
    const loaders = (await import("@/addons/interval/packs.js")).default;
    const tags = Object.keys(loaders);

    expect(tags).toHaveLength(84);

    const empty = (
      await Promise.all(
        tags.map(async (tag) => [
          tag,
          Object.keys((<yugaType.RangePack>(await loaders[tag]!()).default).range).length,
        ])
      )
    ).filter(([, count]) => count === 0);

    expect(empty).toEqual([]);
  });

  it("should not add a pack's text to ranges of other fields or to the day periods asked for", async () => {
    const [start, end] = pairs["sameDayPm"]!;
    const loaders = (await import("@/addons/interval/packs.js")).default;
    const own = async (tag: string, options: Intl.DateTimeFormatOptions) =>
      yuga
        .interval(yuga.utc(start), yuga.utc(end))
        .locale(yuga.locale(`${tag}-x-range`, (await loaders[tag]!()).default, true)!)
        .formatRange(options);

    expect(await own("de", { minute: "numeric" })).not.toContain("Uhr");
    expect(await own("bg", { minute: "numeric" })).not.toContain("ч.");
    expect(await own("hi-Latn", { hour: "numeric", dayPeriod: "short" })).toBe(
      new Intl.DateTimeFormat("hi-Latn", {
        timeZone: "UTC",
        hour: "numeric",
        dayPeriod: "short",
      }).formatRange(Date.parse(start), Date.parse(end))
    );
  });

  it("should leave the text of Arabic's day periods and dates with plain spaces", async () => {
    const text = await written("ar", "t-short", "sameDayPm");

    expect(text).toBe("2:05–4:30 م");
    expect(text).not.toContain("\u00A0");
  });

  it("should write a locale's own literals when its pack has none for the range", async () => {
    // NOTE: English's pack has the connector of medium dates and times, not the one of full dates.
    expect(spaces(await written("en", "dt-full-short", "sameMonth"))).toBe(
      "Wednesday, May 15, 2024 at 10:00 AM – Friday, May 17, 2024 at 12:00 PM"
    );
  });

  it("should load the pack of the tag itself, its language's when it has none", async () => {
    await yuga.locale.load("en-GB");
    await yuga.locale.load("zh-TW");

    const gb = yuga.interval(yuga.utc("2024-05-15T10:00:00Z"), yuga.utc("2024-05-17T12:00:00Z"));

    expect(yuga.locales["en-gb"]?.range).toEqual((await import("@/range/en-GB.js")).default.range);
    expect(yuga.locales["zh-tw"]?.range).toEqual(
      (await import("@/range/zh-Hant.js")).default.range
    );
    expect(
      spaces(gb.locale("en-GB").formatRange({ dateStyle: "medium", timeStyle: "short" }))
    ).toBe("15 May 2024, 10:00 – 17 May 2024, 12:00");
  });

  it("should apply the rules of a locale registered with an object", () => {
    const name = yuga.locale(
      "en-US-x-range",
      { range: { "td:hour0>minute0": { ":": "." }, dayPeriod: { AM: "morning", PM: "evening" } } },
      true
    )!;

    expect(
      spaces(
        yuga
          .interval(yuga.utc("2024-05-15T09:05:00Z"), yuga.utc("2024-05-15T14:30:00Z"))
          .locale(name)
          .formatRange({ timeStyle: "short" })
      )
    ).toBe("9.05 morning – 2:30 evening");
  });

  it("should write the engine's own text without a pack, with Arabic's spaces plain", () => {
    for (const tag of ["de-AT", "fr-CH", "it", "ko", "ar-u-nu-latn", "uk", "tr"]) {
      const [start, end] = pairs["sameDayAmPm"]!;
      const expected = new Intl.DateTimeFormat(tag, {
        timeZone: "UTC",
        dateStyle: "full",
        timeStyle: "short",
      })
        .formatRange(Date.parse(start), Date.parse(end))
        .replaceAll(tag.startsWith("ar") ? "\u00A0" : "\uE000", " ");

      expect(
        yuga
          .interval(yuga.utc(start), yuga.utc(end))
          .locale(tag)
          .formatRange({ dateStyle: "full", timeStyle: "short" })
      ).toBe(expected);
    }
  });
});

describe("Output", () => {
  const value = newYork("2024-05-15T10:00", "2024-05-17T12:00");
  const invalid = yuga.interval("2024-05-17", "2024-05-15");

  it("should write ISO 8601", () => {
    expect(value.toISOString()).toBe("2024-05-15T14:00:00.000Z/2024-05-17T16:00:00.000Z");
    expect(value.toJSON()).toBe(value.toISOString());
    expect(JSON.stringify({ value })).toBe(`{"value":"${value.toISOString()}"}`);
    expect(String(value)).toBe(value.toISOString());
    expect(yuga.interval(value.toISOString()).isSame(value)).toBe(true);
    expect(invalid.toJSON()).toBeNull();
    expect(String(invalid)).toBe("Invalid Interval");
    expect(yuga.interval(null, "2024-05-15").toISOString()).toBe("Invalid Date");
  });

  it("should format both ends (the original addon returns an object)", () => {
    expect(value.format()).toBe("2024-05-15T10:00:00-04:00 – 2024-05-17T12:00:00-04:00");
    expect(value.format("MMM D")).toBe("May 15 – May 17");
    expect(value.format("D", "/")).toBe("15/17");
    expect(value.start.format("D")).toBe("15");
  });

  it("should format a range with Intl in the interval's locale and time zone", () => {
    const locales = ["en-US", "fr", "de", "ja", "ru", "he", "ar-u-nu-latn"];
    const options: Intl.DateTimeFormatOptions[] = [
      { dateStyle: "medium" },
      { dateStyle: "long", timeStyle: "short" },
      { month: "short", day: "numeric", hour: "numeric" },
    ];

    for (const locale of locales) {
      for (const zone of ["America/New_York", "Asia/Tokyo"]) {
        const local = value.tz(zone).locale(locale);

        // NOTE: Arabic's no-break spaces (Apple's) are plain ones, CLDR's.
        const own = (format: Intl.DateTimeFormatOptions) =>
          new Intl.DateTimeFormat(locale, { timeZone: zone, ...format })
            .formatRange(+value.start, +value.end)
            .replaceAll(locale.startsWith("ar") ? "\u00A0" : "\uE000", " ");

        expect(local.formatRange()).toBe(own({ dateStyle: "medium" }));

        for (const option of options) expect(local.formatRange(option)).toBe(own(option));
      }
    }

    expect(spaces(value.formatRange())).toBe("May 15 – 17, 2024");
    expect(spaces(value.locale("fr").formatRange())).toBe("15–17 mai 2024");
    expect(
      spaces(value.withEnd(yuga.tz("2024-06-02", "America/New_York")).locale("fr").formatRange())
    ).toBe("15 mai – 2 juin 2024");
    expect(invalid.formatRange()).toBe("Invalid Interval");
  });

  // NOTE: The formatters are kept by the options `Intl` reads: an `undefined` time zone is the
  // system's, inherited options are ignored (the options are spread), each in any order of calls.
  it("should keep apart options that only differ by an undefined or inherited value", () => {
    // NOTE: A time zone hours away from the system's: Tokyo, or New York when the system's is east
    // of UTC (Tokyo's own hours, or Adelaide's, would format the same).
    const zone =
      Temporal.Instant.fromEpochMilliseconds(+value.start).toZonedDateTimeISO(
        Temporal.Now.timeZoneId()
      ).offsetNanoseconds > 0
        ? "America/New_York"
        : "Asia/Tokyo";
    const other = value.tz(zone);
    const expected = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat("en", options).formatRange(+value.start, +value.end);
    const system = expected({ hour: "numeric", timeZone: undefined });
    const inOther = expected({ hour: "numeric", timeZone: zone });
    const inherited = <Intl.DateTimeFormatOptions>Object.create({ dateStyle: "full" });

    expect(system).not.toBe(inOther);

    for (let round = 0; round < 2; round++) {
      expect(other.formatRange({ hour: "numeric", timeZone: undefined })).toBe(system);
      expect(other.formatRange({ hour: "numeric" })).toBe(inOther);
      expect(other.formatRange({ hour: "numeric", timeZone: undefined })).toBe(system);
      expect(other.formatRange(inherited)).toBe(expected({ timeZone: zone }));
      expect(other.formatRange({})).toBe(expected({ timeZone: zone }));
      expect(other.formatRange({ dateStyle: "full" })).toBe(
        expected({ timeZone: zone, dateStyle: "full" })
      );
      expect(
        other.formatRange({
          hour: <"numeric">(<unknown>{ toString: () => "numeric" }),
        })
      ).toBe(inOther);
    }
  });

  it("should format a range in the system's time zone", () => {
    // NOTE: `Intl` without a time zone is the system's (7:00 – 8:00 PM in New York).
    expect(yuga.interval(0, hour).formatRange({ timeStyle: "short" })).toBe(
      new Intl.DateTimeFormat("en", { timeStyle: "short" }).formatRange(0, hour)
    );
  });

  it("should format a custom locale that isn't a BCP 47 tag in English", () => {
    const custom = value.locale({ ...yuga.en, name: "x_interval" });

    expect(custom.locale()).toBe("x_interval");
    expect(spaces(custom.formatRange())).toBe("May 15 – 17, 2024");
    expect(spaces(custom.formatRange({ month: "long" }))).toBe("May");
    expect(value.formatRange({ timeZone: "Nowhere/Nope" })).toBe(value.formatRange());
  });

  it("should format the dates ICU can't write in a calendar in the Gregorian one", () => {
    // NOTE: V8's ICU throws an "Icu error" for Chinese dates past the year 80,000, others may not.
    const [start, end] = [Date.UTC(81_653, 10, 1), Date.UTC(81_654, 9, 15)];
    const far = yuga
      .interval(start, end)
      .tz("UTC")
      .locale({ ...yuga.en, name: "en-u-ca-chinese" });
    let expected: string;

    try {
      expected = new Intl.DateTimeFormat("en-u-ca-chinese", {
        timeZone: "UTC",
        dateStyle: "medium",
      }).formatRange(start, end);
    } catch {
      expected = "Nov 1, 81653 – Oct 15, 81654";
    }

    expect(spaces(far.formatRange())).toBe(spaces(expected));
  });

  it("should format the interval itself when no calendar can write its dates", () => {
    const spy = vi.spyOn(Intl.DateTimeFormat.prototype, "formatRange").mockImplementation(() => {
      throw new RangeError("Icu error");
    });

    try {
      const range = yuga.interval("2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z");

      expect(range.formatRange()).toBe(range.format());
    } finally {
      spy.mockRestore();
    }
  });

  it("should keep formatting once more than 1000 formatters were built", () => {
    const range = yuga.interval("2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z").tz("UTC");
    const expected = spaces(range.formatRange({ dateStyle: "long" }));

    // NOTE: A name `Intl` doesn't read is still a formatter of its own.
    for (let index = 0; index < 1100; index += 1) {
      range.formatRange(<Intl.DateTimeFormatOptions>{
        dateStyle: "long",
        [`x${index}`]: index,
      });
    }

    expect(spaces(range.formatRange({ dateStyle: "long" }))).toBe(expected);
  });

  it("should not reuse a formatter of options Intl converts", () => {
    const range = yuga.interval("2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z").tz("UTC");
    const expected = spaces(range.formatRange({ dateStyle: "long" }));

    // NOTE: An object isn't one of the kinds of value a formatter is kept by, `Intl` ignores the
    // option it doesn't read.
    const options = <Intl.DateTimeFormatOptions>{ dateStyle: "long", x: {} };

    expect(spaces(range.formatRange(options))).toBe(expected);
    expect(spaces(range.formatRange(options))).toBe(expected);
  });
});

describe("Durations", () => {
  test.prop([spanOf(), zoneArbitrary], {
    // NOTE: The day Newfoundland springs forward in is 23 hours, the part of it is over 24 hours
    // (Day.js's) and not over 23 (Luxon's and Temporal's `total`).
    examples: [[[1672531200000, 1678579200994], "America/St_Johns"]],
  })("should measure its length", ([start, end], zone) => {
    const value = between(start, end, zone);
    // NOTE: `length` is `diff`, Day.js's: the difference of the wall clocks, a day is 24 hours
    // whatever the offsets, as the wall clocks in UTC.
    const wall = (epoch: number) =>
      DateTime.fromObject(DateTime.fromMillis(epoch, { zone }).toObject(), {
        zone: "UTC",
      });

    expect(value.duration().asMilliseconds()).toBe(end - start);
    expect(value.length("day", true)).toBeCloseTo(
      wall(end).diff(wall(start), "days").as("days"),
      6
    );
    // NOTE: An object keeps its parts, a number of milliseconds would be balanced into months.
    expect(
      yuga.interval({ start: value.start, duration: { ms: value.length() } }).isSame(value)
    ).toBe(true);
    expect(Duration.fromMillis(value.length()).as("hours")).toBe(value.length("hour", true));
  });
});

// NOTE: Nothing throws, hangs or runs out of memory, whatever the arguments.
describe("Bad input", () => {
  const value = yuga.interval("2020-01-01", "2020-03-01");
  const months = yuga.interval("2020-01-01", "2020-06-01");
  const invalid = yuga.interval("2020-03-01", "2020-01-01");

  /**
   * Values no method may throw for.
   */
  const exotic: unknown[] = [
    undefined,
    null,
    0,
    -1,
    1.5,
    Number.NaN,
    Infinity,
    -Infinity,
    1e21,
    8.64e15,
    -8.64e15,
    1n,
    -(10n ** 30n),
    "",
    "garbage",
    "2020-01-15/2020-03-01",
    "a".repeat(100_000),
    {},
    [],
    Object.create(null),
    new Date(Number.NaN),
    Temporal.PlainDate.from("2020-01-01"),
    Temporal.Duration.from({ years: 1 }),
    yuga("2020-01-15"),
    yuga(null),
    yuga.duration(1, "day"),
    value,
    invalid,
  ];

  describe("Interval never throws", () => {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(value)).filter(
      (name) => name !== "constructor"
    ) as (keyof yugaType.Interval)[];

    // NOTE: Arguments of every invalid kind of the declared types of each method.
    const strings = [
      undefined,
      "",
      "garbage",
      "day",
      "bogus",
      "2020-01-15/2020-03-01",
      "a".repeat(1e5),
    ];
    const numbers = [
      undefined,
      0,
      -1,
      1.5,
      Number.NaN,
      Infinity,
      -Infinity,
      1e21,
      8.64e15,
      -8.64e15,
    ];
    const sizes = [...numbers, yuga.duration(1, "day"), yuga.duration(Number.NaN), { days: 1 }, {}];
    const kinds = new Map<string, [unknown[], unknown[]]>(
      Object.entries<[unknown[], unknown[]]>({
        length: [strings, [undefined, true, false]],
        count: [strings, [undefined]],
        format: [strings, strings],
        tz: [strings, [undefined, true, false]],
        locale: [strings, [undefined]],
        divideEqually: [numbers, [undefined]],
        splitBy: [sizes, strings],
        iterate: [sizes, strings],
        contains: [exotic, strings],
        overlaps: [[value, invalid], strings],
        isSame: [[value, invalid], strings],
      })
    ).set("toString", [[undefined], [undefined]]);

    it.each(methods)("should answer %s for any argument without a throw", (name) => {
      const [firsts, seconds] = kinds.get(<string>name) ?? [
        exotic,
        [undefined, null, "day", "bogus", {}],
      ];

      for (const receiver of [value, invalid])
        for (const first of firsts)
          for (const second of seconds) {
            expect(() => {
              const result = (<(...args: unknown[]) => unknown>receiver[name])(first, second);

              // NOTE: A generator runs on its first steps.
              if (result && typeof result === "object" && Symbol.iterator in result) {
                let count = 0;

                for (const _ of <Iterable<unknown>>result) if (++count > 3) break;
              }
            }).not.toThrow();
          }
    });

    it("should read null options as none", () => {
      expect(value.length("day", <never>null)).toBe(60);
    });

    it.each([
      ["overlaps", true],
      ["abuts", false],
      ["engulfs", true],
      ["isSame", false],
    ] as const)("should read other values with yuga.interval() in %s", (name, expected) => {
      expect(value[name](<never>"2020-01-15/2020-03-01")).toBe(expected);

      for (const other of [null, undefined, Number.NaN, "garbage", {}])
        expect(value[name](<never>other)).toBe(false);
    });

    it("should read other values with yuga.interval() in the set operations", () => {
      expect(value.intersection(<never>"2020-01-15/2020-03-01")?.toISOString()).toBe(
        yuga.interval("2020-01-15", "2020-03-01").toISOString()
      );
      expect(value.union(<never>"2020-02-01/2020-04-01").end.format("YYYY-MM-DD")).toBe(
        "2020-04-01"
      );
      expect(value.difference(<never>"2020-02-01/2020-04-01")).toHaveLength(1);

      // NOTE: `undefined` is now to now, an empty interval.
      for (const other of [null, 0n, "garbage", {}]) {
        expect(value.intersection(<never>other)).toBeNull();
        expect(value.union(<never>other).isValid()).toBe(false);
        expect(value.difference(<never>other)).toHaveLength(1);
      }
    });

    it.each(<[string, readonly yugaType.Interval[]][]>[
      ["an empty list", []],
      ["an interval", [value]],
      ["an invalid interval", [invalid]],
      ["an interval and an invalid one", [value, invalid]],
    ])("should merge and xor %s without a throw", (_name, intervals) => {
      expect(Array.isArray(yuga.interval.merge(intervals))).toBe(true);
      expect(Array.isArray(yuga.interval.xor(intervals))).toBe(true);
    });

    it.each([
      ["iterate(0.4, 'ms')", () => [...months.iterate(0.4, "ms")]],
      ["iterate(1e-300, 'ms')", () => [...months.iterate(1e-300, "ms")]],
      ["iterate({ ms: 0.1 })", () => [...months.iterate({ ms: 0.1 })]],
      ["splitBy({ ms: 0.1 })", () => months.splitBy({ ms: 0.1 })],
      ["splitBy(1, 'ms')", () => months.splitBy(1, "ms")],
      ["splitBy(1, 'second')", () => months.splitBy(1, "second")],
      ["divideEqually(1e8)", () => months.divideEqually(1e8)],
      ["divideEqually(yuga())", () => months.divideEqually(<never>yuga())],
    ])("should answer %s with no part, fast", (_, call) => {
      expect(call()).toEqual([]);
      // NOTE: No longer than the most parts it makes (it gives up at the cap, the steps after it
      // aren't taken).
      checkRatio(call, () => yuga.interval(0, 1e5).splitBy(1), 4);
    });

    it("should still make up to 100,000 parts", () => {
      expect(yuga.interval(0, 1e5).divideEqually(1e5)).toHaveLength(1e5);
      expect(yuga.interval(0, 1e5).splitBy(1)).toHaveLength(1e5);
      expect(yuga.interval(0, 1e5 + 1).splitBy(1)).toEqual([]);
      expect(months.divideEqually(<never>1n)).toHaveLength(1);
    });

    it("should be invalid in an unknown time zone", () => {
      for (const zone of ["Mars/Phobos", "", "+25:00"])
        expect(value.tz(<string>zone).isValid()).toBe(false);
    });

    it("should write Invalid Date for an invalid end, and fall back from bad Intl options", () => {
      expect(yuga.interval("2020-01-01", null).toISOString()).toBe("Invalid Date");
      expect(yuga.interval(null, null).toISOString()).toBe("Invalid Date");

      for (const options of [
        { timeZone: "Mars/Phobos" },
        { dateStyle: "bogus" },
        { dateStyle: "short", hour: "numeric" },
        { fractionalSecondDigits: 10 },
      ])
        expect(value.formatRange(<never>options)).toBe(value.formatRange());
    });
  });

  describe("Interval units", () => {
    it.each(["bogus", "", "constructor"])(
      "should be NaN, false or none for the unit %j",
      (unit) => {
        const bogus = <yugaType.Unit>unit;

        expect(value.count(bogus)).toBeNaN();
        expect(value.length(bogus)).toBeNaN();
        expect(value.contains("2020-01-15", bogus)).toBe(false);
        expect(value.overlaps(value, bogus)).toBe(false);
        expect(value.isSame(value, bogus)).toBe(false);
        expect(value.splitBy(1, bogus)).toEqual([]);
        expect([...value.iterate(1, bogus)]).toEqual([]);
      }
    );

    it("should count ISO weeks from Monday", () => {
      // NOTE: 2020-01-01 is a Wednesday, `en` weeks start on Sunday.
      const weeks = yuga.interval("2020-01-04", "2020-01-06");

      expect(weeks.count("isoWeek")).toBe(1);
      expect(weeks.count("week")).toBe(2);
      expect(value.length("isoWeek")).toBe(value.length("week"));
      expect(value.splitBy(1, "isoWeek")).toHaveLength(value.splitBy(1, "week").length);
    });

    it("should count with a missing unit in milliseconds", () => {
      expect(value.count()).toBe(value.length());
      expect(value.count(<never>null)).toBe(value.length());
    });
  });
});

describe("formatRange of an unknown chronology", () => {
  // NOTE: `Yuga.create` takes any chronology id: `Intl` rejects an unknown calendar, the range was
  // written in the locale's own then (it threw a `RangeError`).
  it.each([undefined, { dateStyle: "long" } as const, { timeZone: "Nowhere/Never" }])(
    "should write the range in the locale's calendar with %j",
    (options) => {
      const start = Yuga.create(Date.UTC(2024, 4, 15), "UTC", "en", "x");
      const range = yuga.interval(start, start.add(2, "day"));
      const expected = yuga
        .interval(yuga.utc("2024-05-15"), yuga.utc("2024-05-17"))
        .formatRange(options);

      expect(() => range.formatRange(options)).not.toThrow();
      expect(range.formatRange(options)).toBe(expected);
    }
  );
});

describe.runIf(inspect)("inspect", () => {
  it.each([
    [
      () => yuga.interval("2024-05-15 10:20", "2024-05-16 10:20"),
      "Interval<2024-05-15T10:20:00.000-04:00/2024-05-16T10:20:00.000-04:00 America/New_York>",
    ],
    // NOTE: The end in the start's time zone, across a DST change.
    [
      () => yuga.interval("2024-03-09 12:00", yuga.tz("2024-03-10 20:00", "Asia/Kolkata")),
      "Interval<2024-03-09T12:00:00.000-05:00/2024-03-10T10:30:00.000-04:00 America/New_York>",
    ],
    [
      () => yuga.interval(yuga.utc("2024-05-15"), yuga.utc("2024-05-15")),
      "Interval<2024-05-15T00:00:00.000+00:00/2024-05-15T00:00:00.000+00:00 UTC>",
    ],
    [
      () =>
        yuga.interval({
          start: yuga.tz("2024-05-15 10:20", "Asia/Kathmandu"),
          duration: { hours: 2 },
        }),
      "Interval<2024-05-15T10:20:00.000+05:45/2024-05-15T12:20:00.000+05:45 Asia/Kathmandu>",
    ],
    [() => yuga.interval("2024-05-16", "2024-05-15"), "Interval<Invalid Interval>"],
    [() => yuga.interval(null, "2024-05-15"), "Interval<Invalid Interval>"],
    [() => yuga.interval("garbage"), "Interval<Invalid Interval>"],
  ])("should inspect %s as %s", (create, expected) => {
    // NOTE: The system's time zone of the instances without one.
    useSystemZone("America/New_York");
    expect(inspect!(create())).toBe(expected);
  });

  it("should inspect the ends in the ISO calendar whatever the chronology", () => {
    const start = Yuga.create(Date.UTC(2024, 4, 15), "UTC", "en", "hebrew");

    expect(inspect!(yuga.interval(start, start.add(1, "day")))).toBe(
      "Interval<2024-05-15T00:00:00.000+00:00/2024-05-16T00:00:00.000+00:00 UTC>"
    );
  });

  // NOTE: An instance of another copy of yugajs may have no hook, or print another way.
  it("should inspect without core's hook", () => {
    useSystemZone("America/New_York");

    const prototype = <Record<symbol, unknown>>(<unknown>Yuga.prototype);
    const key = Symbol.for("nodejs.util.inspect.custom");
    const hook = prototype[key];

    try {
      delete prototype[key];
      expect(inspect!(yuga.interval("2024-05-15 10:20", "2024-05-16 10:20"))).toBe(
        "Interval<2024-05-15T10:20:00.000-04:00/2024-05-16T10:20:00.000-04:00 America/New_York>"
      );
    } finally {
      prototype[key] = hook;
    }
  });

  it("should inspect in English whatever the locale, and nested", () => {
    useSystemZone("America/New_York");

    expect(inspect!(yuga.interval("2024-05-15", "2024-05-16").locale("ar"))).toBe(
      "Interval<2024-05-15T00:00:00.000-04:00/2024-05-16T00:00:00.000-04:00 America/New_York>"
    );
    expect(inspect!([yuga.interval("2024-05-16", "2024-05-15")])).toBe(
      "[ Interval<Invalid Interval> ]"
    );
  });
});

describe("xor zones (#281)", () => {
  it("should give a part the zone of the interval it starts with", () => {
    const a = yuga.interval(
      yuga("2024-05-15T00:00:00Z").tz("Asia/Tokyo"),
      yuga("2024-05-15T10:00:00Z")
    );
    const d = yuga.interval(
      yuga("2024-05-15T05:00:00Z").tz("Europe/Paris"),
      yuga("2024-05-15T20:00:00Z")
    );

    expect(yuga.interval.xor([a, d]).map((part) => part.start.tz())).toEqual([
      "Asia/Tokyo",
      "Europe/Paris",
    ]);
  });

  it("should order the zones of three intervals", () => {
    const tokyo = yuga.interval(
      yuga("2024-05-15T00:00:00Z").tz("Asia/Tokyo"),
      yuga("2024-05-15T10:00:00Z")
    );
    const paris = yuga.interval(
      yuga("2024-05-15T05:00:00Z").tz("Europe/Paris"),
      yuga("2024-05-15T10:00:00Z")
    );
    const berlin = yuga.interval(
      yuga("2024-05-15T10:00:00Z").tz("Europe/Berlin"),
      yuga("2024-05-15T20:00:00Z")
    );

    expect(yuga.interval.xor([tokyo, paris, berlin]).map((part) => part.start.tz())).toEqual([
      "Asia/Tokyo",
      "Europe/Berlin",
    ]);
  });

  it("should skip an invalid interval in front", () => {
    const v = yuga.interval("2024-05-15T00:00:00Z", "2024-05-16T00:00:00Z");

    expect(yuga.interval.xor([yuga.interval("2024-05-17", "2024-05-16"), v]).map(String)).toEqual([
      String(v),
    ]);
  });
});

describe("ISO strings with an RFC 9557 annotation (#279)", () => {
  it("should carry the start's offset to a short end", () => {
    useSystemZone("America/New_York");

    expect(String(yuga.interval("2024-05-15T10:00:00+09:00[Japan]/12:00"))).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-15T03:00:00.000Z"
    );
  });

  it("should put the offset before the end's annotation", () => {
    expect(yuga.interval("2024-05-15T10:00:00+09:00/12:00+09:00[Japan]").isValid()).toBe(true);
    expect(String(yuga.interval("2024-05-15T10:00:00+09:00[Japan]/12:00[Japan]"))).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-15T03:00:00.000Z"
    );
  });

  it("should not split inside an annotation", () => {
    const text = "2024-05-15T10:00:00+02:00[Europe/Paris]/2024-05-16T10:00:00+02:00[Europe/Paris]";

    expect(yuga.interval(text).isValid()).toBe(true);
    expect(String(yuga.interval(text))).toBe("2024-05-15T08:00:00.000Z/2024-05-16T08:00:00.000Z");
  });

  it("should not read an offset out of an annotation", () => {
    useSystemZone("America/New_York");

    expect(String(yuga.interval("2024-05-15T10:00:00[Zulu]/12:00"))).toBe(
      String(yuga.interval("2024-05-15T10:00:00[Zulu]/2024-05-15T12:00:00-04:00"))
    );
  });
});

describe("interval mutation gaps (#285)", () => {
  it("should read a fraction of a year", () => {
    expect(
      String(
        yuga.interval({
          start: "2024-01-01T00:00:00Z",
          duration: { years: 0.5 },
        })
      )
    ).toBe("2024-01-01T00:00:00.000Z/2024-07-01T12:00:00.000Z");
  });

  it("should split by a bigint count of a unit", () => {
    expect(
      yuga.interval("2024-05-15T00:00:00Z/2024-05-18T00:00:00Z").splitBy(<never>1n, "day")
    ).toHaveLength(3);
  });

  it("should split by quarters", () => {
    expect(
      yuga.interval("2024-01-01T00:00:00Z/2025-01-01T00:00:00Z").splitBy(1, "quarter")
    ).toHaveLength(4);
  });

  it("should read the start's offset in the basic format or without minutes", () => {
    expect(String(yuga.interval("2024-05-15T10:00:00+0200/12:00"))).toBe(
      "2024-05-15T08:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
    expect(String(yuga.interval("2024-05-15T10:00+02/12:00"))).toBe(
      "2024-05-15T08:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
  });

  it("should complete an end from the left", () => {
    useSystemZone("America/New_York");

    expect(String(yuga.interval("2024-05-15T10:00:00Z/2024-05-17"))).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T04:00:00.000Z"
    );
    expect(String(yuga.interval("2024-05-15T10:00:00Z/16T10:00:00.1234"))).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-16T10:00:00.123Z"
    );
    expect(String(yuga.interval("2024-05-15T10:00:00Z/+002024-05-17T00:00:00Z"))).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T00:00:00.000Z"
    );
    expect(String(yuga.interval("2024-05-15T10:00:00Z/-05-17"))).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T10:00:00.000Z"
    );
  });

  it("should keep the offset an end already has", () => {
    expect(String(yuga.interval("2024-05-15T10:00:00Z/12:00+02:00"))).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
  });

  it("should tell a duration from a month name", () => {
    expect(yuga.interval("Mon, 15 Apr 2024 10:00:00 +0000/2024-04-16T10:00:00Z").isValid()).toBe(
      true
    );
    expect(String(yuga.interval("2024-05-15T00:00:00Z/+P1D"))).toBe(
      "2024-05-15T00:00:00.000Z/2024-05-16T00:00:00.000Z"
    );
  });

  it("should be invalid for a string with no slash", () => {
    expect(yuga.interval("2024-05-15").isValid()).toBe(false);
  });

  it("should read units in the locale and chronology of the other interval", () => {
    const a = yuga.interval("2024-05-15T12:00:00Z/2024-05-15T13:00:00Z");
    const hebrew = yuga.interval(
      yuga("2024-05-01T12:00:00Z").chronology("hebrew"),
      yuga("2024-05-01T13:00:00Z").chronology("hebrew")
    );

    expect(a.isSame(a.locale("en-gb"), "week")).toBe(true);
    expect(yuga.interval("2024-05-01T12:00:00Z/2024-05-01T13:00:00Z").isSame(hebrew, "month")).toBe(
      true
    );
  });

  it("should move an end given as an instance into the start's zone, locale and chronology", () => {
    expect(
      yuga
        .interval(yuga("2024-05-15T10:00:00Z").tz("Asia/Tokyo"), yuga("2024-05-16T10:00:00Z"))
        .end.tz()
    ).toBe("Asia/Tokyo");
    expect(
      yuga
        .interval(yuga("2024-05-15T10:00:00Z").locale("fr"), yuga("2024-05-16T10:00:00Z"))
        .end.locale()
    ).toBe("fr");
    expect(
      yuga
        .interval(yuga("2024-05-15T10:00:00Z").chronology("hebrew"), yuga("2024-05-16T10:00:00Z"))
        .end.chronology()
    ).toBe("hebrew");
  });

  it("should count days across an offset change of a fraction of an hour", () => {
    expect(
      yuga
        .interval(yuga.tz("1919-06-01", "Asia/Kathmandu"), yuga.tz("1921-06-01", "Asia/Kathmandu"))
        .count("day")
    ).toBe(731);
  });

  it("should engulf itself", () => {
    const v = yuga.interval("2024-05-15T00:00:00Z", "2024-05-16T00:00:00Z");

    expect(v.engulfs(v)).toBe(true);
  });

  it("should divide equally with edge counts", () => {
    expect(yuga.interval(0, 10).divideEqually(Infinity)).toEqual([]);
    expect(yuga.interval(1e12, 1e12 + 10).divideEqually(20)).toHaveLength(10);
  });

  it("should format a range in the chronology", () => {
    const start = yuga("2024-05-15T10:00:00Z").chronology("hebrew");
    const v = yuga.interval(start, yuga("2024-05-16T10:00:00Z"));

    expect(v.formatRange()).toBe(
      new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        calendar: "hebrew",
      }).formatRange(start.valueOf(), v.end.valueOf())
    );
  });

  it("should not share a formatter between options that hold objects", () => {
    const v = yuga.interval("2024-05-15T22:00:00Z/2024-05-16T01:00:00Z");

    expect(v.formatRange(<never>{ timeZone: { toString: () => "Asia/Tokyo" } })).not.toBe(
      v.formatRange(<never>{
        timeZone: { toString: () => "America/Los_Angeles" },
      })
    );
  });
});

const range = (from: string, to: string) => yuga.interval(from, to);
const text = (list: readonly yugaType.Interval[]) => list.map((item) => item.toISOString());
// NOTE: The day in UTC, the rules here start at 09:00Z: in the system's zone (Pago Pago's) it is
// the day before.
const days = (list: readonly yugaType.Yuga[]) =>
  list.map((date) => date.toISOString().slice(8, 10));
// NOTE: The 09:00 to 11:00 interval of each of the first `count` days.
const hours = (count: number) =>
  Array.from(
    { length: count },
    (_, at) => `2024-05-${15 + at}T09:00:00.000Z/2024-05-${15 + at}T11:00:00.000Z`
  );

const format = (date: yugaType.Yuga<"format">) => date.format("YYYY-MM-DD HH:mmZ");

const nightly = (options: object) =>
  yuga.recurrence(
    { frequency: "daily", duration: "PT2H", ...options },
    yuga.tz("2024-05-15 23:00", "Europe/Paris")
  );
const starts = (list: ReturnType<typeof yuga.recurrence>) =>
  list
    .intervals("2024-05-17T00:00+02:00", "2024-05-19T00:00+02:00")
    .map((item) => format(item.start));

const allDays = (options: object) =>
  yuga.recurrence(
    { frequency: "daily", allDay: true, count: 3, ...options },
    yuga.tz("2024-03-30", "Europe/Paris")
  );

describe("Recurrence rules with durations (#302)", () => {
  const rule = yuga.recurrence(
    { frequency: "daily", duration: "PT2H", start: "2024-05-15 09:00Z" },
    "2024-05-15 09:00Z"
  );
  const touching = (from: string, to: string, inclusive?: boolean) =>
    rule.intervals(range(from, to), inclusive).length;
  it("should read the occurrences in a range as intervals of the duration", () => {
    expect(text(rule.intervals("2024-05-15T00:00Z", "2024-05-18T00:00Z"))).toEqual(hours(3));
    expect(text(rule.intervals(range("2024-05-15T00:00Z", "2024-05-18T00:00Z")))).toEqual(hours(3));
  });

  it("should list the windows that started before the range and overlap it", () => {
    const night = yuga.recurrence(
      { frequency: "daily", duration: "PT2H" },
      yuga.tz("2024-05-15 23:00", "Europe/Paris")
    );
    const list = night.intervals("2024-05-17T00:00+02:00", "2024-05-18T00:00+02:00");

    // NOTE: The window of the 16th, 23:00 to 01:00, started before the range.
    expect(list.map((item) => format(item.start))).toEqual([
      "2024-05-16 23:00+02:00",
      "2024-05-17 23:00+02:00",
    ]);
    // NOTE: A window that ends where the range starts abuts it: it isn't in it.
    expect(
      night
        .intervals("2024-05-17T01:00+02:00", "2024-05-17T12:00+02:00")
        .map((item) => format(item.start))
    ).toEqual([]);
    expect(night.intervals("2024-05-17T01:00+02:00", "2024-05-17T01:00+02:00", true)).toHaveLength(
      1
    );
    // NOTE: `between` lists the occurrences that start in the range.
    expect(night.between("2024-05-17T00:00+02:00", "2024-05-18T00:00+02:00")).toHaveLength(1);
  });

  it("should not list the windows of excluded occurrences, or past the count or until", () => {
    expect(starts(nightly({ except: [yuga.tz("2024-05-16 23:00", "Europe/Paris")] }))).toEqual([
      "2024-05-17 23:00+02:00",
      "2024-05-18 23:00+02:00",
    ]);
    expect(starts(nightly({ count: 2 }))).toEqual(["2024-05-16 23:00+02:00"]);
    expect(starts(nightly({ until: yuga.tz("2024-05-16 22:00", "Europe/Paris") }))).toEqual([]);
  });

  it("should list a window across a daylight saving change that started before the range", () => {
    const paris = yuga.recurrence(
      { frequency: "daily", duration: "PT3H" },
      yuga.tz("2024-03-30 23:30", "Europe/Paris")
    );
    const list = paris.intervals("2024-03-31T00:00+01:00", "2024-03-31T01:00+01:00");

    // NOTE: 23:30 on the 30th plus three hours is 03:30 (02:00 to 03:00 is skipped).
    expect(list.map((item) => [format(item.start), format(item.end)])).toEqual([
      ["2024-03-30 23:30+01:00", "2024-03-31 03:30+02:00"],
    ]);
  });

  it("should read an all-day rule's occurrences as days, an explicit duration wins", () => {
    const window = ["2024-03-29T00:00+01:00", "2024-04-05T00:00+02:00"] as const;
    const pairs = (list: ReturnType<typeof yuga.recurrence>) =>
      list.intervals(...window).map((item) => [format(item.start), format(item.end)]);

    expect(pairs(allDays({}))).toEqual([
      ["2024-03-30 00:00+01:00", "2024-03-31 00:00+01:00"],
      ["2024-03-31 00:00+01:00", "2024-04-01 00:00+02:00"],
      ["2024-04-01 00:00+02:00", "2024-04-02 00:00+02:00"],
    ]);
    // NOTE: The 31st is 23 hours.
    const second = allDays({}).intervals(...window)[1]!;

    expect((second.end.valueOf() - second.start.valueOf()) / 36e5).toBe(23);
    expect(pairs(allDays({ duration: "PT2H", count: 1 }))).toEqual([
      ["2024-03-30 00:00+01:00", "2024-03-30 02:00+01:00"],
    ]);
    expect(pairs(allDays({ duration: "PT0S", count: 1 }))).toEqual([
      ["2024-03-30 00:00+01:00", "2024-03-30 00:00+01:00"],
    ]);
    expect(allDays({}).intervals("2024-03-31T12:00+02:00", "2024-03-31T13:00+02:00")).toHaveLength(
      1
    );
  });

  it("should have none without a duration, and for a range it can't read", () => {
    const bare = rule.with({ duration: null });

    expect(bare.intervals("2024-05-15", "2024-05-30")).toEqual([]);
    expect(rule.intervals("nope", "2024-05-30")).toEqual([]);
    expect(rule.intervals("2024-05-15", "nope")).toEqual([]);
    expect(rule.intervals(yuga.interval("nope"))).toEqual([]);
    expect(rule.intervals("2024-05-30", "2024-05-15")).toEqual([]);
    expect(yuga.recurrence("nope").intervals("2024-05-15", "2024-05-30")).toEqual([]);
  });

  it("should end each interval a duration after its start across a DST change", () => {
    const paris = yuga.recurrence(
      { frequency: "daily", duration: "PT1H", count: 3 },
      yuga.tz("2024-03-30 01:30", "Europe/Paris")
    );
    const list = paris.intervals("2024-03-29", "2024-04-02");
    const gap = list.find((item) => item.start.format("DD") === "31")!;

    expect(list).toHaveLength(3);
    expect(gap.start.format("YYYY-MM-DDTHH:mmZ")).toBe("2024-03-31T01:30+01:00");
    // NOTE: 02:30 doesn't exist: one hour of time after 01:30 is 03:30.
    expect(gap.end.format("YYYY-MM-DDTHH:mmZ")).toBe("2024-03-31T03:30+02:00");
    expect(gap.end.valueOf() - gap.start.valueOf()).toBe(36e5);

    for (const item of list) expect(item.end.valueOf() - item.start.valueOf()).toBe(36e5);
  });

  it("should end a day of a duration a calendar day later, in the rule's zone (RFC 5545)", () => {
    const allDay = yuga.recurrence(
      { frequency: "daily", duration: "P1D", count: 4 },
      yuga.tz("2024-03-30", "Europe/Paris")
    );
    const list = allDay.intervals("2024-03-29", "2024-04-05");

    expect(list.map((item) => [format(item.start), format(item.end)])).toEqual([
      ["2024-03-30 00:00+01:00", "2024-03-31 00:00+01:00"],
      ["2024-03-31 00:00+01:00", "2024-04-01 00:00+02:00"],
      ["2024-04-01 00:00+02:00", "2024-04-02 00:00+02:00"],
      ["2024-04-02 00:00+02:00", "2024-04-03 00:00+02:00"],
    ]);
    // NOTE: 23 hours, not 24.
    expect(list[1]!.end.valueOf() - list[1]!.start.valueOf()).toBe(23 * 36e5);

    const week = yuga.recurrence(
      { frequency: "weekly", duration: "P1W", count: 2 },
      yuga.tz("2024-03-25", "Europe/Paris")
    );

    expect(week.intervals("2024-03-20", "2024-04-30").map((item) => format(item.end))).toEqual([
      "2024-04-01 00:00+02:00",
      "2024-04-08 00:00+02:00",
    ]);
    // NOTE: A day and a half, of the day then of the time.
    expect(
      yuga
        .recurrence(
          { frequency: "daily", duration: "P1DT12H", count: 1 },
          yuga.tz("2024-03-31 00:00", "Europe/Paris")
        )
        .intervals("2024-03-31", "2024-04-02")
        .map((item) => format(item.end))
    ).toEqual(["2024-04-01 12:00+02:00"]);
  });

  it("should list an occurrence whose nominal days overlap the range", () => {
    const allDay = yuga.recurrence(
      { frequency: "daily", duration: "P2D", count: 5 },
      yuga.tz("2024-03-29", "Europe/Paris")
    );

    // NOTE: The 30th ends at 04-01 00:00 (local), where the range starts.
    expect(
      allDay
        .intervals("2024-04-01T00:00+02:00", "2024-04-01T12:00+02:00")
        .map((item) => item.start.format("MM-DD"))
    ).toEqual(["03-31", "04-01"]);
    expect(
      allDay
        .intervals("2024-04-01T00:00+02:00", "2024-04-01T12:00+02:00", true)
        .map((item) => item.start.format("MM-DD"))
    ).toEqual(["03-30", "03-31", "04-01"]);
  });

  it("should list nothing for a rule of a fractional duration, it is invalid", () => {
    const fraction = yuga.recurrence(
      { frequency: "daily", duration: 59999.9, count: 2 },
      "2024-05-15 09:00Z"
    );

    expect(fraction.isValid()).toBe(false);
    expect(fraction.intervals("2024-05-15T09:00Z", "2024-05-15T09:05Z")).toEqual([]);

    const whole = yuga.recurrence(
      { frequency: "daily", duration: 6e4, count: 2 },
      "2024-05-15 09:00Z"
    );

    // NOTE: A millisecond before the end of the first, the range starts inside it.
    expect(
      whole
        .intervals("2024-05-15T09:00:59.999Z", "2024-05-15T09:05Z")
        .map((item) => item.toISOString())
    ).toEqual(["2024-05-15T09:00:00.000Z/2024-05-15T09:01:00.000Z"]);
    expect(whole.intervals("2024-05-15T09:01:00Z", "2024-05-15T09:05Z")).toEqual([]);
    expect(whole.intervals("2024-05-15T09:01:00Z", "2024-05-15T09:05Z", true)).toHaveLength(1);
  });

  it("should list the occurrences that overlap the range for the longest duration", () => {
    // NOTE: 1e8 days, the dates' range. The look-back is clamped to the earliest date.
    const longest = yuga.recurrence(
      { frequency: "daily", duration: "P100000000D", count: 3 },
      "2024-05-15 09:00Z"
    );

    expect(longest.isValid()).toBe(true);
    expect(
      longest
        .intervals("2024-05-16T00:00Z", "2024-05-16T12:00Z")
        .map((item) => item.start.toISOString())
    ).toEqual(["2024-05-15T09:00:00.000Z", "2024-05-16T09:00:00.000Z"]);
    // NOTE: The ends are the end of time.
    expect(longest.intervals("2024-05-16T00:00Z", "2024-05-16T12:00Z")[0]!.end.valueOf()).toBe(
      8.64e15
    );
    expect(longest.intervals(-8.64e15, 8.64e15)).toHaveLength(3);
    expect(longest.intervals(-8.64e15, -8.64e15 + 1)).toEqual([]);
    expect(longest.intervals(8.64e15 - 1, 8.64e15)).toHaveLength(3);

    const exact = yuga.recurrence(
      { frequency: "daily", duration: 8.64e15, count: 1 },
      "2024-05-15 09:00Z"
    );

    expect(exact.intervals(-8.64e15, 8.64e15)).toHaveLength(1);
    expect(exact.intervals(8.64e15 - 1, 8.64e15)).toHaveLength(1);
    expect(exact.intervals(-8.64e15, -8.64e15 + 1)).toEqual([]);
    expect(
      yuga
        .recurrence({ frequency: "daily", duration: 8.64e15 + 1000 }, "2024-05-15 09:00Z")
        .intervals(-8.64e15, 8.64e15)
    ).toEqual([]);
  });

  it("should take an interval as the range of `between`, `inclusive` as for dates", () => {
    const week = range("2024-05-15T09:00Z", "2024-05-18T09:00Z");
    // NOTE: Half-open as `contains` and `intervals`: the occurrence at the start is in, at the end out.
    expect(days(rule.between(week))).toEqual(["15", "16", "17"]);
    expect(days(rule.between(week, false))).toEqual(["16", "17"]);
    expect(days(rule.between(week, true))).toEqual(["15", "16", "17", "18"]);
    expect(days(rule.between("2024-05-15T09:00Z", "2024-05-18T09:00Z"))).toEqual(["16", "17"]);
    expect(rule.between(yuga.interval("nope"))).toEqual([]);
  });

  it("should take an interval from the earliest date as the range of `between`", () => {
    const daily = yuga.recurrence({ frequency: "daily", count: 3 }, "2024-01-01 09:00Z");
    const first = (date: string) => daily.between(yuga.interval(-8.64e15, date)).length;

    expect(first("2025-01-01")).toBe(3);
    expect(daily.between(yuga.interval(-8.64e15, 8.64e15))).toHaveLength(3);
    // NOTE: The start is in and the end out.
    expect(first("2024-01-01T09:00Z")).toBe(0);
    expect(first("2024-01-01T09:00:00.001Z")).toBe(1);
    expect(daily.between(yuga.interval("2024-01-01T09:00Z", "2024-01-03T09:00Z"))).toHaveLength(2);
    expect(daily.between(yuga.interval(-8.64e15, "2024-01-01T09:00Z"), true)).toHaveLength(1);
    // NOTE: The latest date works, as a range and as an end.
    expect(daily.between(yuga.interval(8.64e15 - 1, 8.64e15))).toEqual([]);
    expect(daily.between(8.64e15, 8.64e15, true)).toEqual([]);
    expect(daily.between(-8.64e15, 8.64e15, true)).toHaveLength(3);
    expect(daily.between(yuga.interval(-8.64e15, 8.64e15), true)).toHaveLength(3);
    expect(daily.intervals(8.64e15, 8.64e15, true)).toEqual([]);
  });

  it("should end each interval at the start plus the rule's duration across a DST change", () => {
    for (const duration of <core.RecurrenceIsoDuration[]>["P1D", "PT24H", "P2DT1H"]) {
      const daily = yuga.recurrence(
        { frequency: "daily", duration },
        yuga.tz("2024-03-08 12:00", "America/New_York")
      );
      // NOTE: The range in the rule's zone: its days in the system's would start and end at other
      // instants of it, and count 6 or 8 occurrences in a zone far from New York.
      const list = daily.intervals(
        yuga.tz("2024-03-08", "America/New_York"),
        yuga.tz("2024-03-15", "America/New_York")
      );

      expect(list).toHaveLength(7);
      for (const item of list) {
        expect(item.end.valueOf()).toBe(
          item.start.add(<ReturnType<typeof yuga.duration>>daily.duration()).valueOf()
        );
      }
    }
  });

  it("should count an occurrence that starts before the range and overlaps it", () => {
    // NOTE: 09:00 to 11:00, the range starts at 10:00.
    const late = range("2024-05-15T10:00Z", "2024-05-15T12:00Z");

    expect(text(rule.intervals(late))).toEqual(hours(1));
    expect(rule.intervals("2024-05-15T10:00Z", "2024-05-15T12:00Z")).toHaveLength(1);
    // NOTE: `between` keeps the start-only meaning.
    expect(rule.between(late, true)).toEqual([]);
    expect(rule.between("2024-05-15T10:00Z", "2024-05-15T12:00Z", true)).toEqual([]);
  });

  it("should count an occurrence that starts at the range start, and not one that ends there", () => {
    expect(touching("2024-05-15T09:00Z", "2024-05-15T10:00Z")).toBe(1);
    // NOTE: Ends at 11:00, the range starts at 11:00: they touch (`Interval#overlaps`).
    expect(touching("2024-05-15T11:00Z", "2024-05-15T12:00Z")).toBe(0);
    expect(touching("2024-05-15T11:00Z", "2024-05-15T12:00Z", true)).toBe(1);
    // NOTE: Starts at 09:00, the range ends at 09:00.
    expect(touching("2024-05-15T08:00Z", "2024-05-15T09:00Z")).toBe(0);
    expect(touching("2024-05-15T08:00Z", "2024-05-15T09:00Z", true)).toBe(1);

    for (const [from, to] of [
      ["2024-05-15T08:00Z", "2024-05-15T09:30Z"],
      ["2024-05-15T10:59Z", "2024-05-15T11:00Z"],
      ["2024-05-15T11:00Z", "2024-05-15T11:01Z"],
      ["2024-05-15T09:30Z", "2024-05-16T09:30Z"],
    ] as const) {
      const wanted = rule
        .intervals("2024-05-14", "2024-05-18")
        .filter((item) => item.overlaps(range(from, to)));

      expect(text(rule.intervals(range(from, to)))).toEqual(text(wanted));
    }
  });

  it("should list a zero-length duration once, inside the range", () => {
    const point = rule.with({ duration: 0 });

    expect(point.intervals("2024-05-15T08:00Z", "2024-05-15T10:00Z")).toHaveLength(1);
    expect(point.intervals("2024-05-15T09:00Z", "2024-05-15T10:00Z")).toHaveLength(0);
    expect(point.intervals("2024-05-15T09:00Z", "2024-05-15T10:00Z", true)).toHaveLength(1);
  });

  it("should stop at `maximumOccurrences`", () => {
    const capped = rule.with({ maximumOccurrences: 2 });

    expect(capped.intervals("2024-05-15", "2025-05-15")).toHaveLength(2);
  });

  it("should keep the zone and locale of the rule", () => {
    const tokyo = rule.tz("Asia/Tokyo").locale("fr");
    const [first] = tokyo.intervals("2024-05-15", "2024-05-16");

    expect(first!.tz()).toBe("Asia/Tokyo");
    expect(first!.locale()).toBe("fr");
    expect(first!.start.format("HH")).toBe("18");
  });
});

// NOTE: Options that are never the same twice: 4 * 4 * 3 * 6 * 3 * 3 * 3 combinations.
const options = (index: number): Intl.DateTimeFormatOptions => {
  const pick = <T>(values: T[]) => {
    const choice = values[index % values.length]!;
    index = Math.floor(index / values.length);
    return choice;
  };

  return {
    era: pick([undefined, "long", "short", "narrow"]),
    weekday: pick([undefined, "long", "short", "narrow"]),
    year: pick(["numeric", "2-digit", undefined]),
    month: pick(["numeric", "2-digit", "long", "short", "narrow", undefined]),
    day: pick(["numeric", "2-digit", undefined]),
    hour: pick([undefined, "numeric", "2-digit"]),
    minute: pick([undefined, "numeric", "2-digit"]),
  };
};

describe("interval surviving mutants", () => {
  it("should end a zero duration at the start itself", () => {
    const start = yuga("2024-05-15T10:00:00Z");

    for (const duration of [0, {}, { hours: 0 }, "PT0S"]) {
      const value = yuga.interval({ start, duration: <never>duration });

      expect(value.end).toBe(value.start);
    }
  });

  it("should end hours as time across a DST gap, with a fraction of an hour", () => {
    // NOTE: Luxon's `plus`: the hours are time, a DST gap on the way doesn't shorten them.
    for (const amount of [3, 2.5, -1.25]) {
      expect(
        +yuga.interval({
          start: yuga.tz("2024-03-10T00:00", "America/New_York"),
          duration: { hours: amount },
        }).end
      ).toBe(
        +DateTime.fromISO("2024-03-10T00:00", { zone: "America/New_York" }).plus({ hours: amount })
      );
    }
  });

  describe("ends with a missing part", () => {
    it("should be the start's date for an end of a `T` alone", () => {
      useSystemZone("America/New_York");

      expect(String(yuga.interval("2024-05-15T10:00:00Z/17T"))).toBe(
        "2024-05-15T10:00:00.000Z/2024-05-17T04:00:00.000Z"
      );
    });

    // NOTE: Temporal rejects an offset the time zone doesn't have at that time, the same as here.
    it("should keep the annotation of the end, whose offset must fit", () => {
      expect(() => Temporal.ZonedDateTime.from("2024-05-17T12:00+02:00[Japan]")).toThrow(
        RangeError
      );
      expect(() => Temporal.ZonedDateTime.from("2024-05-17T12:00+09:00[Japan]")).not.toThrow();
      expect(yuga.interval("2024-05-15T10:00:00+02:00/17T12:00[Japan]").isValid()).toBe(false);
      expect(String(yuga.interval("2024-05-15T10:00:00+09:00/17T12:00[Japan]"))).toBe(
        "2024-05-15T01:00:00.000Z/2024-05-17T03:00:00.000Z"
      );
    });

    it("should not read an annotation alone as a time", () => {
      expect(yuga.interval("2024-05-15T10:00[Japan]/17T[Japan]").isValid()).toBe(false);
      expect(yuga.interval("2024-05-15T10:00:00+09:00/17T[Japan]").isValid()).toBe(false);
    });
  });

  describe("divideEqually", () => {
    it("should have none past the most parts", () => {
      const value = yuga.interval("2024-05-15", "2025-05-17");

      expect(value.divideEqually(1e5 + 1)).toEqual([]);
      expect(value.divideEqually(1e5)).toHaveLength(1e5);
    });
  });

  describe("xor", () => {
    // NOTE: Few moments, so many ends fall on the same one. Empty intervals cover nothing, invalid
    // ones are left out: the same as Luxon's `xor` of the others.
    const part = fc.record({
      start: fc.integer({ min: 0, max: 8 }),
      length: fc.integer({ min: 0, max: 4 }),
      invalid: fc.boolean(),
    });

    test.prop([fc.array(part, { maxLength: 8 })], { numRuns: 500 })(
      "should be Luxon's of the others",
      (parts) => {
        const list = parts.map(({ start, length, invalid }) =>
          invalid ? yuga.interval("nope") : between(start, start + length)
        );
        const others = parts
          .filter(({ length, invalid }) => length > 0 && !invalid)
          .map(({ start, length }) =>
            Interval.fromDateTimes(DateTime.fromMillis(start), DateTime.fromMillis(start + length))
          );

        expect(endsOf(yuga.interval.xor(list))).toEqual(endsOf(Interval.xor(others)));
      }
    );

    it("should leave out an invalid interval between others", () => {
      const a = between(0, 10);
      const b = between(3, 6);

      for (const list of [
        [a, yuga.interval("nope"), b],
        [yuga.interval("nope"), a, b],
        [a, b, yuga.interval("nope")],
        [b, yuga.interval("nope"), a],
      ]) {
        expect(endsOf(yuga.interval.xor(list))).toEqual([
          [0, 3],
          [6, 10],
        ]);
      }
    });
  });

  describe("intervals of a rule", () => {
    const rule = yuga.recurrence(
      { frequency: "daily", duration: "PT2H", start: "2024-05-15 09:00Z" },
      "2024-05-15 09:00Z"
    );

    it("should list the occurrence that spans a range of one moment", () => {
      expect(text(rule.intervals("2024-05-16T10:00Z", "2024-05-16T10:00Z"))).toEqual([
        "2024-05-16T09:00:00.000Z/2024-05-16T11:00:00.000Z",
      ]);
      expect(rule.intervals("2024-05-16T12:00Z", "2024-05-16T12:00Z")).toEqual([]);
    });
  });

  describe("formatRange formatters", () => {
    const start = "2024-05-15T10:00:00Z";
    const end = "2024-05-17T10:00:00Z";
    const span = yuga.interval(`${start}/${end}`);

    // NOTE: What `Intl` writes for the same range, with nothing shared between calls.
    const oracle = (
      locale: string,
      timeZone: string,
      calendar: string | undefined,
      spec: Intl.DateTimeFormatOptions = { dateStyle: "medium" }
    ) =>
      new Intl.DateTimeFormat(locale, { ...spec, timeZone, calendar }).formatRange(
        new Date(start),
        new Date(end)
      );

    it("should format each call by its own options when options alternate", () => {
      const a: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", era: "short" };
      const b: Intl.DateTimeFormatOptions = { month: "short", day: "2-digit", weekday: "long" };

      for (const spec of [a, b, a, b, { ...a }, { ...b }]) {
        expect(span.tz("UTC").formatRange(spec)).toBe(oracle("en", "UTC", undefined, spec));
      }
    });

    it("should format each call by its own locale, chronology and time zone when they alternate", () => {
      const cases = [
        ["fr", "Asia/Tokyo", undefined],
        ["de", "Asia/Tokyo", undefined],
        ["fr", "Europe/Paris", undefined],
        ["fr", "Asia/Tokyo", "hebrew"],
        ["fr", "Asia/Tokyo", "persian"],
      ] as const;

      for (const [locale, timeZone, calendar] of [...cases, ...cases]) {
        const first = calendar ? yuga(start).chronology(calendar) : yuga(start);
        const v = yuga.interval(first, yuga(end)).tz(timeZone).locale(locale);

        expect(v.formatRange()).toBe(oracle(locale, timeZone, calendar));
      }
    });

    it("should format the same after more distinct options than any cache could hold", () => {
      const v = span.tz("UTC");
      const early = [0, 1, 2, 3];
      const write = (index: number) => v.formatRange(options(index));

      for (const index of early)
        expect(write(index)).toBe(oracle("en", "UTC", undefined, options(index)));

      for (let index = 4; index < 1100; index++) write(index);

      for (const index of [...early, 1099, 600])
        expect(write(index)).toBe(oracle("en", "UTC", undefined, options(index)));
    });
  });
});

describe("An all-day rule on a day whose midnight is skipped", () => {
  it("should end the window at the start of the next day, as Temporal does", () => {
    const zone = "America/Sao_Paulo";
    const rule = yuga.recurrence(
      { frequency: "daily", allDay: true, count: 6, except: ["2018-11-05"] },
      yuga.tz("2018-11-01", zone)
    );
    const midnight = Temporal.PlainDate.from("2018-11-04").toZonedDateTime(zone);
    const [first] = rule.intervals("2018-11-04T03:00Z", "2018-11-05T00:00Z");

    expect(first!.start.valueOf()).toBe(midnight.epochMilliseconds);
    expect(first!.end.valueOf()).toBe(midnight.add({ days: 1 }).startOfDay().epochMilliseconds);
    expect(first!.end.valueOf()).toBe(1541383200000);
  });
});

describe("interval isolation between factories", () => {
  it("adds intervals to the rules of its own factory only", () => {
    const earlier = core.with(recurrence);
    const installed = earlier.with(interval);
    const later = core.with(recurrence);

    expect(typeof installed.recurrence("FREQ=DAILY").intervals).toBe("function");
    expect("intervals" in earlier.recurrence("FREQ=DAILY")).toBe(false);
    expect("intervals" in later.recurrence("FREQ=DAILY")).toBe(false);
    expect("intervals" in core.with(recurrence).recurrence("FREQ=DAILY")).toBe(false);
    expect("interval" in earlier).toBe(false);
  });
});

describe("interval with instances of another factory", () => {
  const first = core.with(interval);
  const second = core.with(interval);
  const own = first().constructor;
  const other = second().constructor;

  it("stores instances of the factory it is made by", () => {
    const start = second("2024-05-01T10:00Z");
    const end = first("2024-05-03T10:00Z");
    const result = first.interval(start, end);

    expect(result.start.toISOString()).toBe("2024-05-01T10:00:00.000Z");
    expect(result.start.constructor).toBe(own);
    expect(result.end.constructor).toBe(own);
    expect(first.interval(end, start).end.constructor).toBe(own);
    expect(first.interval({ start, duration: "P1D" }).end.constructor).toBe(own);
    expect(first.interval({ end: start, duration: "P1D" }).start.constructor).toBe(own);
    expect(start.constructor).toBe(other);
    expect(core().constructor).not.toBe(own);
  });

  it("moves an interval of another factory into the factory", () => {
    const foreign = second.interval(second("2024-05-01T10:00Z"), second("2024-05-03T10:00Z"));
    const moved = first.interval(foreign);

    expect(moved.start.toISOString()).toBe("2024-05-01T10:00:00.000Z");
    expect(moved.end.toISOString()).toBe("2024-05-03T10:00:00.000Z");
    expect(moved.start.constructor).toBe(own);
    expect(moved.end.constructor).toBe(own);
    expect(foreign.start.constructor).toBe(other);
    expect(foreign.end.constructor).toBe(other);
  });

  it("returns the instances of the factory of the interval from the intervals of another", () => {
    const mine = first.interval(first("2024-05-01T10:00Z"), first("2024-05-03T10:00Z"));
    const theirs = second.interval(second("2024-05-02T10:00Z"), second("2024-05-05T10:00Z"));
    const results = [
      mine.intersection(theirs)!,
      mine.union(theirs)!,
      ...first.interval.merge([mine, theirs]),
    ];

    expect(results.map((item) => [item.start.toISOString(), item.end.toISOString()])).toEqual([
      ["2024-05-02T10:00:00.000Z", "2024-05-03T10:00:00.000Z"],
      ["2024-05-01T10:00:00.000Z", "2024-05-05T10:00:00.000Z"],
      ["2024-05-01T10:00:00.000Z", "2024-05-05T10:00:00.000Z"],
    ]);
    expect(results.every((item) => item.start.constructor === own)).toBe(true);
    expect(results.every((item) => item.end.constructor === own)).toBe(true);
    expect(theirs.start.constructor).toBe(other);
    expect(mine.overlaps(theirs)).toBe(true);
  });
});
