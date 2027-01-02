import { yuga as olderCore } from "@/index.js";
import { interval as olderInterval } from "@/addons/interval/index.js";
import { utcOffsetOf, inOlder, parentPack, isNode } from "./helpers.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
// cspell:ignore mai juin toukokuu toukokuuta keskiviikko perjantai
import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { iso as isoExtension } from "@/addons/iso/index.js";
import { Yuga, yuga as core, type yuga as yugaType } from "@/index.js";
import { interval } from "@/addons/interval/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import dateWriter from "@/shared/date-writer.js";
import { rangeWriter } from "@/shared/range-writer.js";
import { plain } from "@/addons/plain/index.js";
import { rfc2822 } from "@/addons/rfc2822/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { DateTime, Duration, Interval } from "luxon";
import { Temporal as Oracle } from "temporal-polyfill/implementation";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { zones } from "./arbitraries.js";
import { checkRatio, inspect, packed, useSystemZone } from "./helpers.js";
import { read as asValid, valid as typedFactory } from "../shared/valid.js";

// NOTE: The date packs by tag, what `yugajs/locale/date/<tag>` exports.
const rangeLoaders = Object.fromEntries(
  Object.entries(import.meta.glob<{ default: object }>("../../src/locale/date/*.ts")).map(
    ([path, load]) => [/([^/]+)\.ts$/.exec(path)![1]!, load]
  )
) as Record<string, () => Promise<{ default: yugaType.DatePack }>>;

const yuga = typedFactory(
  core.with(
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
  )
);

// NOTE: A unit only an addon knows, the decade of the year, by `startOf`, `endOf` and `diff`.
const decade = (value: yugaType.Yuga) => Math.floor(value.year / 10);
// NOTE: `startOf`, `endOf` and `diff` are the addons', on the factory's own class.
const diffProto = <Record<string, Function>>Object.getPrototypeOf(yuga());
const original = {
  startOf: diffProto["startOf"]!,
  endOf: diffProto["endOf"]!,
  diff: diffProto["diff"]!,
};

diffProto["startOf"] = function (this: yugaType.Yuga<"bounds" | "setters">, unit: string) {
  return unit === "decade"
    ? asValid(this.set("year", decade(this) * 10)).startOf("year")
    : original.startOf.call(this, unit);
};
diffProto["endOf"] = function (this: yugaType.Yuga<"bounds" | "setters">, unit: string) {
  return unit === "decade"
    ? asValid(this.set("year", decade(this) * 10 + 9)).endOf("year")
    : original.endOf.call(this, unit);
};
diffProto["diff"] = function (
  this: yugaType.Yuga,
  that: yugaType.Yuga,
  unit: string,
  ...rest: boolean[]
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
const luxon = (value: YugaInterval, zone = value.timeZoneId) =>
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

// NOTE: A pack's `t` is `F` and a digit for each index of the options' shape: the digit `digit` at
// `index` (a date's is its calendar times 124 plus a month's `M3d` 7, a time's 496 plus its fields).
const only = (fallback: number, index: number, digit: number) =>
  `${fallback}${"0".repeat(index)}${digit}`;

describe("Creating", () => {
  it("should take two parsables, in the start's time zone and locale", () => {
    const start = yuga.tz("2024-05-15 10:00", "Asia/Tokyo").locale("fr");
    const value = yuga.interval(start, "2024-05-15T12:00:00Z");

    expect(value.start).toBe(start);
    expect(value.end.timeZoneId).toBe("Asia/Tokyo");
    expect(value.end.localeName).toBe("fr");
    expect(value.toISOString()).toBe("2024-05-15T01:00:00.000Z/2024-05-15T12:00:00.000Z");
    expect(yuga.interval(new Date(0), 1000).length).toBe(1000);
    // NOTE: The same instance when it's already in the start's time zone and locale.
    const end = yuga("2024-05-16");

    expect(yuga.interval("2024-05-15", end).end).toBe(end);
  });

  it("should read the fractions of the ends as fractions of a second", () => {
    const value = yuga.interval("2024-05-15T10:00:00.5/2024-05-15T11:00:00.12");

    expect([value.start.millisecond, value.end.millisecond]).toEqual([500, 120]);
  });

  it("should take an end of now when only one parsable is given", () => {
    // NOTE: Not in the types, a single string is an ISO 8601 interval.
    const value = yuga.interval(<never>new Date(+yuga() - hour));

    expect(value.end.diff(value.start, "minute")).toBe(60);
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
    expect(yuga.interval({ start, duration: 5e9 }).length).toBe(5e9);
  });

  it("should round-trip its duration", () => {
    const value = yuga.interval("2024-01-31T00:00Z/2024-03-02T00:00Z");

    expect(yuga.interval({ start: value.start, duration: value.duration }).isSame(value)).toBe(
      true
    );
    expect(yuga.interval({ duration: value.duration, end: value.end }).isSame(value)).toBe(true);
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
    expect(+value.end).toBe(+asValid(start.add(yuga.duration(parts))));
    expect(+yuga.interval({ duration: parts, end: value.end }).start).toBe(
      +asValid(value.end.subtract(yuga.duration(parts)))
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
    expect(yuga.interval("2024-05-15", "2024-05-16").duration.asHours()).toBe(24);
    expect(yuga.duration({ hours: 1 }).asMinutes()).toBe(60);
  });
});

describe("Reading", () => {
  it("should be valid when empty (the original addon isn't)", () => {
    const empty = yuga.interval("2024-05-15", "2024-05-15");

    expect(empty.isValid()).toBe(true);
    expect(empty.isEmpty()).toBe(true);
    expect(empty.length).toBe(0);
    expect(yuga.interval("2024-05-15", "2024-05-16").isEmpty()).toBe(false);
  });

  it("should count the units it touches", () => {
    // NOTE: The end isn't in the interval, it doesn't touch February (the issue's example said 2).
    expect(yuga.interval("2024-01-31", "2024-02-01").count("month")).toBe(1);
    expect(yuga.interval("2024-01-31T10:00/2024-02-02T10:00").count("d")).toBe(3);
    expect(yuga.interval("2024-01-31T10:00/2024-02-02T10:00").count("Days")).toBe(3);
    expect(yuga.interval("2024-01-31/2024-07-01").count("quarter")).toBe(2);
    // NOTE: An addon's units are `diff`'s (decades), unknown ones `NaN`.
    expect(yuga.interval("2019-12-31/2020-01-02").count(<never>"decade")).toBe(2);
    expect(yuga.interval("2020-01-31/2024-07-01").count(<never>"decade")).toBe(1);
    expect(yuga.interval("2024-01-31/2024-07-01").count(<never>"bogus")).toBeNaN();
    expect(yuga.interval("2024-05-13", "2024-05-20").count("isoWeeks")).toBe(1);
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
    expect(chatham(fall).end.diff(chatham(fall).start, "hour")).toBe(2174);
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

  it("should count the hours of an interval in another calendar as in the ISO one", () => {
    const calendars = typedFactory(core.with(interval, chronology));
    const at = (epoch: number) =>
      calendars.tz(epoch, "Pacific/Chatham").chronology("islamic-civil");

    // NOTE: Temporal's wall hours with their offsets, a month of this calendar isn't an ISO one.
    expect(calendars.interval(at(2856669300000), at(2866241700000)).count("hour")).toBe(2660);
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
        expect(value.end.diff(value.start, mine, true)).toBeCloseTo(theirs.length(unit), 9);
      }
    }
  );

  it("should be NaN when invalid", () => {
    const value = yuga.interval("2024-05-16", "2024-05-15");

    expect(value.length).toBeNaN();
    expect(value.duration.asMilliseconds()).toBeNaN();
  });

  it("should give a duration that is valid, an invalid one when the interval is (#495)", () => {
    const valid = yuga.interval("2024-05-15", "2024-05-16");
    const invalid = yuga.interval("2024-05-16", "2024-05-15");

    expect(valid.duration.isValid()).toBe(true);
    expect(invalid.duration.isValid()).toBe(false);
    expect(invalid.duration.toISOString()).toBe("Invalid Duration");
    expect(invalid.duration.toJSON()).toBeNull();
    expect(asValid(invalid.start.add(invalid.duration)).isValid()).toBe(false);
  });

  it("should be a property, a rule's duration takes a date and is a method (#495)", () => {
    const rule = yuga.recurrence({ frequency: "day", duration: "PT1H" }, "2024-05-15");

    expect(typeof yuga.interval("2024-05-15", "2024-05-16").duration).toBe("object");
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
    const f = typedFactory(core.with(interval));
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

    // NOTE: An empty interval shares no time, Luxon's overlaps one that holds it.
    expect(value.overlaps(other)).toBe(
      theirs.overlaps(theirOther) && !theirs.isEmpty() && !theirOther.isEmpty()
    );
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

  it("should share no time with an empty interval, in either order", () => {
    const value = yuga.interval("2024-05-15", "2024-05-20");
    const inside = yuga.interval("2024-05-17T12:00", "2024-05-17T12:00");
    const midnight = yuga.interval("2024-05-17", "2024-05-17");
    const pairs = [
      [value, inside],
      [inside, value],
      [inside, inside],
      [inside, yuga.interval("2024-05-17T12:00", "2024-05-17T12:00")],
    ] as const;

    expect(pairs.map(([a, b]) => [a.overlaps(b), a.intersection(b)])).toEqual(
      pairs.map(() => [false, null])
    );
    // NOTE: With a unit, the units count: noon touches its day, the midnight touches none.
    expect([
      value.overlaps(inside, "day"),
      inside.overlaps(value, "day"),
      value.overlaps(midnight, "day"),
      midnight.overlaps(value, "day"),
    ]).toEqual([true, true, false, false]);
    // NOTE: The rest still sees where it is.
    expect([value.engulfs(inside), value.abuts(inside), value.union(inside).isSame(value)]).toEqual(
      [true, false, true]
    );
    expect(value.difference(inside).map(String)).toEqual([String(value)]);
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

    expect(tokyo.union(other).timeZoneId).toBe("Asia/Tokyo");
    expect(tokyo.intersection(other)!.localeName).toBe("fr");
    expect(yuga.interval.merge([other, tokyo])[0]!.timeZoneId).toBe("Asia/Tokyo");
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
    expect(value.splitBy(0.5, "day").map((part) => part.end.diff(part.start, "hour"))).toEqual([
      12, 12, 12, 12,
    ]);
    expect(value.splitBy(1.5, "day").map((part) => part.end.diff(part.start, "hour"))).toEqual([
      36, 12,
    ]);
    expect(value.splitBy(1, "day")).toHaveLength(2);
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
      expect(parts.map((part) => part.end.diff(part.start, "hour"))).toEqual([24, 24, 24, 24, 24]);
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

  it("should leave out an undefined part of a step", () => {
    const value = yuga.interval("2024-05-15", "2024-05-19");
    const step = yuga.duration({ days: 2, hours: undefined });

    expect(endsOf(value.splitBy({ days: 2, hours: undefined }))).toEqual(
      endsOf(value.splitBy({ days: 2 }))
    );
    expect(endsOf(value.splitBy(step))).toEqual(endsOf(value.splitBy({ days: 2 })));
    expect([...value.iterate({ weeks: undefined, days: 2 })]).toHaveLength(2);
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

    expect(utcOffsetOf(winter)).toBe(utcOffsetOf(summer) - 60);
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

describe("count of quarters in years of 13 months", () => {
  // NOTE: Four a year, the fourth has four months (13 months are not 4 quarters and a third).
  it("should count four in each year", () => {
    const start = yuga.utc("2026-09-12").chronology("ethiopic").startOf("year");

    expect(yuga.interval(start, start.add(1, "year")).count("quarter")).toBe(4);
    expect(yuga.interval(start, start.add(3, "year")).count("quarter")).toBe(12);
    expect(yuga.interval(start.set("month", 13), start.add(1, "year")).count("quarter")).toBe(1);
    expect(
      yuga.interval(start.set("month", 13), start.add(1, "year").add(1)).count("quarter")
    ).toBe(2);
  });
});

describe("Changing", () => {
  const value = yuga.interval("2024-05-15T10:00", "2024-05-15T12:00");

  it("should change an end", () => {
    expect(
      asValid(value.withStart("2024-05-15T11:00")).end.diff(
        asValid(value.withStart("2024-05-15T11:00")).start,
        "hour"
      )
    ).toBe(1);
    expect(
      asValid(value.withStart((start) => start.subtract(1, "hour"))).end.diff(
        asValid(value.withStart((start) => start.subtract(1, "hour"))).start,
        "hour"
      )
    ).toBe(3);
    expect(
      asValid(value.withEnd("2024-05-15T11:00")).end.diff(
        asValid(value.withEnd("2024-05-15T11:00")).start,
        "hour"
      )
    ).toBe(1);
    expect(
      asValid(value.withEnd((end) => end.add(1, "day"))).end.diff(
        asValid(value.withEnd((end) => end.add(1, "day"))).start,
        "hour"
      )
    ).toBe(26);
    expect(value.withEnd("2024-05-15T09:00").isValid()).toBe(false);
  });

  it("should be frozen", () => {
    expect(Object.isFrozen(value)).toBe(true);
    expect(() => {
      Object.assign(value, { start: null });
    }).toThrow(TypeError);
  });

  it("should take any parsable as a new end, now when undefined", () => {
    expect(asValid(value.withEnd(undefined)).end.isAfter("2026-01-01")).toBe(true);
    expect(value.withStart(undefined).isValid()).toBe(false);
  });

  it("should change the time zone and locale", () => {
    // NOTE: From and back to the system's time zone, New York.
    useSystemZone("America/New_York");

    const local = yuga.interval("2024-05-15T10:00", "2024-05-15T12:00");

    expect(local.timeZoneId).toBe("America/New_York");
    expect(local.tz("Asia/Tokyo").format("HH:mm")).toBe("23:00 – 01:00");
    expect(asValid(local.tz("Asia/Tokyo", true)).format("HH:mm")).toBe("10:00 – 12:00");
    expect(local.utc().format("HH:mm")).toBe("14:00 – 16:00");
    expect(asValid(local.utc(true)).toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z"
    );
    expect(local.utc().local().format("HH:mm")).toBe("10:00 – 12:00");
    expect(asValid(local.utc().local(true)).format("HH:mm")).toBe("14:00 – 16:00");
    expect(local.localeName).toBe("en");
    expect(local.locale("fr").format("dddd")).toBe("mercredi – mercredi");
    expect(local.locale("fr").end.localeName).toBe("fr");
  });
});

/**
 * `Intl`'s thin and narrow no-break spaces as plain ones.
 */
const spaces = (text: string) => text.replaceAll(/[\u2009\u202f\u00a0]/g, " ");

type Pack = NonNullable<NonNullable<Parameters<typeof yuga.define>[0]["locales"]>[string]>;

/**
 * Registers a pack over the locale `${tag}-x-range` (formatted as `tag`, the locales the other
 * tests use stay the engine's own), and returns its name.
 */
const registerPack = (pack: Pack, tag = "en") => {
  yuga.define({ locales: { [`${tag}-x-range`]: { write: dateWriter, ...pack } } });

  return `${tag}-x-range`;
};
/**
 * Registers the date pack, the ranges of the same two instants in the same options, the text of
 * CLDR in every engine with the pack of the language: the patterns of a pack write the fields in
 * the engine's own names and digits (Safari's data differs from CLDR's in 85 of the 193 locales
 * measured, older WebKit's in more).
 */
const withPack = (range: Record<string, string>, tag = "en") => registerPack({ range }, tag);

describe("Date packs", () => {
  // NOTE: Every engine writes the same range here (Node.js, Chromium, Firefox and WebKit), from CLDR
  // 48 with the thin spaces plain. The locales are only loaded with a pack in this describe, so the
  // others are the engine's own: `load` merges the pack over the locale of the tag and its language.
  const pairs: Record<string, [string, string]> = {
    sameDayPm: ["2024-05-15T14:05:00Z", "2024-05-15T16:30:00Z"],
    sameDayAm: ["2024-05-15T09:05:00Z", "2024-05-15T11:30:00Z"],
    sameDayAmPm: ["2024-05-15T09:05:00Z", "2024-05-15T14:30:00Z"],
    sameMonth: ["2024-05-15T10:00:00Z", "2024-05-17T12:00:00Z"],
    sameYear: ["2024-05-15T10:00:00Z", "2024-08-03T12:00:00Z"],
    diffYear: ["2024-12-30T10:00:00Z", "2025-01-02T12:00:00Z"],
    nextYearSameMonth: ["2024-12-30T10:00:00Z", "2025-12-02T12:00:00Z"],
    sameMinute: ["2024-05-15T10:00:05Z", "2024-05-15T10:00:40Z"],
    day: ["2024-05-15T09:00:00Z", "2024-05-15T17:30:00Z"],
    days: ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
    months: ["2024-05-15T09:00:00Z", "2024-06-02T21:30:00Z"],
    years: ["2024-12-30T09:00:00Z", "2025-01-02T21:30:00Z"],
    amPm: ["2024-05-15T10:15:00Z", "2024-05-15T13:45:00Z"],
  };
  const styles: Record<string, Intl.DateTimeFormatOptions | undefined> = {
    default: undefined,
    "d-full": { dateStyle: "full" },
    "d-long": { dateStyle: "long" },
    "d-short": { dateStyle: "short" },
    "t-short": { timeStyle: "short" },
    "t-medium": { timeStyle: "medium" },
    "t-long": { timeStyle: "long" },
    "dt-full-long": { dateStyle: "full", timeStyle: "long" },
    "dt-medium-full": { dateStyle: "medium", timeStyle: "full" },
    "dt-full-short": { dateStyle: "full", timeStyle: "short" },
    "dt-full-medium": { dateStyle: "full", timeStyle: "medium" },
    "dt-long-short": { dateStyle: "long", timeStyle: "short" },
    "dt-long-medium": { dateStyle: "long", timeStyle: "medium" },
    "dt-medium-short": { dateStyle: "medium", timeStyle: "short" },
    "dt-medium-medium": { dateStyle: "medium", timeStyle: "medium" },
    "dt-short-short": { dateStyle: "short", timeStyle: "short" },
    "dt-short-medium": { dateStyle: "short", timeStyle: "medium" },
    ymdL: { year: "numeric", month: "long", day: "numeric" },
    hm: { hour: "numeric", minute: "2-digit" },
    mdy: {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    },
    "hm-numeric": { hour: "numeric", minute: "numeric" },
    "hm-24": { hour: "2-digit", minute: "2-digit", hour12: false },
    "md-short": { month: "short", day: "numeric" },
    "ym-long": { year: "numeric", month: "long" },
    wmd: { weekday: "long", month: "long", day: "numeric" },
    numeric: { year: "numeric", month: "numeric", day: "numeric" },
  };
  // NOTE: The pack is registered over a locale of its own (`de-x-range`, formatted as `de`), the
  // locales the other tests use stay the engine's own.
  const written = async (tag: string, style: string, pair: string) => {
    const [start, end] = pairs[pair]!;
    const pack = (await rangeLoaders[tag]!()).default;
    const name = registerPack(pack, tag);

    return yuga.interval(yuga.utc(start), yuga.utc(end)).locale(name).formatRange(styles[style]);
  };
  const own = (tag: string, pair: string, options: Intl.DateTimeFormatOptions, range = {}) => {
    const [start, end] = pairs[pair]!;

    return yuga
      .interval(yuga.utc(start), yuga.utc(end))
      .locale(withPack(range, tag))
      .formatRange(options);
  };

  // cspell:disable
  // prettier-ignore
  const cases: [tag: string, style: string, pair: string, text: string][] = [
    ["ar", "dt-full-long", "sameDayAm", "الأربعاء، 15 مايو 2024، 9:05:00 ص UTC – 11:30:00 ص UTC"],
    ["ar", "dt-full-long", "sameMinute", "الأربعاء، 15 مايو 2024، 10:00:05 ص UTC – 10:00:40 ص UTC"],
    ["ar", "t-long", "sameDayAm", "9:05:00 ص UTC – 11:30:00 ص UTC"],
    ["ar", "t-long", "sameMinute", "10:00:05 ص UTC – 10:00:40 ص UTC"],
    ["ar", "dt-medium-full", "sameDayAm", "15‏/5‏/2024، 9:05:00 ص UTC – 11:30:00 ص UTC"],
    ["ar", "dt-medium-full", "sameMinute", "15‏/5‏/2024، 10:00:05 ص UTC – 10:00:40 ص UTC"],
    ["bg", "dt-full-long", "sameDayAm", "сряда, 15 май 2024 г., 9:05:00 ч. UTC – 11:30:00 ч. UTC"],
    ["bg", "dt-full-long", "sameMinute", "сряда, 15 май 2024 г., 10:00:05 ч. UTC – 10:00:40 ч. UTC"],
    ["bg", "t-long", "sameDayAm", "9:05:00 ч. UTC – 11:30:00 ч. UTC"],
    ["bg", "t-long", "sameMinute", "10:00:05 ч. UTC – 10:00:40 ч. UTC"],
    ["bg", "dt-medium-full", "sameDayAm", "15.05.2024 г., 9:05:00 ч. UTC – 11:30:00 ч. UTC"],
    ["bg", "dt-medium-full", "sameMinute", "15.05.2024 г., 10:00:05 ч. UTC – 10:00:40 ч. UTC"],
    ["de", "dt-full-long", "sameDayAm", "Mittwoch, 15. Mai 2024, 09:05:00 UTC – 11:30:00 UTC"],
    ["de", "dt-full-long", "sameMinute", "Mittwoch, 15. Mai 2024, 10:00:05 UTC – 10:00:40 UTC"],
    ["de", "t-long", "sameDayAm", "09:05:00 UTC – 11:30:00 UTC"],
    ["de", "t-long", "sameMinute", "10:00:05 UTC – 10:00:40 UTC"],
    ["de", "dt-medium-full", "sameDayAm", "15.5.2024, 09:05:00 UTC – 11:30:00 UTC"],
    ["de", "dt-medium-full", "sameMinute", "15.5.2024, 10:00:05 UTC – 10:00:40 UTC"],
    ["ak", "default", "sameDayPm", "15, Kɔtɔnimma, 2024"],
    ["ak", "d-full", "sameDayAm", "Wuk, 15, Kɔtɔnimma, 2024"],
    ["ak", "d-long", "sameDayAmPm", "15, Kɔtɔnimma, 2024"],
    ["am", "d-full", "sameDayPm", "ረቡዕ 15 ሜይ 2024"],
    ["am", "dt-full-short", "sameDayAm", "ረቡዕ 15 ሜይ 2024 9:05 – 11:30 ጥዋት"],
    ["am", "dt-full-medium", "sameDayAmPm", "ረቡዕ 15 ሜይ 2024 9:05:00 ጥዋት – 2:30:00 ከሰዓት"],
    ["ar", "default", "sameDayPm", "15‏/05‏/2024"],
    ["ar", "d-full", "sameDayAm", "الأربعاء، 15 مايو 2024"],
    ["ar", "d-long", "sameDayAmPm", "15 مايو 2024"],
    ["ar-AE", "d-full", "sameDayPm", "الأربعاء، 15 مايو 2024"],
    ["ar-AE", "d-long", "sameDayAm", "15 مايو 2024"],
    ["ar-AE", "dt-full-short", "sameDayAmPm", "الأربعاء، 15 مايو 2024، 9:05 ص – 2:30 م"],
    ["ar-DZ", "d-full", "sameDayPm", "الأربعاء، 15 ماي 2024"],
    ["ar-DZ", "d-long", "sameDayAm", "15 ماي 2024"],
    ["ar-DZ", "dt-full-short", "sameDayAmPm", "الأربعاء، 15 ماي 2024، 9:05 ص – 2:30 م"],
    ["ar-EG", "d-full", "sameDayPm", "الأربعاء، ١٥ مايو ٢٠٢٤"],
    ["ar-EG", "d-long", "sameDayAm", "١٥ مايو ٢٠٢٤"],
    ["ar-EG", "dt-full-short", "sameDayAmPm", "الأربعاء، ١٥ مايو ٢٠٢٤، ٩:٠٥ ص – ٢:٣٠ م"],
    ["ar-IQ", "d-full", "sameDayPm", "الأربعاء، ١٥ أيار ٢٠٢٤"],
    ["ar-IQ", "d-long", "sameDayAm", "١٥ أيار ٢٠٢٤"],
    ["ar-IQ", "dt-full-short", "sameDayAmPm", "الأربعاء، ١٥ أيار ٢٠٢٤، ٩:٠٥ ص – ٢:٣٠ م"],
    ["ar-KW", "d-full", "sameDayPm", "الأربعاء، ١٥ مايو ٢٠٢٤"],
    ["ar-KW", "d-long", "sameDayAm", "١٥ مايو ٢٠٢٤"],
    ["ar-KW", "dt-full-short", "sameDayAmPm", "الأربعاء، ١٥ مايو ٢٠٢٤، ٩:٠٥ ص – ٢:٣٠ م"],
    ["ar-LY", "d-full", "sameDayPm", "الأربعاء، 15 مايو 2024"],
    ["ar-LY", "d-long", "sameDayAm", "15 مايو 2024"],
    ["ar-LY", "dt-full-short", "sameDayAmPm", "الأربعاء، 15 مايو 2024، 9:05 ص – 2:30 م"],
    ["ar-MA", "d-full", "diffYear", "الاثنين، 30 دجنبر 2024 – الخميس، 2 يناير 2025"],
    ["ar-MA", "d-long", "sameMonth", "15–17 ماي 2024"],
    ["ar-MA", "t-short", "sameYear", "15‏/5‏/2024، 10:00 – 3‏/8‏/2024، 12:00"],
    ["ar-PS", "d-full", "sameDayPm", "الأربعاء، ١٥ أيار ٢٠٢٤"],
    ["ar-PS", "d-long", "sameDayAm", "١٥ أيار ٢٠٢٤"],
    ["ar-PS", "dt-full-short", "sameDayAmPm", "الأربعاء، ١٥ أيار ٢٠٢٤، ٩:٠٥ ص – ٢:٣٠ م"],
    ["ar-SA", "default", "sameDayPm", "١٥‏/٠٥‏/٢٠٢٤"],
    ["ar-SA", "d-full", "sameDayAm", "الأربعاء، ١٥ مايو ٢٠٢٤"],
    ["ar-SA", "d-long", "sameDayAmPm", "١٥ مايو ٢٠٢٤"],
    ["ar-TN", "d-full", "sameDayPm", "الأربعاء، 15 ماي 2024"],
    ["ar-TN", "d-long", "sameDayAm", "15 ماي 2024"],
    ["ar-TN", "dt-full-short", "sameDayAmPm", "الأربعاء، 15 ماي 2024، 9:05 ص – 2:30 م"],
    ["bg", "t-short", "sameDayPm", "14:05 ч. – 16:30 ч."],
    ["bg", "t-medium", "sameDayAm", "9:05:00 – 11:30:00"],
    ["bg", "dt-full-short", "sameDayAmPm", "сряда, 15 май 2024 г., 9:05 ч. – 14:30 ч."],
    ["bn", "d-full", "diffYear", "সোমবার, ৩০ ডিসেম্বর, ২০২৪ – বৃহস্পতিবার, ২ জানুয়ারি, ২০২৫"],
    ["bn", "d-long", "diffYear", "৩০ ডিসেম্বর, ২০২৪ – ২ জানুয়ারি, ২০২৫"],
    ["bn", "dt-full-short", "diffYear", "সোমবার, ৩০ ডিসেম্বর, ২০২৪ এ ১০:০০ AM – বৃহস্পতিবার, ২ জানুয়ারি, ২০২৫ এ ১২:০০ PM"],
    ["ca", "default", "sameDayPm", "15 de maig 2024"],
    ["ca", "dt-full-short", "sameMonth", "dimecres, 15 de maig del 2024, a les 10:00 – divendres, 17 de maig del 2024, a les 12:00"],
    ["ca", "dt-full-medium", "sameYear", "dimecres, 15 de maig del 2024, a les 10:00:00 – dissabte, 3 d’agost del 2024, a les 12:00:00"],
    ["cs", "d-short", "sameDayPm", "15.05.24"],
    ["cs", "dt-short-short", "sameDayAm", "15. 05. 24 9:05–11:30"],
    ["cs", "dt-short-medium", "sameDayAmPm", "15. 5. 24 9:05:00 – 14:30:00"],
    ["da", "default", "sameYear", "15. maj–3. aug. 2024"],
    ["da", "d-full", "sameMonth", "onsdag 15.–fredag 17. maj 2024"],
    ["da", "d-long", "diffYear", "30. december 2024–2. januar 2025"],
    ["de", "t-short", "sameDayPm", "14:05–16:30 Uhr"],
    ["de", "dt-full-short", "sameDayAm", "Mittwoch, 15. Mai 2024, 09:05–11:30 Uhr"],
    ["de", "dt-long-short", "sameDayAmPm", "15. Mai 2024, 09:05–14:30 Uhr"],
    ["el", "t-short", "sameDayPm", "2:05–4:30 μ.μ."],
    ["el", "t-medium", "sameDayAm", "9:05:00 π.μ. - 11:30:00 π.μ."],
    ["el", "dt-full-short", "sameDayAmPm", "Τετάρτη 15 Μαΐου 2024, 9:05 π.μ. – 2:30 μ.μ."],
    ["en", "dt-medium-short", "sameMonth", "May 15, 2024, 10:00 AM – May 17, 2024, 12:00 PM"],
    ["en", "dt-medium-medium", "sameYear", "May 15, 2024, 10:00:00 AM – Aug 3, 2024, 12:00:00 PM"],
    ["en", "mdy", "diffYear", "Dec 30, 2024, 10:00 AM – Jan 2, 2025, 12:00 PM"],
    ["en-AU", "default", "sameMonth", "15–17 May 2024"],
    ["en-AU", "d-full", "sameDayPm", "Wednesday, 15 May 2024"],
    ["en-AU", "d-short", "sameDayAm", "15/5/24"],
    ["en-CA", "default", "sameMonth", "May 15–17, 2024"],
    ["en-CA", "d-full", "sameYear", "Wednesday, May 15–Saturday, August 3, 2024"],
    ["en-CA", "d-long", "diffYear", "December 30, 2024–January 2, 2025"],
    ["en-GB", "default", "sameMonth", "15 – 17 May 2024"],
    ["en-GB", "d-full", "sameDayPm", "Wednesday, 15 May 2024"],
    ["en-GB", "t-short", "sameDayAm", "09:05–11:30"],
    ["en-IE", "default", "sameMonth", "15–17 May 2024"],
    ["en-IE", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-IE", "dt-full-short", "sameDayAm", "Wednesday 15 May 2024, 09:05–11:30"],
    ["en-IL", "default", "sameMonth", "15–17 May 2024"],
    ["en-IL", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-IL", "dt-full-short", "sameDayAm", "Wednesday, 15 May 2024, 09:05–11:30"],
    ["en-IN", "default", "sameMonth", "15–17 May 2024"],
    ["en-IN", "d-full", "sameDayPm", "Wednesday, 15 May 2024"],
    ["en-IN", "t-short", "sameDayAm", "9:05 – 11:30 am"],
    ["en-NZ", "default", "sameMonth", "15–17 May 2024"],
    ["en-NZ", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-NZ", "t-medium", "sameDayAm", "9:05:00 am – 11:30:00 am"],
    ["en-SG", "default", "sameMonth", "15–17 May 2024"],
    ["en-SG", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-SG", "t-medium", "sameDayAm", "9:05:00 am – 11:30:00 am"],
    ["en-001", "default", "sameMonth", "15–17 May 2024"],
    ["en-001", "t-short", "sameDayPm", "2:05 – 4:30 pm"],
    ["en-001", "t-medium", "sameDayAm", "9:05:00 am – 11:30:00 am"],
    ["en-ZA", "default", "sameMonth", "15–17 May 2024"],
    ["en-ZA", "t-short", "sameDayPm", "14:05–16:30"],
    ["en-ZA", "dt-full-short", "sameDayAm", "Wednesday, 15 May 2024, 09:05–11:30"],
    ["es", "default", "sameMonth", "15–17 may 2024"],
    ["es", "t-short", "sameDayPm", "14:05–16:30"],
    ["es", "dt-full-short", "sameDayAm", "miércoles, 15 de mayo de 2024, 9:05–11:30"],
    ["es-BR", "default", "sameMonth", "15 – 17 de may de 2024"],
    ["es-419", "default", "sameMonth", "15 – 17 de may de 2024"],
    ["es-419", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-419", "dt-long-short", "sameYear", "15 de mayo de 2024 a las 10:00 a.m. – 3 de agosto de 2024 a las 12:00 p.m."],
    ["es-419", "dt-long-medium", "diffYear", "30 de diciembre de 2024 a las 10:00:00 a.m. – 2 de enero de 2025 a las 12:00:00 p.m."],
    ["es-AR", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-AR", "t-short", "sameDayPm", "2:05–4:30 p. m."],
    ["es-AR", "t-medium", "sameDayAm", "9:05:00 a. m. a el 11:30:00 a. m."],
    ["es-CL", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-CL", "t-short", "sameDayPm", "2:05–4:30 p. m."],
    ["es-CL", "t-medium", "sameDayAm", "9:05:00 a. m. a el 11:30:00 a. m."],
    ["es-DO", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-DO", "dt-long-short", "sameYear", "15 de mayo de 2024 a las 10:00 a. m. – 3 de agosto de 2024 a las 12:00 p. m."],
    ["es-DO", "dt-long-medium", "diffYear", "30 de diciembre de 2024 a las 10:00:00 a. m. – 2 de enero de 2025 a las 12:00:00 p. m."],
    ["es-MX", "default", "sameMonth", "15–17 de may de 2024"],
    ["es-MX", "t-short", "sameDayPm", "2:05–4:30 p.m."],
    ["es-MX", "t-medium", "sameDayAm", "9:05:00 a.m. – 11:30:00 a.m."],
    ["es-PE", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-PE", "dt-long-short", "sameYear", "15 de mayo de 2024 a las 10:00 a. m. – 3 de agosto de 2024 a las 12:00 p. m."],
    ["es-PE", "dt-long-medium", "diffYear", "30 de diciembre de 2024 a las 10:00:00 a. m. – 2 de enero de 2025 a las 12:00:00 p. m."],
    ["es-PR", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-PR", "dt-long-short", "sameYear", "15 de mayo de 2024 a las 10:00 a. m. – 3 de agosto de 2024 a las 12:00 p. m."],
    ["es-PR", "dt-long-medium", "diffYear", "30 de diciembre de 2024 a las 10:00:00 a. m. – 2 de enero de 2025 a las 12:00:00 p. m."],
    ["es-US", "default", "sameDayPm", "15 may 2024"],
    ["es-US", "d-full", "sameDayAm", "miércoles, 15 de mayo de 2024"],
    ["es-US", "d-long", "sameDayAmPm", "15 de mayo de 2024"],
    ["es-VE", "d-long", "sameMonth", "15–17 de mayo de 2024"],
    ["es-VE", "dt-long-short", "sameYear", "15 de mayo de 2024 a las 10:00 a. m. – 3 de agosto de 2024 a las 12:00 p. m."],
    ["es-VE", "dt-long-medium", "diffYear", "30 de diciembre de 2024 a las 10:00:00 a. m. – 2 de enero de 2025 a las 12:00:00 p. m."],
    ["fi", "mdy", "sameDayPm", "15.5.2024 14.05–16.30"],
    ["fi", "mdy", "sameDayAm", "15.5.2024 9.05–11.30"],
    ["fi", "mdy", "sameDayAmPm", "15.5.2024 9.05–14.30"],
    ["fr", "dt-medium-short", "sameMonth", "15 mai 2024, 10:00 – 17 mai 2024, 12:00"],
    ["fr", "dt-medium-medium", "sameYear", "15 mai 2024, 10:00:00 – 3 août 2024, 12:00:00"],
    ["fr", "mdy", "diffYear", "30 déc. 2024, 10:00 – 2 janv. 2025, 12:00"],
    ["fr-CA", "t-short", "sameMonth", "2024-05-15 10 h 00 – 2024-05-17 12 h 00"],
    ["fr-CA", "t-medium", "sameDayPm", "14 h 05 min 00 s – 16 h 30 min 00 s"],
    ["fr-CA", "dt-full-short", "sameYear", "mercredi 15 mai 2024 à 10 h 00 – samedi 3 août 2024 à 12 h 00"],
    ["gu", "default", "sameYear", "15 મે – 3 ઑગસ્ટ, 2024"],
    ["gu", "d-full", "sameDayPm", "બુધવાર, 15 મે, 2024"],
    ["gu", "d-short", "sameDayAm", "15/5/24"],
    ["hi", "t-short", "sameDayPm", "2:05–4:30 pm"],
    ["hi", "t-medium", "sameDayAm", "9:05:00 am – 11:30:00 am"],
    ["hi", "dt-full-short", "sameDayAmPm", "बुधवार, 15 मई 2024, 9:05 am – 2:30 pm"],
    ["hi-Latn", "d-full", "sameDayPm", "Budhwaar, 15 May 2024"],
    ["hi-Latn", "t-short", "sameDayAm", "9:05 – 11:30 AM"],
    ["hi-Latn", "t-medium", "sameDayAmPm", "9:05:00 AM – 2:30:00 PM"],
    ["hr", "default", "sameDayPm", "15. svi 2024."],
    ["hr", "d-short", "sameDayAm", "15. 05. 2024."],
    ["hr", "dt-medium-short", "sameDayAmPm", "15. svi 2024. 09:05 – 14:30"],
    ["it", "default", "sameYear", "15 mag – 03 ago 2024"],
    ["it", "d-long", "diffYear", "30 dicembre 2024 – 02 gennaio 2025"],
    ["it", "ymdL", "nextYearSameMonth", "30 dicembre 2024 – 02 dicembre 2025"],
    ["ja", "d-full", "sameDayPm", "2024年5月15日水曜日"],
    ["ja", "d-full", "sameDayAm", "2024年5月15日水曜日"],
    ["ja", "d-full", "sameDayAmPm", "2024年5月15日水曜日"],
    ["kk-Arab", "default", "sameDayPm", "2024، 15- مامىر"],
    ["kk-Arab", "d-full", "sameDayAm", "2024، 15- مامىر، سارسەنبى"],
    ["kk-Arab", "d-long", "sameDayAmPm", "2024، 15- مامىر"],
    ["kn", "default", "sameDayPm", "ಮೇ 15, 2024"],
    ["kn", "d-full", "sameDayAm", "ಬುಧವಾರ, ಮೇ 15, 2024"],
    ["kn", "d-long", "sameDayAmPm", "ಮೇ 15, 2024"],
    ["ko", "d-long", "sameYear", "2024년 5월 15일~8월 3일"],
    ["ko", "d-short", "sameDayPm", "24. 5. 15."],
    ["ko", "dt-short-short", "sameDayAm", "24. 5. 15. 오전 9:05~11:30"],
    ["kok-Latn", "default", "sameDayPm", "15 Mai, 2024"],
    ["kok-Latn", "d-full", "sameDayAm", "Budhvar, 15 Mai, 2024"],
    ["kok-Latn", "d-long", "sameDayAmPm", "15 Mai, 2024"],
    ["lt", "d-full", "sameYear", "2024 gegužės 15, trečiadienis – rugpjūčio 3, šeštadienis"],
    ["lt", "d-full", "diffYear", "2024 gruodžio 30, pirmadienis – 2025 sausio 2, ketvirtadienis"],
    ["lt", "d-full", "nextYearSameMonth", "2024 gruodžio 30, pirmadienis – 2025 gruodžio 2, antradienis"],
    ["ml", "default", "sameDayPm", "2024 മേയ് 15"],
    ["ml", "d-full", "sameDayAm", "2024 മേയ് 15, ബുധനാഴ്‌ച"],
    ["ml", "d-long", "sameDayAmPm", "2024 മേയ് 15"],
    ["mr", "dt-long-short", "sameMonth", "१५ मे, २०२४ रोजी १०:०० AM वाजता – १७ मे, २०२४ रोजी १२:०० PM वाजता"],
    ["mr", "dt-long-medium", "sameYear", "१५ मे, २०२४ रोजी १०:००:०० AM वाजता – ३ ऑगस्ट, २०२४ रोजी १२:००:०० PM वाजता"],
    ["mr", "dt-long-short", "diffYear", "३० डिसेंबर, २०२४ रोजी १०:०० AM वाजता – २ जानेवारी, २०२५ रोजी १२:०० PM वाजता"],
    ["pl", "default", "sameMonth", "15–17 maj 2024"],
    ["pl", "dt-full-short", "sameYear", "środa, 15 maja 2024 10:00 – sobota, 3 sierpnia 2024 12:00"],
    ["pl", "dt-full-medium", "diffYear", "poniedziałek, 30 grudnia 2024 10:00:00 – czwartek, 2 stycznia 2025 12:00:00"],
    ["pt", "d-full", "sameMonth", "quarta-feira, 15 de maio – sexta-feira, 17 de maio de 2024"],
    ["pt-AO", "d-long", "sameMonth", "15–17 de maio de 2024"],
    ["pt-AO", "ymdL", "sameMonth", "15–17 de maio de 2024"],
    ["pt-CH", "d-full", "sameYear", "quarta-feira, 15 de maio – sábado, 3 de agosto de 2024"],
    ["pt-MZ", "d-full", "sameYear", "quarta-feira, 15 de maio – sábado, 3 de agosto de 2024"],
    ["pt-PT", "d-long", "sameMonth", "15–17 de maio de 2024"],
    ["pt-PT", "ymdL", "sameMonth", "15–17 de maio de 2024"],
    ["ru", "default", "sameMonth", "15–17 мая 2024 г."],
    ["ru", "d-full", "sameYear", "ср, 15 мая – сб, 3 августа 2024 г."],
    ["ru", "d-long", "diffYear", "30 декабря 2024 г. – 2 января 2025 г."],
    ["ru-UA", "default", "sameMonth", "15–17 мая 2024 г."],
    ["ru-UA", "d-full", "sameYear", "ср, 15 мая – сб, 3 августа 2024 г."],
    ["ru-UA", "d-short", "diffYear", "30.12.2024–02.01.2025"],
    ["sk", "default", "sameMonth", "15. 5. 2024 – 17. 5. 2024"],
    ["sk", "d-full", "sameDayPm", "streda 15. mája 2024"],
    ["sk", "d-long", "sameYear", "15. 5. – 3. 8. 2024"],
    ["sl", "d-full", "sameMonth", "sreda, 15.–petek, 17. maj 2024"],
    ["sl", "d-short", "sameDayPm", "15. 5. 2024"],
    ["sl", "dt-short-short", "sameDayAm", "15. 5. 2024, 9:05–11:30"],
    ["sr", "d-short", "sameDayPm", "15. 5. 2024."],
    ["sr", "dt-short-short", "sameDayAm", "15. 5. 2024. 09:05–11:30"],
    ["sr", "dt-short-medium", "sameDayAmPm", "15. 5. 2024. 09:05:00 – 14:30:00"],
    ["sr-Latn", "d-short", "sameDayPm", "15. 5. 2024."],
    ["sr-Latn", "dt-short-short", "sameDayAm", "15. 5. 2024. 09:05–11:30"],
    ["sr-Latn", "dt-short-medium", "sameDayAmPm", "15. 5. 2024. 09:05:00 – 14:30:00"],
    ["sv", "d-short", "sameMonth", "2024-05-15–17"],
    ["sv", "t-short", "sameYear", "2024-05-15 10:00–2024-08-03 12:00"],
    ["sv", "t-medium", "sameDayPm", "14:05:00–16:30:00"],
    ["sv-FI", "d-short", "sameDayPm", "15.5.2024"],
    ["sv-FI", "t-short", "sameDayAm", "9.05–11.30"],
    ["sv-FI", "t-medium", "sameDayAmPm", "9.05.00–14.30.00"],
    ["ta", "t-short", "sameDayPm", "2:05–4:30 PM"],
    ["ta", "t-medium", "sameDayAm", "9:05:00 AM – 11:30:00 AM"],
    ["ta", "dt-full-short", "sameDayAmPm", "புதன், 15 மே, 2024, 9:05 AM – 2:30 PM"],
    ["ta-LK", "dt-full-short", "sameMonth", "புதன், 15 மே, 2024 அன்று 10:00 – வெள்ளி, 17 மே, 2024 அன்று 12:00"],
    ["ta-LK", "dt-full-medium", "sameYear", "புதன், 15 மே, 2024 அன்று 10:00:00 – சனி, 3 ஆகஸ்ட், 2024 அன்று 12:00:00"],
    ["ta-LK", "dt-long-short", "diffYear", "30 டிசம்பர், 2024 அன்று 10:00 – 2 ஜனவரி, 2025 அன்று 12:00"],
    ["te", "default", "sameDayPm", "15 మే, 2024"],
    ["te", "d-full", "sameDayAm", "15, మే 2024, బుధవారం"],
    ["te", "d-long", "sameDayAmPm", "15 మే, 2024"],
    ["tr", "t-short", "sameYear", "15.05.2024 10:00 – 03.08.2024 12:00"],
    ["tr", "t-medium", "diffYear", "30.12.2024 10:00:00 – 02.01.2025 12:00:00"],
    ["tr", "hm", "nextYearSameMonth", "30.12.2024 10:00 – 02.12.2025 12:00"],
    ["uk", "d-full", "sameDayPm", "середа, 15 травня 2024 р."],
    ["uk", "dt-full-short", "sameDayAm", "середа, 15 травня 2024 р., 09:05–11:30"],
    ["uk", "dt-full-medium", "sameDayAmPm", "середа, 15 травня 2024 р., 09:05:00 – 14:30:00"],
    ["ur", "t-short", "sameDayPm", "2:05–4:30 PM"],
    ["ur", "t-medium", "sameDayAm", "9:05:00 AM – 11:30:00 AM"],
    ["ur", "dt-full-short", "sameDayAmPm", "بدھ، 15 مئی، 2024 9:05 AM – 2:30 PM"],
    ["ur-IN", "t-short", "sameDayPm", "۲:۰۵–۴:۳۰ PM"],
    ["ur-IN", "t-medium", "sameDayAm", "۹:۰۵:۰۰ AM – ۱۱:۳۰:۰۰ AM"],
    ["ur-IN", "dt-full-short", "sameDayAmPm", "بدھ، ۱۵ مئی، ۲۰۲۴ ۹:۰۵ AM – ۲:۳۰ PM"],
    ["vi", "default", "sameDayPm", "15 thg 5, 2024"],
    ["vi", "d-full", "sameDayAm", "Thứ Tư, 15 tháng 5, 2024"],
    ["vi", "d-long", "sameDayAmPm", "15 tháng 5, 2024"],
    ["zh", "d-full", "sameDayPm", "2024年5月15日星期三"],
    ["zh", "t-short", "sameDayAm", "09:05–11:30"],
    ["zh", "dt-full-short", "sameDayAmPm", "2024年5月15日星期三 09:05–14:30"],
    ["zh-HK", "d-full", "sameDayPm", "2024年5月15日星期三"],
    ["zh-HK", "t-short", "sameMonth", "15/5/2024 上午10:00 – 17/5/2024 下午12:00"],
    ["zh-HK", "t-medium", "sameDayAm", "上午9:05:00 – 上午11:30:00"],
    ["zh-Hant", "t-short", "sameMonth", "2024/5/15 上午10:00 – 2024/5/17 中午12:00"],
    ["zh-Hant", "t-medium", "sameDayPm", "下午2:05:00 – 下午4:30:00"],
    ["zh-Hant", "dt-full-short", "sameYear", "2024年5月15日 星期三 上午10:00 – 2024年8月3日 星期六 中午12:00"],
    ["zh-MO", "d-full", "sameDayPm", "2024年5月15日星期三"],
    ["zh-MO", "t-short", "sameDayAm", "上午9:05至11:30"],
    ["zh-MO", "t-medium", "sameDayAmPm", "上午9:05:00 – 下午2:30:00"],
    ["zh-SG", "d-full", "sameDayPm", "2024年5月15日星期三"],
    ["zh-SG", "t-short", "sameMonth", "2024年5月15日 上午10:00至2024年5月17日 下午12:00"],
    ["zh-SG", "t-medium", "sameYear", "2024年5月15日 上午10:00:00至2024年8月3日 下午12:00:00"],
    ["bg", "hm-numeric", "days", "15.05.2024 г., 0:00 – 17.05.2024 г., 0:00"],
    ["es-US", "numeric", "amPm", "15/5/2024"],
    ["gu", "hm-numeric", "months", "15/5/2024 09:00 AM – 2/6/2024 09:30 PM"],
    ["hi", "dt-full-short", "months", "बुधवार, 15 मई 2024 को 9:00 am बजे – रविवार, 2 जून 2024 को 9:30 pm बजे"],
    ["hi-Latn", "t-short", "months", "15/5/2024, 9:00 AM – 2/6/2024, 9:30 PM"],
    ["sv", "numeric", "days", "2024-05-15–17"],
    ["te", "numeric", "day", "15/5/2024"],
    ["ur", "dt-full-short", "years", "پیر، 30 دسمبر، 2024 کو 9:00 AM – جمعرات، 2 جنوری، 2025 کو 9:30 PM"],
    ["ur", "dt-medium-short", "years", "30 دسمبر، 2024، 9:00 AM – 2 جنوری، 2025، 9:30 PM"],
    ["ur", "hm-numeric", "days", "15/5/2024، 12:00 AM – 17/5/2024، 12:00 AM"],
    ["ur", "t-medium", "years", "30/12/2024، 9:00:00 AM – 2/1/2025، 9:30:00 PM"],
    ["ur-IN", "dt-medium-short", "years", "۳۰ دسمبر، ۲۰۲۴، ۹:۰۰ AM – ۲ جنوری، ۲۰۲۵، ۹:۳۰ PM"],
    ["vi", "t-short", "months", "09:00 15/5/2024 – 21:30 2/6/2024"],
  ];
  // cspell:enable

  it.each(cases)(
    "should write %s's %s range of %s as CLDR does with its pack",
    async (tag, style, pair, text) => {
      expect(spaces(await written(tag, style, pair))).toBe(spaces(text));
    }
  );

  // NOTE: Ranges the dates of `pairs` don't reach: an hour of one digit on another day, hours
  // whose part of the day has another name in a range than alone, and a `numberingSystem`.
  // cspell:disable
  // prettier-ignore
  it.each<[tag: string, options: Intl.DateTimeFormatOptions, start: string, end: string, text: string]>([
    ["gu",{"timeStyle":"short"},"2027-03-05T09:05Z","2027-03-06T14:30Z","5/3/2027 09:05 AM – 6/3/2027 02:30 PM"],
    ["kn",{"timeStyle":"short"},"2027-03-05T09:05Z","2027-03-06T14:30Z","5/3/2027, 09:05 AM – 6/3/2027, 02:30 PM"],
    ["zh-Hant",{"hour":"numeric","minute":"numeric"},"2027-03-05T00:05Z","2027-03-05T03:30Z","凌晨12:05至3:30"],
    ["zh-MO",{"hour":"numeric","minute":"numeric"},"2027-03-05T09:05Z","2027-03-05T12:30Z","上午9:05至中午12:30"],
    ["zh-Hant-MY",{"timeStyle":"short"},"2027-03-05T00:05Z","2027-03-05T03:30Z","凌晨12:05至3:30"],
    ["ar",{"hour":"numeric","dayPeriod":"short"},"2027-03-05T00:05Z","2027-03-05T03:30Z","12–3 فجرًا"],
    ["ar",{"dateStyle":"short","numberingSystem":"arab"},"2027-01-05T10:00Z","2027-01-07T12:00Z","٥\u200f/١\u200f/٢٠٢٧ – ٧\u200f/١\u200f/٢٠٢٧"],
    ["en-GB",{"dateStyle":"medium"},"2027-02-15T10:00Z","2028-09-06T12:00Z","15 Feb 2027 – 6 Sept 2028"],
    ["ru",{"dateStyle":"medium"},"2027-03-05T09:05Z","2027-03-05T11:30Z","5 мар. 2027 г."],
    ["tr",{"year":"numeric","month":"numeric","day":"numeric"},"2027-03-05T09:05Z","2027-03-05T11:30Z","05.03.2027"],
    ["hi",{"dateStyle":"medium"},"2027-08-15T10:00Z","2027-10-20T12:00Z","15 अग॰ – 20 अक्टू॰ 2027"],
    ["de",{"hour":"numeric","minute":"2-digit"},"2027-01-05T09:05Z","2027-01-05T09:05Z","9:05"],
    ["ar",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2027-01-07T10:00Z","الثلاثاء، 5 – الخميس، 7 يناير"],
    ["de",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2027-01-07T10:00Z","Di., 5.\u2009–\u2009Do., 7. Jan."],
    ["gu",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2027-01-07T10:00Z","મંગળ, 5 જાન્યુ – ગુરુ, 7 જાન્યુ"],
    ["fa",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2028-06-07T10:00Z","سه‌شنبه ۱۵ دی تا چهارشنبه ۱۸ خرداد"],
    ["ja",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2027-01-07T10:00Z","01/05(火)～01/07(木)"],
    ["lt",{"month":"short","day":"numeric","weekday":"short"},"2027-01-05T10:00Z","2027-01-07T10:00Z","01-05, an\u2009–\u200901-07, kt"],
    ["bg",{"hour":"numeric"},"2027-03-05T00:05Z","2027-03-05T00:30Z","00 ч."],
    ["de",{"hour":"2-digit"},"2027-03-05T00:05Z","2027-03-05T23:30Z","00–23 Uhr"],
    ["hi",{"hour":"numeric"},"2027-03-05T00:05Z","2027-03-05T00:30Z","12 am"],
    ["zh-Hant-HK",{"hour":"numeric"},"2027-03-05T00:00Z","2027-03-06T12:00Z","5/3/2027\u2009上午12時\u2009–\u20096/3/2027\u2009下午12時"],
    ["zh-Hans-SG",{"timeStyle":"short"},"2027-03-05T00:05Z","2027-03-05T23:30Z","上午12:05至下午11:30"],
    ["zh",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","2027/1/5 – 2027/1/7"],
    ["ja",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","2027/01/05～2027/01/07"],
    ["lt",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","2027-01-05\u2009–\u20092027-01-07"],
    ["pt-PT",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","05/01/2027\u2009–\u200907/01/2027"],
    ["gu",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","5–7 જાન્યુ, 2027"],
    ["kn",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T09:05Z","2027-01-05T09:05Z","ಜನ 5,2027"],
    ["ar",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T09:05Z","2027-01-05T09:05Z","5 يناير 2027"],
    ["ru",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","5–7 янв. 2027 г."],
    ["pl",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","5–7 sty 2027"],
    ["it",{"year":"numeric","month":"short","day":"numeric"},"2027-01-05T10:00Z","2027-01-07T10:00Z","05–07 gen 2027"],
    ["ja",{"hour":"numeric","hour12":true},"2027-03-05T00:05Z","2027-03-05T00:05Z","午前12時"],
    ["zh",{"hour":"numeric","hour12":true},"2027-03-05T00:05Z","2027-03-05T00:05Z","上午12时"],
    ["zh-SG",{"hour":"numeric"},"2027-03-05T00:05Z","2027-03-05T00:05Z","上午12时"],
    ["zh-Hant",{"hour":"numeric"},"2027-03-05T00:05Z","2027-03-05T00:05Z","上午12時"],
    ["fr-CA",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","5 janv., 0 h 00"],
    ["de",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","5. Jan., 0:00"],
    ["sv-AX",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","5 jan. 0:00"],
    ["ru-UA",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","5 янв., 0:00"],
    ["en-CA",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","Jan 5, 12:00 a.m."],
    ["es-CL",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","5 ene, 12:00 a. m."],
    ["ru",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-03-05T00:00Z","2027-03-05T00:00Z","5 мар., 0:00"],
    ["ar-IL",{"month":"short","day":"numeric","hour":"numeric","minute":"2-digit"},"2027-01-05T00:00Z","2027-01-05T00:00Z","٥ يناير، ٠:٠٠"],
    ["de",{"month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","Jan\u2009–\u2009Feb"],
    ["fr",{"month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","janv.\u2009–\u2009févr."],
    ["ja",{"month":"short"},"2027-01-05T10:00Z","2028-01-07T10:00Z","2027/01～2028/01"],
    ["es",{"month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","ene\u2009–\u2009feb"],
    ["gu",{"month":"short"},"2027-01-05T09:05Z","2027-01-05T09:05Z","જાન્યુ"],
    ["en-GB",{"month":"short"},"2027-04-05T10:00Z","2028-09-07T10:00Z","Apr\u2009–\u2009Sept"],
    ["ru",{"month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","янв. – февр."],
    ["ja",{"year":"numeric","month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","2027/01～2027/02"],
    ["lt",{"year":"numeric","month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","2027-01\u2009–\u20092027-02"],
    ["ru",{"year":"numeric","month":"short"},"2027-01-05T10:00Z","2027-02-07T10:00Z","янв. 2027 г. – февр. 2027 г."],
    ["gu",{"year":"numeric","month":"short"},"2027-01-05T09:05Z","2027-01-05T09:05Z","જાન્યુ 2027"],
    ["ar-IQ",{"era":"short","year":"numeric","month":"short"},"2027-03-05T10:00Z","2028-10-05T12:00Z","آذار ٢٠٢٧ – تشرين\u00A0الأول ٢٠٢٨ م"],
    ["el",{"era":"short","year":"numeric","month":"short"},"2027-05-05T10:00Z","2027-08-05T12:00Z","Μάι 2027 μ.Χ. - Αύγ 2027 μ.Χ."],
    ["zh-MO",{"hour":"numeric","minute":"numeric"},"2027-03-05T23:05Z","2027-03-05T23:30Z","下午11:05至11:30"],
    ["zh",{"hour":"numeric","minute":"2-digit","hour12":true},"2027-03-05T09:05Z","2027-03-06T12:30Z","2027/3/5 上午9:05 – 2027/3/6 下午12:30"],
    ["ru",{"dateStyle":"medium"},"2027-06-15T10:00Z","2027-09-20T12:00Z","15 июн. – 20 сент. 2027 г."],
    ["de",{"hour":"2-digit","minute":"2-digit"},"2024-05-15T13:05Z","2024-05-15T13:30Z","13:05–13:30 Uhr"],
    ["ar",{"minute":"2-digit"},"2024-05-15T09:05Z","2024-05-15T14:30Z","5 – 30"],
    ["fr",{"month":"long"},"2024-05-15T10:00Z","2024-06-20T10:00Z","mai – juin"],
    ["ja",{"month":"long","day":"numeric"},"2024-05-15T10:00Z","2024-06-20T10:00Z","05/15～06/20"],
  ])(
    "should write %s's range with %j from %s to %s as CLDR does",
    async (tag, options, start, end, text) => {
      const name = registerPack((await rangeLoaders[tag]!()).default, tag);
      const value = yuga.interval(yuga.utc(start), yuga.utc(end)).locale(name);

      expect(spaces(value.formatRange(options))).toBe(spaces(text));
    }
  );
  // cspell:enable

  // NOTE: The locales a browser has no data for (Chromium's build leaves out 68 of the 193 measured,
  // and writes English or `M05` for their months): a pack can't write what the engine lacks, so these
  // run in the engines that have them all (Node.js, Firefox, WebKit).
  // cspell:disable
  // prettier-ignore
  const partial: [tag: string, style: string, pair: string, text: string][] = [
    ["as", "t-short", "sameMonth", "১৫-০৫-২০২৪, পূৰ্বাহ্ন ১০.০০ – ১৭-০৫-২০২৪, অপৰাহ্ন ১২.০০"],
    ["as", "t-medium", "sameDayPm", "অপৰাহ্ন ২.০৫.০০ – অপৰাহ্ন ৪.৩০.০০"],
    ["as", "dt-full-short", "sameYear", "বুধবাৰ, ১৫ মে’, ২০২৪ at পূৰ্বাহ্ন ১০.০০ – শনিবাৰ, ৩ আগষ্ট, ২০২৪ at অপৰাহ্ন ১২.০০"],
    ["az", "default", "sameMonth", "15 – 17 may 2024"],
    ["az", "d-full", "sameYear", "çərşənbə, 15 may – şənbə, 3 avqust 2024"],
    ["az", "dt-long-short", "diffYear", "30 dekabr 2024/10:00 – 2 yanvar 2025/12:00"],
    ["br", "t-short", "sameMonth", "15/05/2024, 10:00 – 17/05/2024, 12:00"],
    ["br", "t-medium", "sameYear", "15/05/2024, 10:00:00 – 03/08/2024, 12:00:00"],
    ["br", "dt-short-short", "diffYear", "30/12/2024, 10:00 – 02/01/2025, 12:00"],
    ["bs", "default", "sameMonth", "15–17. maj 2024."],
    ["bs", "d-full", "diffYear", "ponedjeljak, 30. decembar 2024 – četvrtak, 2. januar 2025."],
    ["bs", "d-long", "nextYearSameMonth", "30. decembar 2024 – 2. decembar 2025."],
    ["chr", "t-short", "sameDayPm", "2:05 – 4:30 ᏒᎯᏱᎢ"],
    ["chr", "t-medium", "sameDayAmPm", "9:05:00 ᏌᎾᎴ – 2:30:00 ᏒᎯᏱᎢ"],
    ["chr", "dt-full-short", "sameMonth", "ᏦᎢᏁᎢᎦ, ᎠᏂᏍᎬᏘ 15, 2024 ᎤᎾᎢ 10:00 ᏌᎾᎴ – ᏧᎾᎩᎶᏍᏗ, ᎠᏂᏍᎬᏘ 17, 2024 ᎤᎾᎢ 12:00 ᏒᎯᏱᎢ"],
    ["cv", "default", "sameDayPm", "2024, ҫу, 15"],
    ["cv", "d-full", "sameDayAm", "2024, ҫу, 15, юн кун"],
    ["cv", "d-long", "sameDayAmPm", "2024, ҫу, 15"],
    ["dsb", "t-short", "sameMonth", "15.5.2024 10:00 – 17.5.2024 12:00"],
    ["dsb", "dt-full-short", "sameYear", "srjoda, 15. maja 2024 zeger 10:00 – sobota, 3. awgusta 2024 zeger 12:00"],
    ["dsb", "dt-long-short", "diffYear", "30. decembra 2024 zeger 10:00 – 2. januara 2025 zeger 12:00"],
    ["eo", "default", "sameMonth", "15–17 Maj 2024"],
    ["eo", "d-full", "sameYear", "merkredo, 15 Majo – sabato, 3 Aŭgusto 2024"],
    ["eo", "d-long", "diffYear", "30 Decembro 2024 – 2 Januaro 2025"],
    ["ga", "d-short", "sameDayPm", "15/5/24"],
    ["ga", "dt-short-short", "sameDayAm", "15/5/24 09:05 – 11:30"],
    ["ga", "dt-short-medium", "sameDayAmPm", "15/5/24 09:05:00 – 14:30:00"],
    ["gd", "default", "sameDayPm", "15mh Cèit 2024"],
    ["gd", "d-full", "sameMonth", "DiCiadain, 15 dhen Chèitean – DihAoine, 17 dhen Chèitean 2024"],
    ["gd", "dt-medium-short", "sameDayAm", "15 Cèit 2024 09:05 – 11:30"],
    ["hy", "t-medium", "sameDayAm", "09:05:00 – 11:30:00"],
    ["hy", "t-medium", "sameDayAmPm", "09:05:00 – 14:30:00"],
    ["kok", "default", "sameYear", "15 मे – 3 ऑग 2024"],
    ["kok", "d-full", "diffYear", "सोमार, 30 डिसेंबर, 2024 – बिरेस्तार, 2 जानेवारी, 2025"],
    ["kok", "t-short", "sameDayPm", "2:05–4:30 PM"],
    ["ku", "default", "sameDayPm", "15 gln, 2024"],
    ["ku", "d-full", "sameMonth", "15 gulan, çarşem – 17 gulan 2024, înî"],
    ["ku", "d-long", "sameYear", "15 gulan – 3 tebax, 2024"],
    ["lo", "d-full", "sameDayPm", "ວັນພຸດ, 15 ພຶດສະພາ 2024"],
    ["lo", "t-medium", "sameDayAm", "9:05:00 – 11:30:00"],
    ["lo", "dt-full-short", "sameDayAmPm", "ວັນພຸດ, 15 ພຶດສະພາ 2024, 09:05–14:30"],
    ["mi", "dt-long-short", "sameMonth", "15 Mei 2024 i 10:00 AM ki te 17 Mei 2024 i 12:00 PM"],
    ["mi", "dt-long-medium", "sameYear", "15 Mei 2024 i 10:00:00 AM ki te 3 Ākuhata 2024 i 12:00:00 PM"],
    ["mi", "dt-long-short", "diffYear", "30 Tīhema 2024 i 10:00 AM ki te 2 Hānuere 2025 i 12:00 PM"],
    ["mk", "default", "sameDayPm", "15 мај 2024 г."],
    ["mk", "d-full", "sameDayAm", "среда, 15 мај 2024 г."],
    ["mk", "d-long", "sameDayAmPm", "15 мај 2024 г."],
    ["my", "default", "sameDayPm", "၂၀၂၄ မေ ၁၅"],
    ["my", "d-full", "sameDayAm", "၂၀၂၄ မေ ၁၅ ဗုဒ္ဓဟူး"],
    ["my", "d-long", "sameDayAmPm", "၂၀၂၄ မေ ၁၅"],
    ["or", "default", "sameDayPm", "ମଇ 15, 2024"],
    ["or", "d-full", "sameDayAm", "ବୁଧବାର, ମଇ 15, 2024"],
    ["or", "d-long", "sameDayAmPm", "ମଇ 15, 2024"],
    ["pa", "d-full", "sameYear", "ਬੁੱਧਵਾਰ, 15 ਮਈ – ਸ਼ਨੀਵਾਰ, 3 ਅਗਸਤ 2024"],
    ["pa", "t-short", "sameDayPm", "2:05–4:30 PM"],
    ["pa", "t-medium", "sameDayAm", "9:05:00 AM – 11:30:00 AM"],
    ["pcm", "t-short", "sameMonth", "15/5/2024, 10:00 – 17/5/2024, 12:00"],
    ["pcm", "t-medium", "sameYear", "15/5/2024, 10:00:00 – 3/8/2024, 12:00:00"],
    ["pcm", "dt-full-short", "sameDayPm", "Wẹ́nẹ́zdè, 15 Mee 2024, 14:05–16:30"],
    ["ps", "d-full", "sameDayPm", "AP ۱۴۰۳ غویی ۲۶, څلرنۍ"],
    ["ps", "d-long", "sameDayAm", "AP ۱۴۰۳ غویی ۲۶"],
    ["ps", "dt-full-short", "sameDayAmPm", "AP ۱۴۰۳ غویی ۲۶, څلرنۍ ۰۹:۰۵–۱۴:۳۰"],
    ["ps-PK", "t-short", "sameDayPm", "۲:۰۵–۴:۳۰ غ.و."],
    ["ps-PK", "t-medium", "sameDayAm", "۹:۰۵:۰۰ غ.م. – ۱۱:۳۰:۰۰ غ.م."],
    ["ps-PK", "dt-full-short", "sameDayAmPm", "څلرنۍ د ۲۰۲۴ د مۍ ۱۵ ۹:۰۵ غ.م. – ۲:۳۰ غ.و."],
    ["rw", "default", "sameDayPm", "2024 Gic. 15"],
    ["rw", "d-full", "sameMonth", "Kuwa gatatu, 15 Gicurasi – Kuwa gatanu, 17 Gicurasi 2024"],
    ["rw", "d-long", "sameYear", "15 Gicurasi – 3 Kanama 2024"],
    ["sd", "t-short", "sameDayPm", "٢:٠٥–٤:٣٠ شام"],
    ["sd", "t-medium", "sameDayAm", "٩:٠٥:٠٠ صبح – ١١:٣٠:٠٠ صبح"],
    ["sd", "dt-full-short", "sameDayAmPm", "اربع, مئي ١٥, ٢٠٢٤ ٩:٠٥ صبح – ٢:٣٠ شام"],
    ["si", "default", "sameDayPm", "2024 වෙසක් 15"],
    ["si", "d-full", "sameDayAm", "2024 වෙසක් 15, බදාදා"],
    ["si", "d-long", "sameDayAmPm", "2024 වෙසක් 15"],
    ["so", "d-full", "sameDayPm", "Arbaco, Maayo 15, 2024"],
    ["so", "d-long", "sameDayAm", "Maayo 15, 2024"],
    ["so", "dt-full-short", "sameDayAmPm", "Arbaco, Maayo 15, 2024 9:05 GH – 2:30 GD"],
    ["sq", "t-short", "sameDayPm", "2:05 – 4:30 m.d."],
    ["sq", "t-medium", "sameDayAm", "9:05:00 p.d. – 11:30:00 p.d."],
    ["sq", "dt-full-short", "sameDayAmPm", "e mërkurë, 15 maj 2024, 9:05 p.d. – 2:30 m.d."],
    ["tg", "t-short", "sameMonth", "15.5.2024, 10:00 – 17.5.2024, 12:00"],
    ["tg", "t-medium", "sameYear", "15.5.2024, 10:00:00 – 3.8.2024, 12:00:00"],
    ["tg", "dt-full-short", "diffYear", "Душанбе, 30 Декабр 2024 соати 10:00 – Панҷшанбе, 02 Январ 2025 соати 12:00"],
    ["yo", "d-full", "sameDayPm", "Ọjọ́rú, 15 Oṣù Ẹ̀bibi 2024"],
    ["yo", "d-long", "sameDayAm", "15 Oṣù Ẹ̀bibi 2024"],
    ["yo", "dt-full-short", "sameDayAmPm", "Ọjọ́rú, 15 Oṣù Ẹ̀bibi 2024 09:05–14:30"],
    ["yue", "t-short", "sameDayPm", "下晝2:05至4:30"],
    ["yue", "t-medium", "sameDayAm", "上晝9:05:00至上晝11:30:00"],
    ["yue", "dt-full-short", "sameDayAmPm", "2024年5月15日 星期三 上晝9:05至下晝2:30"],
    ["yue-Hans", "default", "sameMonth", "2024/5/15至2024/5/17"],
    ["yue-Hans", "d-full", "sameDayPm", "2024年5月15日 星期三"],
    ["yue-Hans", "d-long", "sameYear", "2024/5/15至2024/8/3"],
  ];
  // cspell:enable

  for (const [tag, style, pair, text] of partial)
    it.skipIf(/Chrome\//.test(globalThis.navigator?.userAgent ?? ""))(
      `should write ${tag}'s ${style} range of ${pair} as CLDR does with its pack outside Chromium`,
      async () => {
        expect(spaces(await written(tag, style, pair))).toBe(spaces(text));
      }
    );

  // NOTE: A month alone is written apart from a month with a day. Chromium has no data for Somali.
  // cspell:disable
  it.skipIf(/Chrome\//.test(globalThis.navigator?.userAgent ?? "")).each([
    ["so", "2027-09-05T12:00Z"],
    ["so-KE", "2027-09-05T14:30Z"],
  ])("should write %s's month alone as CLDR does with its pack", async (tag, end) => {
    const range = (await packed(yuga, tag)).interval(yuga.utc("2027-09-05T09:05Z"), yuga.utc(end));

    expect(range.locale(tag).formatRange({ month: "long" })).toBe("Sebteembar");
  });
  // cspell:enable

  // NOTE: CLDR writes the dash between thin spaces here (Chromium's, Firefox's and Safari's data has
  // plain ones: a pack's `t` has the places and keys they are written in, by the tag, then the
  // language with the region, then the language).
  // cspell:disable
  const thinned: [tag: string, style: string, pair: string, text: string][] = [
    ["nl", "d-long", "sameYear", "15 mei\u2009–\u20093 augustus 2024"],
    ["nl-NL", "d-long", "sameYear", "15 mei\u2009–\u20093 augustus 2024"],
    ["de-AT", "d-full", "sameYear", "Mittwoch, 15. Mai\u2009–\u2009Samstag, 3. August 2024"],
    ["fr-CH", "d-long", "sameYear", "15 mai\u2009–\u20093 août 2024"],
    ["en-GB", "d-long", "sameYear", "15 May\u2009–\u20093 August 2024"],
  ];
  // cspell:enable

  for (const [tag, style, pair, text] of thinned)
    it(`should write ${tag}'s ${style} range of ${pair} with CLDR's thin spaces`, async () => {
      const [start, end] = pairs[pair]!;
      const loaded = await packed(yuga, tag);

      expect(
        loaded.interval(loaded.utc(start), loaded.utc(end)).locale(tag).formatRange(styles[style])
      ).toBe(text);
    });

  // NOTE: The options with their own keys (a time zone name, an era, a day period, fractional
  // seconds, a style with an hour cycle, a calendar that isn't the locale's own) have the thin spaces
  // of CLDR around the dash too.
  // cspell:disable
  const engineOptions: [
    name: string,
    tag: string,
    options: Intl.DateTimeFormatOptions,
    pair: [start: string, end: string],
    text: string,
  ][] = [
    [
      "a time zone name",
      "de-AT",
      { hour: "numeric", minute: "numeric", timeZoneName: "short" },
      ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
      "15.5.2024, 00:00 UTC\u2009–\u200917.5.2024, 00:00 UTC",
    ],
    [
      "an era",
      "de-AT",
      { era: "short", year: "numeric", month: "short" },
      ["2024-12-30T09:00:00Z", "2025-01-02T21:30:00Z"],
      "Dez. 2024\u2009–\u2009Jän. 2025 n. Chr.",
    ],
    [
      "a day period",
      "de-AT",
      { hour: "numeric", dayPeriod: "long" },
      ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
      "15.5.2024, 00 Uhr\u2009–\u200917.5.2024, 00 Uhr",
    ],
    [
      "fractional seconds",
      "de-AT",
      { minute: "numeric", second: "numeric", fractionalSecondDigits: 2 },
      ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
      "15.5.2024, 00:00,00\u2009–\u200917.5.2024, 00:00,00",
    ],
    [
      "a style with an hour cycle",
      "de-AT",
      { timeStyle: "short", hourCycle: "h23" },
      ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
      "15.5.2024, 00:00\u2009–\u200917.5.2024, 00:00",
    ],
    [
      "the Hebrew calendar",
      "en-GB",
      { dateStyle: "medium", calendar: "hebrew" },
      ["2024-05-15T00:00:00Z", "2024-05-17T00:00:00Z"],
      "7\u2009–\u20099 Iyar 5784",
    ],
  ];
  // cspell:enable

  for (const [name, tag, options, [start, end], text] of engineOptions)
    it(`should write ${tag}'s range with ${name} with CLDR's thin spaces`, async () => {
      const loaded = await packed(yuga, tag);

      expect(
        loaded.interval(loaded.utc(start), loaded.utc(end)).locale(tag).formatRange(options)
      ).toBe(text);
    });

  // NOTE: A region follows CLDR's parent locale (`en-KE` is `en-001`'s, `es-GT` is `es-419`'s,
  // `pt-AO` is `pt-PT`'s), not its language's.
  // cspell:disable
  const viaParent: [tag: string, style: string, pair: string, text: string][] = [
    ["en-KE", "dt-medium-short", "sameYear", "15 May 2024, 10:00 – 3 Aug 2024, 12:00"],
    ["en-DE", "dt-medium-short", "sameYear", "15 May 2024, 10:00 – 3 Aug 2024, 12:00"],
    ["en-001", "dt-medium-short", "sameYear", "15 May 2024, 10:00 am – 3 Aug 2024, 12:00 pm"],
    ["es-GT", "dt-medium-short", "sameYear", "15/05/2024, 10:00 a. m. – 3/08/2024, 12:00 p. m."],
    ["pt-AO", "dt-medium-short", "sameYear", "15/05/2024, 10:00 – 03/08/2024, 12:00"],
    ["zh-Hant-MO", "d-full", "sameYear", "15/5/2024（星期三） 至 3/8/2024（星期六）"],
    ["fr-TN", "dt-medium-short", "sameYear", "15 mai 2024, 10:00 AM – 3 août 2024, 12:00 PM"],
  ];
  // cspell:enable

  for (const [tag, style, pair, text] of viaParent)
    it(`should write ${tag}'s ${style} range of ${pair} as CLDR does with the pack of its parent locale`, async () => {
      const [start, end] = pairs[pair]!;

      const loaded = await packed(yuga, tag);

      expect(
        spaces(
          loaded.interval(loaded.utc(start), loaded.utc(end)).locale(tag).formatRange(styles[style])
        )
      ).toBe(spaces(text));
    });

  const every = (tag: string) =>
    Object.values(pairs).flatMap(([start, end]) =>
      Object.values(styles).map((style) =>
        yuga.interval(yuga.utc(start), yuga.utc(end)).locale(tag).formatRange(style)
      )
    );

  it("should write a pack's thin spaces after a range was written without the pack", async () => {
    const write = Intl.DateTimeFormat.prototype.formatRange;
    // NOTE: An engine that writes plain spaces around the dash (Chromium's `en-GB`).
    const engine = vi
      .spyOn(Intl.DateTimeFormat.prototype, "formatRange")
      .mockImplementation(function (this: Intl.DateTimeFormat, start, end) {
        return write.call(this, start, end).replaceAll("\u2009", " ");
      });
    const rangeOf = (factory: typeof yuga): string =>
      factory
        .interval(factory.utc("2024-05-15"), factory.utc("2024-08-03"))
        .locale("en-GB")
        .formatRange({ dateStyle: "long", timeZone: "Pacific/Chatham" });
    const loaded = await packed(yuga, "en-GB");

    expect(rangeOf(yuga)).toBe("15 May – 3 August 2024");
    expect(rangeOf(loaded)).toBe("15 May\u2009–\u20093 August 2024");
    expect(rangeOf(yuga)).toBe("15 May – 3 August 2024");
    engine.mockRestore();
  });

  it("should read the thin spaces of a tag's language, not of its private use part", () => {
    // NOTE: `gb` of `en-x-gb` isn't a region.
    expect(every("en-x-gb")).toEqual(every("en"));
    expect(every("en-x-gb")).not.toEqual(every("en-GB"));
  });

  it("should have a pack of patterns for every language it lists", async () => {
    const loaders = rangeLoaders;
    const tags = Object.keys(loaders);

    expect(tags).toHaveLength(290);

    const packs = await Promise.all(
      tags.map(async (tag) => [tag, (await loaders[tag]!()).default.range])
    );

    const wrong = (packs as [string, Record<string, string>][]).flatMap(([tag, range]) =>
      Object.entries(range)
        // NOTE: The patterns are for a format (`.Ms`, `y1M3d1`), by where the dates differ, the
        // others are the names of a field (`5`: months), `n` (digits), `c` (calendar), `cl` (the locale the
        // calendar is CLDR's of) and a day
        // period's per format (`P.s`).
        .filter(
          ([key, value]) =>
            typeof value !== "string" ||
            // cspell:disable-next-line
            !/^(\.[FLMS]?[slmf]?[hH]?(@\w+)?|([EGyMBdhHjmsfz][1-5]?)+(@\w+)?|[0-9A-Z][.\w]*|cl|[nctx])$/.test(
              key
            ) ||
            // NOTE: A format's patterns are up to seven between `|`, `~` is the one before it.
            // cspell:disable-next-line
            (/^[.EGyMBdhHjmsfz]/.test(key) &&
              (value.split("|").length > 7 ||
                value.split("|").some((part, at, all) => part === "~" && !all[at - 1])))
        )
        .map(([key]) => `${tag} ${key}`)
        .concat(Object.keys(range).length ? [] : [`${tag} is empty`])
    );

    expect(wrong).toEqual([]);
  });

  // NOTE: A locale's formatters are kept by its tag: every pack here has a tag of its own.
  let packs = 0;
  const uniquely = (pack: Pack, tag: string) => {
    const name = `${tag}-x-pack${packs++}`;

    yuga.define({ locales: { [name]: pack } });

    return name;
  };

  // NOTE: Chromium's, Firefox's and Safari's English has plain spaces around the dash where CLDR
  // writes thin ones: a pack's `t` is what makes them thin (Node.js's text is thin already, the others
  // are compared with the engine's own text).
  const thin = "\u2009–\u2009";
  const thinRange = (
    tag: string,
    t: string | undefined,
    options: Intl.DateTimeFormatOptions,
    pair: keyof typeof pairs
  ) => {
    const [start, end] = pairs[pair]!;

    return yuga
      .interval(yuga.utc(start), yuga.utc(end))
      .locale(uniquely({ write: dateWriter, range: t === undefined ? {} : { t } }, tag))
      .formatRange(options);
  };
  const rawRange = (tag: string, options: Intl.DateTimeFormatOptions, pair: keyof typeof pairs) => {
    const [start, end] = pairs[pair]!;

    return new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC" }).formatRange(
      Date.parse(start),
      Date.parse(end)
    );
  };
  const month = { month: "short", day: "numeric" } as const;
  const clock = { hour: "numeric", minute: "numeric" } as const;
  // NOTE: The text with its dash between thin spaces, from the engine's own.
  const dashed = (text: string) => text.replace(/[ \u2009]–[ \u2009]/, thin);

  // NOTE: One-digit days and months whose short and long names differ: the dates above can't tell
  // the widths apart.
  // cspell:disable
  // prettier-ignore
  it.each<[tag: string, days: [string, string], options: Intl.DateTimeFormatOptions, text: string]>([
    ["ja", ["03-05", "03-09"], { month: "short", day: "numeric" }, "03/05～03/09"],
    ["ja", ["03-05", "03-20"], { year: "numeric", month: "long", day: "numeric" }, "2027/03/05～2027/03/20"],
    ["en-001", ["11-15", "11-17"], { dateStyle: "long" }, "15–17 November 2027"],
    ["en-001", ["03-05", "03-09"], { year: "numeric", month: "long", day: "numeric" }, "5–9 March 2027"],
    ["fr-CA", ["11-15", "11-17"], { dateStyle: "full" }, "lundi 15 novembre – mercredi 17 novembre 2027"],
    ["fr-CA", ["03-05", "03-09"], { hour: "numeric", minute: "2-digit" }, "2027-03-05 10 h 00 – 2027-03-09 12 h 00"],
    ["ar", ["03-05", "03-05"], { dateStyle: "medium" }, "05\u200f/03\u200f/2027"],
    ["pt-PT", ["03-05", "03-09"], { month: "short", day: "numeric" }, "05/03 – 09/03"],
  ])("prints CLDR's widths of days and months in %s (%j, %j)", async (tag, [first, last], options, text) => {
    const name = registerPack((await rangeLoaders[tag]!()).default, tag);
    const range = yuga.interval(yuga.utc(`2027-${first}T10:00Z`), yuga.utc(`2027-${last}T12:00Z`));

    expect(spaces(range.locale(name).formatRange(options))).toBe(text);
  });
  // cspell:enable

  describe("thin spaces", () => {
    it("should write the dash as the engine does without a pack's `t`", () => {
      expect(thinRange("en", undefined, month, "sameYear")).toBe(rawRange("en", month, "sameYear"));
    });

    it("should write the dash between thin spaces where the default digit says so", () => {
      expect(thinRange("en", `0${"7".repeat(600)}`, month, "sameYear")).toBe(
        dashed(rawRange("en", month, "sameYear"))
      );
      expect(thinRange("en", `0${"7".repeat(600)}`, month, "sameYear")).toContain(thin);
    });

    it("should write thin spaces only for the places the digit has a bit for", () => {
      // NOTE: A date's digit has the year 1, the month 2 and the day 4.
      expect(thinRange("en", only(0, 7, 2), month, "sameYear")).toContain(thin);
      expect(thinRange("en", only(0, 7, 2), month, "sameMonth")).toBe(
        rawRange("en", month, "sameMonth")
      );
      expect(thinRange("en", only(0, 7, 4), month, "sameMonth")).toContain(thin);
    });

    it("should read the places of a time from the day period, hour and minute bits", () => {
      // NOTE: A time's digit has the day period 1, the hour 2 and the minute 4.
      expect(thinRange("en", only(0, 544, 1), clock, "sameDayAmPm")).toContain(thin);
      expect(thinRange("en", only(0, 544, 6), clock, "sameDayAmPm")).toBe(
        rawRange("en", clock, "sameDayAmPm")
      );
    });

    it("should write the dash of a date with a time between thin spaces by F", () => {
      const both = { ...month, ...clock };

      expect(thinRange("en", "10", both, "sameYear")).toContain(thin);
      expect(thinRange("en", "00", both, "sameYear")).toBe(rawRange("en", both, "sameYear"));
    });

    it("should look a key up by the hour cycle, seconds, time zone name, day period and fractions", () => {
      const options: [
        tag: string,
        key: number,
        options: Intl.DateTimeFormatOptions,
        pair?: keyof typeof pairs,
      ][] = [
        ["en", 552, { ...clock, second: "numeric" }],
        ["en", 556, { timeStyle: "long" }],
        ["en", 521, { minute: "numeric", second: "numeric", fractionalSecondDigits: 2 }],
        ["en", 530, { hour: "numeric", dayPeriod: "long" }, "sameDayPm"],
      ];

      for (const [tag, key, option, pair = "sameDayAmPm"] of options) {
        expect(thinRange(tag, only(0, key, 7), option, pair)).toContain(thin);
        expect(thinRange(tag, only(0, key + 1, 7), option, pair)).toBe(rawRange(tag, option, pair));
      }
    });

    it("should look a date's key up by the weekday, era, year, month, day, style and calendar", () => {
      const options: [key: number, options: Intl.DateTimeFormatOptions][] = [
        [89, { weekday: "long", month: "long", day: "numeric" }],
        [36, { era: "short", year: "numeric", month: "short" }],
        [14, { year: "numeric", month: "2-digit" }],
        [121, { dateStyle: "long" }],
        [246, { dateStyle: "medium", calendar: "hebrew" }],
        [494, { dateStyle: "medium", calendar: "buddhist" }],
      ];

      for (const [key, option] of options) {
        expect(thinRange("en", only(0, key, 2), option, "sameYear")).toContain(thin);
        expect(thinRange("en", only(0, key + 1, 2), option, "sameYear")).toBe(
          rawRange("en", option, "sameYear")
        );
      }
    });
  });

  describe("options with a key of their own", () => {
    const [start, end] = ["2024-05-15T09:05:00Z", "2024-05-15T16:30:00Z"] as const;
    const spaced = (range: Record<string, string>, options: Intl.DateTimeFormatOptions) =>
      spaces(
        yuga
          .interval(yuga.utc(start), yuga.utc(end))
          .locale(uniquely({ write: dateWriter, range }, "en"))
          .formatRange(options)
      );

    it("should write a time zone name with the pattern of its key", () => {
      expect(
        spaced(
          { j1m1z3: "|||H:N Z → H:N Z" },
          { hour: "numeric", minute: "numeric", timeZoneName: "short" }
        )
      ).toBe("9:05 UTC → 4:30 UTC");
    });

    it("should write an era, the fractional seconds and a day period of the options", () => {
      expect(spaced({ G4y1: "|||G 1" }, { era: "long", year: "numeric" })).toBe("Anno Domini 2024");
      expect(
        spaced(
          { m1s1f2: "|||N:S.F – N:S.F" },
          { minute: "numeric", second: "numeric", fractionalSecondDigits: 2 }
        )
      ).toBe("05:00.00 – 30:00.00");
      expect(spaced({ Bj1: "|||H P → H P" }, { hour: "numeric", dayPeriod: "long" })).toBe(
        "9 in the morning → 4 in the afternoon"
      );
    });

    it("should write the months of a date alone", () => {
      expect(spaced({ M3: "|||9 – 9" }, { month: "short" })).toBe("May – May");
      expect(spaced({ M4: "|||0 – 0" }, { month: "long" })).toBe("May – May");
    });

    it("should take the calendar of the options over the pack's", () => {
      expect(
        spaced(
          { c: "gregory", "y1M1d1@hebrew": "|||1" },
          { year: "numeric", month: "numeric", day: "numeric", calendar: "hebrew" }
        )
      ).toBe("5784");
    });

    it("should take the numbering system of the options over the pack's", () => {
      expect(
        spaced(
          { n: "arab", c: "gregory", y1M1d1: "|||1/3/D" },
          { year: "numeric", month: "numeric", day: "numeric", numberingSystem: "latn" }
        )
      ).toBe("2024/5/15");
    });
  });

  it("should write the engine's own text for options a pattern doesn't know", async () => {
    const [start, end] = pairs["sameDayPm"]!;
    const loaders = rangeLoaders;
    const text = async (tag: string, options: Intl.DateTimeFormatOptions) =>
      spaces(
        yuga
          .interval(yuga.utc(start), yuga.utc(end))
          .locale(registerPack((await loaders[tag]!()).default, tag))
          .formatRange(options)
      );
    const engine = (tag: string, options: Intl.DateTimeFormatOptions) =>
      spaces(
        new Intl.DateTimeFormat(tag, {
          timeZone: "UTC",
          ...options,
        }).formatRange(Date.parse(start), Date.parse(end))
      );

    const unknown = <[string, Intl.DateTimeFormatOptions][]>[
      ["de", { minute: "numeric" }],
      ["bg", { minute: "numeric" }],
      ["hi-Latn", { hour: "numeric", dayPeriod: "short" }],
      ["de", { hour: "numeric", minute: "2-digit", timeZoneName: "short" }],
      ["en", { year: "numeric", era: "short" }],
      ["en", { hour: "numeric", minute: "2-digit", hourCycle: "h23" }],
      ["en", { hour: "numeric", minute: "2-digit", hour12: false }],
      ["en", { dateStyle: "long", calendar: "buddhist" }],
    ];

    expect(await Promise.all(unknown.map(([tag, options]) => text(tag, options)))).toEqual(
      unknown.map(([tag, options]) => engine(tag, options))
    );
  });

  it("should not throw on an option value Intl doesn't take with a pack", () => {
    expect(spaces(own("en", "sameMonth", { month: "bad" as "long" }, { ".M": "||D–D 5 1" }))).toBe(
      spaces(own("en", "sameMonth", { dateStyle: "medium" }))
    );
  });

  it("should read `~` as the pattern before it, and an empty place as no pattern", () => {
    const range = { ".M": "||D–D 5 1|~|~", y1M1d1: "|D/3|~" };

    expect(spaces(own("en", "sameMonth", { dateStyle: "medium" }, range))).toBe("15–17 May 2024");
    expect(spaces(own("en", "sameDayPm", { dateStyle: "medium" }, range))).toBe("15–15 May 2024");
    expect(own("en", "sameYear", {}, range)).toBe("15/5");
    expect(own("en", "diffYear", {}, range)).toBe(own("en", "diffYear", {}));
  });

  it("should write a month and a weekday alone with `7` and `8`, without the case of a date", () => {
    const range = { y1M4: "||7 1", E4M4d1: "||8 D. 6–8 D. 6" };

    expect(own("fi", "sameMonth", { year: "numeric", month: "long" }, range)).toBe("toukokuu 2024");
    expect(own("fi", "sameMonth", { weekday: "long", month: "long", day: "numeric" }, range)).toBe(
      "keskiviikko 15. toukokuuta–perjantai 17. toukokuuta"
    );
  });

  it("should write the digits and calendar of a pack's `n` and `c`", () => {
    expect(spaces(own("en", "sameMonth", { dateStyle: "medium" }, { ".M": "||D–D 5 1" }))).toBe(
      "15–17 May 2024"
    );
    expect(
      spaces(own("en", "sameMonth", { dateStyle: "medium" }, { ".M": "||D–D 5 1", n: "arab" }))
    ).toBe("١٥–١٧ May ٢٠٢٤");
    expect(
      spaces(own("en", "sameMonth", { dateStyle: "medium" }, { ".M": "||D–D 5 1", c: "buddhist" }))
    ).toBe("15–17 May 2567");
  });

  it("should write a pack's names instead of the engine's, a format's own first", () => {
    const range = {
      ".s": "|||H.N P – H.N P|H.N P",
      P: "AM>morning|PM>evening",
    };

    expect(spaces(own("en", "sameDayAmPm", { timeStyle: "short" }, range))).toBe(
      "9.05 morning – 2.30 evening"
    );
    expect(spaces(own("en", "sameDayPm", { timeStyle: "short" }, range))).toBe("2.05 evening");
    expect(
      spaces(own("en", "sameDayPm", { timeStyle: "short" }, { ...range, "P.s": "PM>night" }))
    ).toBe("2.05 night");
    expect(
      spaces(own("en", "sameDayPm", { timeStyle: "short" }, { ...range, "P.s": "AM>night" }))
    ).toBe("2.05 PM");
  });

  it("should write AM or PM by the hour with `Q`, whatever day period the engine has for it", () => {
    const range = { ".s": "|||H.N Q – H.N Q|H.N Q", Q: "AM>am|PM>pm" };

    expect(spaces(own("hi", "sameDayAmPm", { timeStyle: "short" }, range))).toBe(
      "9.05 am – 2.30 pm"
    );
    expect(spaces(own("hi", "sameDayPm", { timeStyle: "short" }, range))).toBe("2.05 pm");
    expect(spaces(own("hi", "sameDayPm", { timeStyle: "short" }, { ".s": range[".s"] }))).toBe(
      "2.05 PM"
    );
  });

  it("should write a month's name as it stands with a year with `7`, not as it stands with a day", () => {
    const options = { year: "numeric", month: "long" } as const;

    expect(own("ru", "sameMonth", options, { y1M4: "||7 1 г." })).toBe("май 2024 г.");
    expect(own("ru", "sameMonth", options, { y1M4: "||6 1 г." })).toBe("мая 2024 г.");
  });

  it("should key the patterns by the minute and second, the hour cycle and no fields", () => {
    const range = {
      h1m2s2: "||||||H.N.S–S",
      h1m2: "|||||H.N–N",
      H1m2: "||J.N",
      y1M1d1: "||D/3/1",
    };

    expect(
      own(
        "en",
        "sameMinute",
        { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true },
        range
      )
    ).toBe("10.00.05–40");
    expect(
      own(
        "en",
        "sameMinute",
        { hour: "numeric", minute: "2-digit", second: "2-digit", hourCycle: "h12" },
        range
      )
    ).toBe("10.00.05–40");
    expect(
      own(
        "en",
        "sameDayAm",
        { hour: "numeric", minute: "2-digit", hourCycle: "h23" },
        { ...range, H1m2: "||J.N|J.N" }
      )
    ).toBe(own("en", "sameDayAm", { hour: "numeric", minute: "2-digit", hourCycle: "h23" }));
    expect(own("en", "sameMonth", {}, range)).toBe("15/5/2024");
  });

  it("should write the engine's text for a style with an hour cycle and for a numbering system of the options", () => {
    const range = { ".Ms": "||||J–J", ".M": "||D–D 5 1" };

    for (const options of <Intl.DateTimeFormatOptions[]>[
      { dateStyle: "medium", timeStyle: "short", hour12: true },
      { dateStyle: "medium", timeStyle: "short", hourCycle: "h23" },
      { dateStyle: "medium", numberingSystem: "arab" },
    ])
      expect(own("en", "sameDayAm", options, range)).toBe(own("en", "sameDayAm", options));
  });

  it("should leave a format without a day period to the engine, and keep at most a thousand formatters", () => {
    expect(
      spaces(
        own(
          "en",
          "sameDayAm",
          { hour: "numeric", minute: "2-digit", hourCycle: "h23" },
          { H1m2: "||||J P" }
        )
      )
    ).toBe("09:05 – 11:30");

    const named = Intl.supportedValuesOf("timeZone");
    const texts = named.map((timeZone) =>
      asValid(
        yuga
          .interval(yuga.utc(pairs["sameMonth"]![0]), yuga.utc(pairs["sameMonth"]![1]))
          .tz(timeZone)
      )
        .locale(withPack({ ".M": "||D–D 5 6 X" }))
        .formatRange({ dateStyle: "medium" })
    );

    expect(named.length).toBeGreaterThan(333);
    expect(texts.every((text) => text.startsWith("1"))).toBe(true);
  });

  it("should quote a character of a pattern with a backslash, write the first of a field as the start's", () => {
    expect(
      spaces(own("en", "sameMonth", { dateStyle: "medium" }, { ".M": "||\\D=D \\5 5, 1" }))
    ).toBe("D=15 5 May, 2024");
    expect(spaces(own("en", "sameMonth", { dateStyle: "medium" }, { ".M": "||D–D" }))).toBe(
      "15–17"
    );
  });

  it("should leave the text of Arabic's day periods and dates with plain spaces", async () => {
    const text = await written("ar", "t-short", "sameDayPm");

    expect(text).toBe("2:05–4:30 م");
    expect(text).not.toContain("\u00A0");
  });

  it("should write the engine's own text for a format and dates its pack has no pattern for", async () => {
    // NOTE: English's pack has patterns where engines differ: a range of seconds has none.
    const [start, end] = ["2024-05-15T10:00:10Z", "2024-05-15T10:00:40Z"];
    const pack = (await rangeLoaders["en"]!()).default;

    expect(
      spaces(
        yuga
          .interval(yuga.utc(start), yuga.utc(end))
          .locale(registerPack(pack))
          .formatRange({ timeStyle: "medium" })
      )
    ).toBe(
      spaces(
        new Intl.DateTimeFormat("en", {
          timeZone: "UTC",
          timeStyle: "medium",
        }).formatRange(Date.parse(start), Date.parse(end))
      )
    );
  });

  it("should load the pack of the tag itself, its language's when it has none", async () => {
    const loaded = yuga.locale("en-GB", [(await import("@/locale/date/en-GB.js")).default]);
    const taiwan = yuga.locale("zh-TW", [(await import("@/locale/date/zh-Hant.js")).default]);

    const gb = loaded.interval(
      loaded.utc("2024-05-15T10:00:00Z"),
      loaded.utc("2024-05-17T12:00:00Z")
    );

    expect(loaded.locales["en-gb"]?.range).toEqual(
      (await import("@/locale/date/en-GB.js")).default.range
    );
    expect(taiwan.locales["zh-tw"]?.range).toEqual(
      (await import("@/locale/date/zh-Hant.js")).default.range
    );
    expect(
      spaces(gb.locale("en-GB").formatRange({ dateStyle: "medium", timeStyle: "short" }))
    ).toBe("15 May 2024, 10:00 – 17 May 2024, 12:00");
  });

  it("should load Arabic's own pack for `ar`, not Egyptian Arabic's", async () => {
    const loaded = yuga.locale("ar", [(await import("@/locale/date/ar.js")).default]);

    expect(loaded.locales["ar"]?.range).toEqual(
      (await import("@/locale/date/ar.js")).default.range
    );
    expect(loaded.locales["ar"]?.range).not.toEqual(
      (await import("@/locale/date/ar-EG.js")).default.range
    );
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
        spaces(
          yuga
            .interval(yuga.utc(start), yuga.utc(end))
            .locale(tag)
            .formatRange({ dateStyle: "full", timeStyle: "short" })
        )
      ).toBe(spaces(expected));
    }
  });
});

describe("Output", () => {
  const value = newYork("2024-05-15T10:00", "2024-05-17T12:00");
  const invalid = yuga.interval("2024-05-17", "2024-05-15");

  it("should write ISO 8601 in UTC with toISOString, and both ends' text with toString and toJSON", () => {
    const written =
      "2024-05-15T10:00:00-04:00[America/New_York]/2024-05-17T12:00:00-04:00[America/New_York]";

    expect(value.toISOString()).toBe("2024-05-15T14:00:00.000Z/2024-05-17T16:00:00.000Z");
    expect(value.toJSON()).toBe(written);
    expect(JSON.stringify({ value })).toBe(`{"value":"${written}"}`);
    expect(String(value)).toBe(written);
    expect(yuga.interval(value.toISOString()).isSame(value)).toBe(true);
    expect(invalid.toJSON()).toBeNull();
    expect(JSON.stringify({ invalid })).toBe('{"invalid":null}');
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
        const local = asValid(value.tz(zone)).locale(locale);

        // NOTE: Arabic's no-break spaces (Apple's) are plain ones, CLDR's.
        const own = (format: Intl.DateTimeFormatOptions) =>
          new Intl.DateTimeFormat(locale, { timeZone: zone, ...format })
            .formatRange(+value.start, +value.end)
            .replaceAll(locale.startsWith("ar") ? "\u00A0" : "\uE000", " ");

        expect(spaces(local.formatRange())).toBe(spaces(own({ dateStyle: "medium" })));

        for (const option of options)
          expect(spaces(local.formatRange(option))).toBe(spaces(own(option)));
      }
    }

    expect(spaces(value.formatRange())).toBe("May 15 – 17, 2024");
    expect(spaces(value.locale("fr").formatRange())).toBe("15–17 mai 2024");
    expect(
      spaces(
        asValid(value.withEnd(yuga.tz("2024-06-02", "America/New_York")))
          .locale("fr")
          .formatRange()
      )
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
      spaces(new Intl.DateTimeFormat("en", options).formatRange(+value.start, +value.end));
    const range = (options: Intl.DateTimeFormatOptions) => spaces(other.formatRange(options));
    const system = expected({ hour: "numeric", timeZone: undefined });
    const inOther = expected({ hour: "numeric", timeZone: zone });
    const inherited = <Intl.DateTimeFormatOptions>Object.create({ dateStyle: "full" });

    expect(system).not.toBe(inOther);

    for (let round = 0; round < 2; round++) {
      expect(range({ hour: "numeric", timeZone: undefined })).toBe(system);
      expect(range({ hour: "numeric" })).toBe(inOther);
      expect(range({ hour: "numeric", timeZone: undefined })).toBe(system);
      expect(range(inherited)).toBe(expected({ timeZone: zone }));
      expect(range({})).toBe(expected({ timeZone: zone }));
      expect(range({ dateStyle: "full" })).toBe(expected({ timeZone: zone, dateStyle: "full" }));
      expect(
        range({
          // @ts-expect-error an object that prints as "numeric"
          hour: { toString: () => "numeric" },
        })
      ).toBe(inOther);
    }
  });

  it("should format a range in the system's time zone", () => {
    // NOTE: `Intl` without a time zone is the system's (7:00 – 8:00 PM in New York).
    expect(spaces(yuga.interval(0, hour).formatRange({ timeStyle: "short" }))).toBe(
      spaces(new Intl.DateTimeFormat("en", { timeStyle: "short" }).formatRange(0, hour))
    );
  });

  it("should format a custom locale that isn't a BCP 47 tag in English", () => {
    yuga.define({ locales: { x_interval: { ...yuga.en, name: "x_interval" } } });

    const custom = value.locale("x_interval");

    expect(custom.localeName).toBe("x_interval");
    expect(spaces(custom.formatRange())).toBe("May 15 – 17, 2024");
    expect(spaces(custom.formatRange({ month: "long" }))).toBe("May");
    expect(value.formatRange({ timeZone: "Nowhere/Nope" })).toBe(value.formatRange());
  });

  it("should format the dates ICU can't write in a calendar in the Gregorian one", () => {
    // NOTE: V8's ICU throws an "Icu error" for Chinese dates past the year 80,000, others may not.
    const [start, end] = [Date.UTC(81_653, 10, 1), Date.UTC(81_654, 9, 15)];

    yuga.define({ locales: { "en-u-ca-chinese": { ...yuga.en, name: "en-u-ca-chinese" } } });

    const far = yuga.interval(start, end).tz("UTC").locale("en-u-ca-chinese");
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
      range.formatRange({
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

    expect(value.duration.asMilliseconds()).toBe(end - start);
    expect(value.end.diff(value.start, "day", true)).toBeCloseTo(
      wall(end).diff(wall(start), "days").as("days"),
      6
    );
    // NOTE: An object keeps its parts, a number of milliseconds would be balanced into months.
    expect(
      yuga.interval({ start: value.start, duration: { ms: value.length } }).isSame(value)
    ).toBe(true);
    expect(Duration.fromMillis(value.length).as("hours")).toBe(
      value.end.diff(value.start, "hour", true)
    );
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
  const exotic = [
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
      (name) =>
        name !== "constructor" &&
        name !== "$isIntervalClass" &&
        // NOTE: Properties take nothing, read in the next test.
        !Object.getOwnPropertyDescriptor(Object.getPrototypeOf(value), name)!.get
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
    type Value =
      | (typeof exotic)[number]
      | (typeof strings)[number]
      | (typeof sizes)[number]
      | boolean;
    const kinds = new Map<string, [Value[], Value[]]>(
      Object.entries<[Value[], Value[]]>({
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
              const result = (<(...args: Value[]) => Value | Iterable<Value>>receiver[name])(
                first,
                second
              );

              // NOTE: A generator runs on its first steps.
              if (result && typeof result === "object" && Symbol.iterator in result) {
                let count = 0;

                for (const _ of <Iterable<Value>>result) if (++count > 3) break;
              }
            }).not.toThrow();
          }
    });

    it("should read every property without a throw, and keep them read-only", () => {
      const prototype = Object.getPrototypeOf(value);

      for (const name of Object.getOwnPropertyNames(prototype)) {
        if (!Object.getOwnPropertyDescriptor(prototype, name)!.get) continue;

        for (const receiver of [value, invalid])
          expect(() => Reflect.get(receiver, name)).not.toThrow();
        expect(() => Object.assign(value, { [name]: 1 })).toThrow(TypeError);
      }
    });

    it("should read null options as none", () => {
      expect(value.end.diff(value.start, "day", <never>null)).toBe(60);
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
      ["iterate(1e-300, 'ms')", () => [...months.iterate(1e-300, "ms")]],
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
        expect(value.tz(zone).isValid()).toBe(false);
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
      expect(value.end.diff(value.start, "isoWeek")).toBe(value.end.diff(value.start, "week"));
      expect(value.splitBy(1, "isoWeek")).toHaveLength(value.splitBy(1, "week").length);
    });

    it("should count with a missing unit in milliseconds", () => {
      expect(value.count()).toBe(value.length);
      expect(value.count(<never>null)).toBe(value.length);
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

    const prototype = <typeof Yuga.prototype & Record<symbol, (() => string) | undefined>>(
      Yuga.prototype
    );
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

    expect(yuga.interval.xor([a, d]).map((part) => part.start.timeZoneId)).toEqual([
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

    expect(yuga.interval.xor([tokyo, paris, berlin]).map((part) => part.start.timeZoneId)).toEqual([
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

    expect(yuga.interval("2024-05-15T10:00:00+09:00[Japan]/12:00").toISOString()).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-15T03:00:00.000Z"
    );
  });

  it("should put the offset before the end's annotation", () => {
    expect(yuga.interval("2024-05-15T10:00:00+09:00/12:00+09:00[Japan]").isValid()).toBe(true);
    expect(yuga.interval("2024-05-15T10:00:00+09:00[Japan]/12:00[Japan]").toISOString()).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-15T03:00:00.000Z"
    );
  });

  it("should not split inside an annotation", () => {
    const text = "2024-05-15T10:00:00+02:00[Europe/Paris]/2024-05-16T10:00:00+02:00[Europe/Paris]";

    expect(yuga.interval(text).isValid()).toBe(true);
    expect(yuga.interval(text).toISOString()).toBe(
      "2024-05-15T08:00:00.000Z/2024-05-16T08:00:00.000Z"
    );
  });

  it("should not read an offset out of an annotation", () => {
    useSystemZone("America/New_York");

    expect(yuga.interval("2024-05-15T10:00:00[Zulu]/12:00").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z"
    );
  });
});

describe("interval mutation gaps (#285)", () => {
  it("should read a fraction of a year", () => {
    expect(
      yuga
        .interval({
          start: "2024-01-01T00:00:00Z",
          duration: { years: 0.5 },
        })
        .toISOString()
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
    expect(yuga.interval("2024-05-15T10:00:00+0200/12:00").toISOString()).toBe(
      "2024-05-15T08:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
    expect(yuga.interval("2024-05-15T10:00+02/12:00").toISOString()).toBe(
      "2024-05-15T08:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
  });

  it("should complete an end from the left", () => {
    useSystemZone("America/New_York");

    expect(yuga.interval("2024-05-15T10:00:00Z/2024-05-17").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T00:00:00.000Z"
    );
    // NOTE: Without an offset or zone in the start, the factory's for both ends.
    expect(yuga.interval("2024-05-15T10:00:00/2024-05-17").toISOString()).toBe(
      "2024-05-15T14:00:00.000Z/2024-05-17T04:00:00.000Z"
    );
    expect(yuga.interval("2024-05-15T10:00:00Z/16T10:00:00.1234").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-16T10:00:00.1234Z"
    );
    expect(yuga.interval("2024-05-15T10:00:00Z/+002024-05-17T00:00:00Z").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T00:00:00.000Z"
    );
    expect(yuga.interval("2024-05-15T10:00:00Z/-05-17").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-17T10:00:00.000Z"
    );
  });

  it("should keep the offset an end already has", () => {
    expect(yuga.interval("2024-05-15T10:00:00Z/12:00+02:00").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
  });

  it("should tell a duration from a month name", () => {
    expect(yuga.interval("Mon, 15 Apr 2024 10:00:00 +0000/2024-04-16T10:00:00Z").isValid()).toBe(
      true
    );
    expect(yuga.interval("2024-05-15T00:00:00Z/+P1D").toISOString()).toBe(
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
      yuga.interval(yuga("2024-05-15T10:00:00Z").tz("Asia/Tokyo"), yuga("2024-05-16T10:00:00Z")).end
        .timeZoneId
    ).toBe("Asia/Tokyo");
    expect(
      yuga.interval(yuga("2024-05-15T10:00:00Z").locale("fr"), yuga("2024-05-16T10:00:00Z")).end
        .localeName
    ).toBe("fr");
    expect(
      yuga.interval(yuga("2024-05-15T10:00:00Z").chronology("hebrew"), yuga("2024-05-16T10:00:00Z"))
        .end.calendarId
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

    // NOTE: The dash's thin spaces are CLDR's (an older engine writes plain ones), the words the engine's.
    expect(v.formatRange().replaceAll("\u2009", " ")).toBe(
      new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        calendar: "hebrew",
      })
        .formatRange(start.valueOf(), v.end.valueOf())
        .replaceAll("\u2009", " ")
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
type ZonedRule = Extract<
  Exclude<ReturnType<typeof yuga.recurrence>, yugaType.InvalidBrand>,
  { readonly kind: "zoned" }
>;
const starts = (list: ZonedRule) =>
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
    expect(starts(nightly({ exclude: [yuga.tz("2024-05-16 23:00", "Europe/Paris")] }))).toEqual([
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

  it("should have plain intervals of a day each for an all-day rule", () => {
    const holidays = allDays({});

    expect(
      holidays.between("2024-03-29T00:00+01:00", "2024-04-05T00:00+02:00").map(String)
    ).toEqual(["2024-03-30", "2024-03-31", "2024-04-01"]);
    expect(
      asValid(holidays)
        .intervals(<never>"2024-03-29T00:00", <never>"2024-04-05T00:00")
        .map(String)
    ).toEqual(["2024-03-30/2024-03-31", "2024-03-31/2024-04-01", "2024-04-01/2024-04-02"]);
  });

  it("should use an override's own length", () => {
    const list = nightly({
      overrides: [
        { date: yuga.tz("2024-05-15 23:00", "Europe/Paris"), duration: "P3D" },
        { date: yuga.tz("2024-05-17 23:00", "Europe/Paris"), duration: "PT30M" },
      ],
    }).intervals("2024-05-17T12:00+02:00", "2024-05-18T00:00+02:00");

    // NOTE: The long one from before the look-back goes first.
    expect(list.map((item) => [format(item.start), format(item.end)])).toEqual([
      ["2024-05-15 23:00+02:00", "2024-05-18 23:00+02:00"],
      ["2024-05-17 23:00+02:00", "2024-05-17 23:30+02:00"],
    ]);

    // NOTE: Without a duration of its own, the rule's occurrences have no interval.
    const single = nightly({
      duration: undefined,
      overrides: [{ date: yuga.tz("2024-05-16 23:00", "Europe/Paris"), duration: "PT2H" }],
    });

    expect(starts(single)).toEqual(["2024-05-16 23:00+02:00"]);
  });

  it("should read only the overridden occurrences of a rule without a duration", () => {
    const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");
    const sparse = yuga.recurrence(
      {
        frequency: "secondly",
        overrides: [
          { date: start.add(1, "second"), duration: "PT1H" },
          { date: start.add(1, "day"), duration: "PT1H" },
        ],
      },
      start
    );

    // NOTE: A walk over every second to the year 9999 would take days.
    expect(sparse.intervals(start, "9999-01-01")).toHaveLength(2);
    expect(sparse.intervals(start, start.add(1, "day"))).toHaveLength(1);
    expect(sparse.intervals(start, start.add(1, "day"), true)).toHaveLength(2);
  });

  it("should have none for a length of no time on a rule without a duration", () => {
    const start = yuga.tz("2024-01-01 09:00", "Europe/Paris");
    const zero = yuga.recurrence(
      { frequency: "daily", count: 3, overrides: [{ date: start, duration: "PT0S" }] },
      start
    );

    expect(zero.isValid()).toBe(true);
    expect(zero.intervals("2024-01-01", "2024-02-01")).toEqual([]);
  });

  it("should have none without a duration, and for a range it can't read", () => {
    const bare = rule.with({ duration: null });

    expect(asValid(bare).intervals("2024-05-15", "2024-05-30")).toEqual([]);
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
          asValid(
            item.start.add(
              <Exclude<ReturnType<typeof yuga.duration>, yugaType.InvalidBrand>>daily.duration()
            )
          ).valueOf()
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

    expect(asValid(point).intervals("2024-05-15T08:00Z", "2024-05-15T10:00Z")).toHaveLength(1);
    expect(asValid(point).intervals("2024-05-15T09:00Z", "2024-05-15T10:00Z")).toHaveLength(0);
    expect(asValid(point).intervals("2024-05-15T09:00Z", "2024-05-15T10:00Z", true)).toHaveLength(
      1
    );
  });

  it("should stop at `maximumOccurrences`", () => {
    const capped = rule.with({ maximumOccurrences: 2 });

    expect(asValid(capped).intervals("2024-05-15", "2025-05-15")).toHaveLength(2);
  });

  it("should keep the zone and locale of the rule", () => {
    const tokyo = rule.tz("Asia/Tokyo").locale("fr");
    const [first] = tokyo.intervals("2024-05-15", "2024-05-16");

    expect(first!.timeZoneId).toBe("Asia/Tokyo");
    expect(first!.localeName).toBe("fr");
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
        +DateTime.fromISO("2024-03-10T00:00", {
          zone: "America/New_York",
        }).plus({ hours: amount })
      );
    }
  });

  describe("ends with a missing part", () => {
    it("should be the start's date for an end of a `T` alone", () => {
      useSystemZone("America/New_York");

      expect(yuga.interval("2024-05-15T10:00:00Z/17T").toISOString()).toBe(
        "2024-05-15T10:00:00.000Z/2024-05-17T00:00:00.000Z"
      );
    });

    // NOTE: Temporal rejects an offset the time zone doesn't have at that time, the same as here.
    it("should read an end with its own time zone in that zone", () => {
      expect(() => Temporal.ZonedDateTime.from("2024-05-17T12:00+02:00[Japan]")).toThrow(
        RangeError
      );
      expect(() => Temporal.ZonedDateTime.from("2024-05-17T12:00+09:00[Japan]")).not.toThrow();
      expect(yuga.interval("2024-05-15T10:00:00+02:00/17T12:00[Japan]").toISOString()).toBe(
        "2024-05-15T08:00:00.000Z/2024-05-17T03:00:00.000Z"
      );
      expect(yuga.interval("2024-05-15T10:00:00+02:00/17T12:00+02:00[Japan]").isValid()).toBe(
        false
      );
      expect(yuga.interval("2024-05-15T10:00:00+09:00/17T12:00[Japan]").toISOString()).toBe(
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
      spaces(
        new Intl.DateTimeFormat(locale, {
          ...spec,
          timeZone,
          calendar,
        }).formatRange(new Date(start), new Date(end))
      );

    it("should format each call by its own options when options alternate", () => {
      const a: Intl.DateTimeFormatOptions = {
        month: "long",
        day: "numeric",
        era: "short",
      };
      const b: Intl.DateTimeFormatOptions = {
        month: "short",
        day: "2-digit",
        weekday: "long",
      };

      for (const spec of [a, b, a, b, { ...a }, { ...b }]) {
        expect(spaces(span.tz("UTC").formatRange(spec))).toBe(oracle("en", "UTC", undefined, spec));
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

        expect(spaces(v.formatRange())).toBe(oracle(locale, timeZone, calendar));
      }
    });

    it("should format the same after more distinct options than any cache could hold", () => {
      const v = span.tz("UTC");
      const early = [0, 1, 2, 3];
      const write = (index: number) => v.formatRange(options(index));

      for (const index of early)
        expect(spaces(write(index))).toBe(oracle("en", "UTC", undefined, options(index)));

      for (let index = 4; index < 1100; index++) write(index);

      for (const index of [...early, 1099, 600])
        expect(spaces(write(index))).toBe(oracle("en", "UTC", undefined, options(index)));
    });
  });
});

describe("interval isolation between factories", () => {
  it("adds intervals to the rules of its own factory only", () => {
    const earlier = typedFactory(core.with(recurrence));
    const installed = earlier.with(interval);
    const later = typedFactory(core.with([recurrence, <never>undefined]));

    expect(typeof installed.recurrence("FREQ=DAILY").intervals).toBe("function");
    expect("intervals" in earlier.recurrence("FREQ=DAILY")).toBe(false);
    expect("intervals" in later.recurrence("FREQ=DAILY")).toBe(false);
    expect(
      "intervals" in
        typedFactory(core.with([recurrence, <never>undefined])).recurrence("FREQ=DAILY")
    ).toBe(false);
    expect("interval" in earlier).toBe(false);
  });
});

describe("interval with instances of another factory", () => {
  const first = typedFactory(core.with(interval));
  const second = typedFactory(core.with([interval, <never>undefined]));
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
      mine.union(theirs),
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

describe("a pack's parent in an older ICU", () => {
  it("should write a range as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = typedFactory(olderCore.with(olderInterval)).locale("en-NU", [
        parentPack("ja-JP", "en-NU"),
      ]);
      const written = factory.interval(factory.utc("2024-03-01"), factory.utc("2024-03-05"));

      expect(written.formatRange({ month: "long", day: "numeric" })).toContain("～");
    });
  });
});

// NOTE: Node only, `vi.resetModules` loads no second copy in browser mode.
describe.runIf(isNode)("intervals of another copy of yugajs", () => {
  const here = typedFactory(core.with(interval));
  let there: typeof here;

  beforeAll(async () => {
    vi.resetModules();
    const [{ yuga: otherCore }, { interval: otherInterval }] = await Promise.all([
      import("@/index.js"),
      import("@/addons/interval/index.js"),
    ]);

    there = typedFactory(otherCore.with(otherInterval));
    vi.resetModules();
  });

  it("should answer for an interval of another copy as for its own", () => {
    const own = here.interval("2024-01-05T00:00Z", "2024-01-20T00:00Z");
    const other = there.interval("2024-01-01T00:00Z", "2024-01-10T00:00Z");
    const same = here.interval("2024-01-01T00:00Z", "2024-01-10T00:00Z");

    expect(here.isInterval(other)).toBe(true);
    expect(own.overlaps(other)).toBe(true);
    expect(own.engulfs(other)).toBe(own.engulfs(same));
    expect(own.union(other).toISOString()).toBe(own.union(same).toISOString());
    expect(here.interval.xor([own, other]).map((value) => value.toISOString())).toEqual(
      here.interval.xor([own, same]).map((value) => value.toISOString())
    );
  });

  it("should not take a lookalike or a hostile object as an interval", () => {
    const other = there.interval("2024-01-01", "2024-01-10");
    const revoked = Proxy.revocable({}, {});

    revoked.revoke();

    for (const value of [
      { start: other.start, end: other.end },
      Object.create(null),
      revoked.proxy,
      null,
      "2024-01-01/2024-01-10",
    ])
      expect(here.isInterval(value)).toBe(false);
  });
});

describe("interval length in the date's spellings", () => {
  // NOTE: `"date"` and `"D"` aren't units, `diff` has no difference in them.
  it.each(["date", "dates", "DATE"])("should be NaN for %s", (unit) => {
    const span = typedFactory(core.with(interval)).interval("2024-03-09T12:00", "2024-03-12T00:00");

    expect(span.end.diff(span.start, <never>unit)).toBeNaN();
  });
});

const texts = (intervals: readonly { toString(): string }[]) => intervals.map(String);

describe("microseconds and nanoseconds", () => {
  const a = yuga.utc("2024-05-15T10:00:00.000000500Z");
  const b = yuga.utc("2024-05-15T10:00:00.000000100Z");
  const anHour = yuga.interval(a, a.add(1, "h"));

  it("should compare the exact moments", () => {
    expect(anHour.contains(b)).toBe(false);
    expect(anHour.contains(a)).toBe(true);
    expect(anHour.contains(a.add(1, "h").subtract(1, "ns"))).toBe(true);
    expect(anHour.contains(a.add(1, "h"))).toBe(false);
    expect(anHour.isAfter(b)).toBe(true);
    expect(yuga.interval(a, b).isValid()).toBe(false);
    expect(yuga.interval(b, a).isEmpty()).toBe(false);
    expect(yuga.interval(a, a).isEmpty()).toBe(true);
    expect(yuga.interval(b, a).abuts(anHour)).toBe(true);
    expect(yuga.interval(b, a).overlaps(anHour)).toBe(false);
    expect(anHour.isSame(yuga.interval(b, a.add(1, "h")))).toBe(false);
  });

  it("should keep them in the intervals made from others", () => {
    const other = yuga.interval(b, a.add(1, "h"));

    expect(anHour.intersection(other)!.start.isSame(a)).toBe(true);
    expect(anHour.union(other).start.isSame(b)).toBe(true);
    expect(texts(other.difference(anHour))).toEqual([String(yuga.interval(b, a))]);
    expect(yuga.interval.merge([yuga.interval(a.subtract(1, "h"), b), anHour])).toHaveLength(2);
    expect(texts(yuga.interval(b, a.add(1, "h")).splitAt(a))).toEqual([
      String(yuga.interval(b, a)),
      String(anHour),
    ]);
  });

  it("should split, divide and measure them", () => {
    const parts = yuga.interval(a, a.add(1, "d").add(1, "ns")).splitBy(1, "d");

    expect(parts).toHaveLength(2);
    expect(parts[1]!.end.diff(parts[1]!.start, "ns")).toBe(1);
    expect(yuga.interval(a, a.add(3, "us")).splitBy(1, "us")).toHaveLength(3);
    expect(yuga.interval(a, a.add(3, "us")).splitBy(1000, "ns")).toHaveLength(3);
    expect(
      yuga
        .interval(a, a.add(10, "ns"))
        .divideEqually(3)
        .map((part) => part.end.diff(part.start, "ns"))
    ).toEqual([3, 4, 3]);
    expect(yuga.interval(a, a.add(3, "us")).count("us")).toBe(4);
    expect(yuga.interval(a, a.add(1, "ns")).count()).toBe(1);
    expect(yuga.interval(b, a).end.diff(yuga.interval(b, a).start, "ms", true)).toBeCloseTo(
      0.0004,
      12
    );
  });

  const moment = fc.bigInt({ min: 0n, max: 3_000_000n });
  const at = (nanoseconds: bigint) =>
    yuga.utc(new Temporal.Instant(nanoseconds).toZonedDateTimeISO("UTC"));

  test.prop([moment, moment, moment])("should order them as Temporal does", (x, y, z) => {
    const made = yuga.interval(at(x), at(y));

    expect(made.isValid()).toBe(x <= y);
    expect(made.contains(at(z))).toBe(x <= z && z < y);
    expect(made.isBefore(at(z))).toBe(x <= y && y <= z);
    expect(made.isAfter(at(z))).toBe(x <= y && z < x);
  });
});

describe("a rule's intervals in a range with nanoseconds", () => {
  const rule = typedFactory(core.with(recurrence, interval)).recurrence(
    { frequency: "daily", count: 3, duration: { hours: 1 } },
    asValid(core.utc("2024-05-15T10:00:00Z"))
  );

  it("should compare the exact bounds", () => {
    const end = "2024-05-15T11:00:00.000000500Z";

    expect(rule.intervals(end, "2024-05-15T12:00:00Z")).toHaveLength(0);
    expect(
      rule.intervals("2024-05-15T10:30:00.000000100Z", "2024-05-15T10:30:00.000000200Z")
    ).toHaveLength(1);
    expect(rule.intervals("2024-05-15T09:00:00Z", "2024-05-15T09:59:59.999999999Z")).toHaveLength(
      0
    );
    expect(rule.intervals("2024-05-15T09:00:00Z", "2024-05-15T10:00:00.000000001Z")).toHaveLength(
      1
    );
  });
});

describe("the length of an interval under a millisecond", () => {
  const nano = typedFactory(core.with(interval));

  it("should print every nanosecond and add back exactly", () => {
    const from = nano.utc("2024-01-31T10:00:00.123456789Z");
    const to = nano.utc("2026-03-01T09:00:00.000000001Z");
    const length = nano.interval(from, to).duration;

    expect(length.toISOString()).toBe("PT65660399.876543212S");
    expect(asValid(from.add(length)).toISOString()).toBe(to.toISOString());
  });

  it("should take a duration under a millisecond", () => {
    const start = nano.utc("2024-05-15T10:00:00Z");

    for (const value of [nano.duration(500, "us"), nano.duration({ microseconds: 500 })])
      expect(nano.interval({ start, duration: value }).end.toISOString()).toBe(
        "2024-05-15T10:00:00.0005Z"
      );
  });
});

describe("An interval to the end of a unit", () => {
  const whole = typedFactory(olderCore.with(olderInterval, bounds));
  const date = whole.utc("2024-05-15T10:20:30");
  const span = whole.interval(date.startOf("day"), date.endOf("day"));

  it("should end at the last nanosecond", () => {
    expect(span.toISOString()).toBe("2024-05-15T00:00:00.000Z/2024-05-15T23:59:59.999999999Z");
    expect(span.toString()).toBe(
      "2024-05-15T00:00:00+00:00[UTC]/2024-05-15T23:59:59.999999999+00:00[UTC]"
    );
    expect(span.count()).toBe(86400000);
    expect(span.count("day")).toBe(1);
    expect(span.contains(date.endOf("day").subtract(1, "ns"))).toBe(true);
    expect(span.contains(date.endOf("day"))).toBe(false);
  });
});

describe("steps of a duration under a millisecond", () => {
  const nano = typedFactory(core.with(interval));
  const start = nano.utc("2023-01-01T00:00:00Z");
  const span = nano.interval(start, start.add(2, "ms"));

  it("should cut as the number and unit do", () => {
    for (const step of [
      nano.duration(500, "us"),
      nano.duration(500_000, "ns"),
      nano.duration(0.5),
      nano.duration("PT0.0005S"),
      nano.duration({ microseconds: 500 }),
    ]) {
      expect(span.splitBy(step).map(String)).toEqual(span.splitBy(500, "us").map(String));
      expect([...span.iterate(step)]).toHaveLength(4);
    }
    expect(span.splitBy(500, "us")).toHaveLength(4);
    expect(span.splitBy(nano.duration(0))).toEqual([]);
    expect(span.splitBy({ days: 1e-15 })).toEqual([]);
  });

  it("should cut the same however the step is spelled", () => {
    for (const parts of [
      span.splitBy(0.5),
      span.splitBy(0.5, "ms"),
      span.splitBy({ ms: 0.5 }),
      span.splitBy({ milliseconds: 0.5 }),
      span.splitBy({ seconds: 0.0005 }),
      span.splitBy(nano.duration(0.5)),
    ])
      expect(parts.map(String)).toEqual(span.splitBy(500, "us").map(String));

    expect([...span.iterate(0.5)]).toHaveLength(4);
    expect(span.splitBy(1.5)).toHaveLength(2);
    expect(span.splitBy(1e-7)).toEqual([]);
  });

  it("should step by the nanosecond of a long duration", () => {
    for (const step of [
      nano.duration("PT100000H0.000000001S"),
      nano.duration({ hours: 100_000, nanoseconds: 1 }),
    ])
      expect(nano.interval({ start, duration: step }).end.nanosecond).toBe(1);
  });

  it("should take an instance without nanoseconds, of an older copy of the library", () => {
    const old = start.add(1, "ms");

    Reflect.deleteProperty(old, "$n");
    expect(span.contains(old)).toBe(true);
    expect(span.isBefore(old)).toBe(false);
  });
});

describe("add, subtract and interval", () => {
  const units = ["days", "weeks", "months", "quarters", "years"] as const;
  const calendars = [
    "iso8601",
    "persian",
    "hebrew",
    "chinese",
    "islamic-umalqura",
    "ethiopic",
    "japanese",
    "indian",
  ] as const;

  test.prop(
    [
      fc.integer({ min: -2_000_000_000, max: 4_000_000_000 }),
      fc.constantFrom(...zones),
      fc.constantFrom(...calendars),
      fc.constantFrom(...units),
      fc.double({ min: -40, max: 40, noNaN: true }),
    ],
    { numRuns: 300 }
  )("should give the same date", (seconds, zone, calendar, unit, amount) => {
    const start = asValid(yuga(seconds * 1e3).tz(zone)).chronology(calendar);
    const end = +yuga.interval({ start, duration: { [unit]: amount } }).end;
    const single = <"day">unit.slice(0, -1);

    expect(+asValid(start.add(amount, single))).toBe(end);
    expect(+asValid(start.subtract(-amount, single))).toBe(end);
    expect(+asValid(start.add(yuga.duration({ [unit]: amount })))).toBe(end);
    expect(+asValid(start.subtract(yuga.duration({ [unit]: -amount })))).toBe(end);
  });

  test.prop(
    [
      fc.integer({ min: -2_000_000_000, max: 4_000_000_000 }),
      fc.constantFrom(...zones),
      fc.constantFrom(...calendars),
      fc.record(
        {
          years: fc.double({ min: -5, max: 5, noNaN: true }),
          months: fc.double({ min: -30, max: 30, noNaN: true }),
          weeks: fc.double({ min: -9, max: 9, noNaN: true }),
          days: fc.double({ min: -50, max: 50, noNaN: true }),
          hours: fc.integer({ min: -50, max: 50 }),
          milliseconds: fc.double({ min: -5000, max: 5000, noNaN: true }),
        },
        { requiredKeys: ["months"] }
      ),
    ],
    { numRuns: 300 }
  )("should move by a duration of several parts alike", (seconds, zone, calendar, parts) => {
    // NOTE: Time alone with a part of a millisecond is cut by `add` and rounded by an interval.
    fc.pre(["years", "months", "weeks", "days"].some((key) => (<never>parts)[key] % 1));

    const start = asValid(yuga(seconds * 1e3).tz(zone)).chronology(calendar);
    const duration = yuga.duration(parts);

    expect(+asValid(start.add(duration))).toBe(+yuga.interval({ start, duration }).end);
    expect(+asValid(start.subtract(duration))).toBe(+yuga.interval({ end: start, duration }).start);
  });
});

// oxlint-disable-next-line typescript/no-restricted-types -- reads the reason of any value
const reasonOf = (value: unknown) => (<yugaType.Interval.Invalid>value).reason;

describe("an invalid interval", () => {
  const made = core.with(interval);
  it.each<[string, () => yugaType.Interval.Invalid | yugaType.Interval, yugaType.Interval.Reason]>([
    ["a start it can't read", () => made.interval("nope", "2024-01-01"), "unreadable"],
    ["an end it can't read", () => made.interval("2024-01-01", "nope"), "unreadable"],
    ["text that isn't an interval", () => made.interval("2024-01-01"), "unreadable"],
    [
      "a duration it can't read",
      () => made.interval({ start: "2024-01-01", duration: "nope" }),
      "unreadable",
    ],
    ["a duration alone", () => made.interval(<never>{ duration: { days: 1 } }), "unreadable"],
    [
      "an end before the start",
      () => made.interval("2024-02-01", "2024-01-01"),
      "end-before-start",
    ],
    [
      "a length past the range",
      () => made.interval({ start: "2024-01-01", duration: 9e15 }),
      "out-of-range",
    ],
    [
      "a duration out of range",
      () => made.interval({ start: "2024-01-01", duration: { years: 1e300 } }),
      "out-of-range",
    ],
    ["a number out of range", () => made.interval("2024-01-01", 9e15), "out-of-range"],
    [
      "a date in an unknown time zone",
      () => made.interval(made.tz("2024-01-01", "Nowhere/City"), "2024-02-01"),
      "unknown-zone",
    ],
  ])("should say why it is invalid: %s", (_, make, reason) => {
    expect(reasonOf(make())).toBe(reason);
  });

  it("should keep its reason through its methods", () => {
    const unread = made.interval("nope", "2024-01-01");
    const moved = <yugaType.Interval.Invalid>(
      (<object>(<yugaType.Interval>(<object>unread)).utc().locale("fr"))
    );

    expect(moved.reason).toBe("unreadable");
  });

  it("should have no reason when valid", () => {
    expect(reasonOf(made.interval("2024-01-01", "2024-01-02"))).toBeNull();
  });

  it("should give the fallback of `or` only when invalid", () => {
    const valid = made.interval("2024-01-01", "2024-01-02").or(null)!;
    const invalid = made.interval("2024-02-01", "2024-01-01");

    expect(valid.or(null)).toBe(valid);
    expect(invalid.or(valid)).toBe(valid);
    expect(invalid.or(null)).toBeNull();
  });
});

describe("an interval that keeps its wall clock", () => {
  // NOTE: Why the types say `keepLocalTime` may give an invalid interval: in a repeated hour the end
  // can read earlier than the start.
  it("should be invalid when the end reads before the start", () => {
    const made = core.with(interval);
    const night = made
      .interval(
        made.tz("2024-11-03T05:30Z", "America/New_York"),
        made.tz("2024-11-03T06:10Z", "America/New_York")
      )
      .or(null)!;

    expect(reasonOf(night.utc(true))).toBe("end-before-start");
    expect(reasonOf(night.tz("Europe/London", true))).toBe("end-before-start");
  });
});

// NOTE: Temporal's text has the moment to the nanosecond, the time zone and the calendar.
const exact = (date: yugaType.Yuga) => date.toTemporal().toString();

describe("An interval's text", () => {
  const places = [...zones, "America/Argentina/Buenos_Aires", "America/Indiana/Knox"];
  const calendars = [
    "iso8601",
    "gregory",
    "hebrew",
    "persian",
    "japanese",
    "islamic-umalqura",
  ] as const;

  // NOTE: From 1850, offsets with seconds (LMT) included, with nanoseconds.
  const moment = fc.record({
    epoch: fc.integer({ min: Date.UTC(1850, 0, 1), max: Date.UTC(2100, 0, 1) }),
    nanoseconds: fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 999_999 })),
    zone: fc.constantFrom(...places),
    calendar: fc.constantFrom(...calendars),
  });

  type Drawn = typeof moment extends fc.Arbitrary<infer T> ? T : never;

  const dateOf = ({ epoch, nanoseconds, zone, calendar }: Drawn) =>
    asValid(yuga.tz(epoch, zone).add(nanoseconds, "ns")).chronology(calendar);

  // NOTE: The end is in the start's time zone and calendar, the interval's.
  test.prop([moment, moment])("should be read back as the same interval", (first, second) => {
    const [a, b] = [dateOf(first), dateOf(second)];
    const value = asValid(a.isAfter(b) ? yuga.interval(b, a) : yuga.interval(a, b));
    const read = asValid(yuga.interval(value.toString()));

    expect([exact(read.start), exact(read.end)]).toEqual([exact(value.start), exact(value.end)]);
    expect(read.toString()).toBe(value.toString());
    expect(asValid(yuga.interval(value.toJSON())).toString()).toBe(value.toString());
  });

  it("should keep slashes in zone names, and move an end of another zone into the start's", () => {
    const start = "2024-05-15T10:00:00-03:00[America/Argentina/Buenos_Aires]";
    const written = `${start}/2024-05-16T10:00:00-03:00[America/Argentina/Buenos_Aires]`;

    expect(asValid(yuga.interval(written)).timeZoneId).toBe("America/Argentina/Buenos_Aires");
    expect(asValid(yuga.interval(written)).toString()).toBe(written);
    expect(
      asValid(yuga.interval(`${start}/2024-05-16T22:00:00+09:00[Asia/Tokyo]`)).toString()
    ).toBe(written);
  });

  it("should read a duration before or after a date with a time zone", () => {
    const date = "2024-05-15T10:00:00-04:00[America/New_York]";

    expect(asValid(yuga.interval(`${date}/PT1H`)).toString()).toBe(
      `${date}/2024-05-15T11:00:00-04:00[America/New_York]`
    );
    expect(asValid(yuga.interval(`PT1H/${date}`)).toString()).toBe(
      `2024-05-15T09:00:00-04:00[America/New_York]/${date}`
    );
  });

  // NOTE: Zone names with a `T`, a `Z`, a `P`, `+` or `-` (`America/Toronto`, `Etc/GMT+12`, `UTC`).
  it("should read every zone's text with a short end, a duration and a full end", () => {
    const names = [...Intl.supportedValuesOf("timeZone"), "UTC", "Etc/GMT+12", "Etc/GMT-14"];
    const wrong: string[] = [];

    for (const zone of names) {
      const start = asValid(yuga.tz("2024-05-15T10:00:00", zone));
      const later = start.add(2, "hour").toString();
      const twoDays = start.add(2, "day").toString();

      for (const [end, expected] of [
        ["12:00", later],
        ["15T12:00", later],
        [`12:00[${zone}]`, later],
        ["17", twoDays],
        [`17[${zone}]`, twoDays],
        ["PT2H", later],
        [later, later],
      ]) {
        const read = yuga.interval(`${start.toString()}/${end}`).or(null);

        if (read?.toString() !== `${start.toString()}/${expected}`)
          wrong.push(`${zone} ${end}: ${String(read)}`);
      }

      if (asValid(yuga.interval(`PT2H/${later}`)).toString() !== `${start.toString()}/${later}`)
        wrong.push(`${zone} PT2H/`);
    }

    expect(wrong).toEqual([]);
  });

  it("should carry the offset of a start with a calendar to a short end", () => {
    const start = "2024-05-15T10:00:00-04:00[America/Toronto][u-ca=hebrew]";

    expect(asValid(yuga.interval(`${start}/12:00`)).toString()).toBe(
      `${start}/2024-05-15T12:00:00-04:00[America/Toronto][u-ca=hebrew]`
    );
  });

  it("should read a date without a time with its time zone before a shortened end", () => {
    expect(asValid(yuga.interval("2024-05-15[America/Toronto]/17")).toString()).toBe(
      "2024-05-15T00:00:00-04:00[America/Toronto]/2024-05-17T00:00:00-04:00[America/Toronto]"
    );
  });

  it("should read an end without an offset or zone in the start's, short or full", () => {
    const start = "2024-05-15T10:00:00+02:00[Europe/Paris]";
    const paris = `${start}/2024-05-16T12:00:00+02:00[Europe/Paris]`;

    for (const form of [
      "2024-05-15T10:00[Europe/Paris]/16T12:00",
      "2024-05-15T10:00[Europe/Paris]/2024-05-16T12:00",
      `${start}/16T12:00`,
      `${start}/2024-05-16 12:00`,
    ])
      expect([form, yuga.interval(form).or(null)?.toString()]).toEqual([form, paris]);

    expect(yuga.interval("2024-05-15T10:00[Europe/Paris]/12:00").or(null)?.toString()).toBe(
      `${start}/2024-05-15T12:00:00+02:00[Europe/Paris]`
    );
    expect(yuga.interval("2024-05-15T10:00+09:00/2024-05-15T12:00").toISOString()).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-15T03:00:00.000Z"
    );
    expect(yuga.interval("2024-05-15T10:00Z[Europe/Paris]/2024-05-15T12:00").toISOString()).toBe(
      "2024-05-15T10:00:00.000Z/2024-05-15T10:00:00.000Z"
    );
    // NOTE: An end's own offset or zone is kept.
    for (const end of ["12:00+01:00", "2024-05-15T12:00+01:00", "12:00[Africa/Lagos]"])
      expect([end, yuga.interval(`${start}/${end}`).toISOString()]).toEqual([
        end,
        "2024-05-15T08:00:00.000Z/2024-05-15T11:00:00.000Z",
      ]);
  });

  it("should read a full date end at midnight in the start's zone or offset", () => {
    const paris = "2024-05-15T10:00:00+02:00[Europe/Paris]";

    for (const start of ["2024-05-15T10:00[Europe/Paris]", paris])
      expect(yuga.interval(`${start}/2024-05-17`).or(null)?.toString()).toBe(
        `${paris}/2024-05-17T00:00:00+02:00[Europe/Paris]`
      );
    for (const end of ["2024-05-17T00", "17 00"])
      expect(yuga.interval(`2024-05-15T10:00Z/${end}`).toISOString()).toBe(
        "2024-05-15T10:00:00.000Z/2024-05-17T00:00:00.000Z"
      );
    expect(yuga.interval("2024-05-15[Europe/Paris]/2024-05-17").or(null)?.toString()).toBe(
      "2024-05-15T00:00:00+02:00[Europe/Paris]/2024-05-17T00:00:00+02:00[Europe/Paris]"
    );
    expect(yuga.interval("2024-05-15T10:00+09:00/2024-05-17").toISOString()).toBe(
      "2024-05-15T01:00:00.000Z/2024-05-16T15:00:00.000Z"
    );
  });

  it("should take the zone's offset at the end across a clock change", () => {
    const start = "2024-11-02T10:00:00-04:00[America/New_York]";

    for (const end of ["03T12:00", "2024-11-03T12:00"])
      expect(yuga.interval(`${start}/${end}`).or(null)?.toString()).toBe(
        `${start}/2024-11-03T12:00:00-05:00[America/New_York]`
      );

    // NOTE: In the repeated hour, the start's offset where the zone has it then.
    const second = "2024-11-03T01:00:00-05:00[America/New_York]";

    expect(yuga.interval(`${second}/01:30`).or(null)?.toString()).toBe(
      `${second}/2024-11-03T01:30:00-05:00[America/New_York]`
    );
  });

  it("should give an end without a calendar the start's", () => {
    const start = "2024-05-15T10:00:00+02:00[Europe/Paris][u-ca=hebrew]";

    for (const end of ["12:00", "2024-05-15T12:00"])
      expect(yuga.interval(`${start}/${end}`).or(null)?.toString()).toBe(
        `${start}/2024-05-15T12:00:00+02:00[Europe/Paris][u-ca=hebrew]`
      );
  });

  // NOTE: Any text the factory reads without an offset or zone is wall-clock time in the start's.
  it("should keep the Z of a start whose time the end has", () => {
    for (const [input, expected] of <const>[
      ["2024-05-15T10:00Z[Europe/Paris]/17", "2024-05-15T10:00:00.000Z/2024-05-17T10:00:00.000Z"],
      ["2024-05-15T23:00Z[Europe/Paris]/16", "2024-05-15T23:00:00.000Z/2024-05-16T23:00:00.000Z"],
      [
        "2024-05-15T10:00Z[Europe/Paris]/13:00",
        "2024-05-15T10:00:00.000Z/2024-05-15T11:00:00.000Z",
      ],
      ["2024-05-15T10:00Z/17", "2024-05-15T10:00:00.000Z/2024-05-17T10:00:00.000Z"],
      // NOTE: An offset is only the start's, the end is at the same wall-clock time.
      [
        "2024-03-30T10:00+01:00[Europe/Paris]/31",
        "2024-03-30T09:00:00.000Z/2024-03-31T08:00:00.000Z",
      ],
    ])
      expect([input, asValid(yuga.interval(input)).toISOString()]).toEqual([input, expected]);
  });

  it("should read every form of an end in the start's zone", () => {
    useSystemZone("America/New_York");

    const loose = typedFactory(core.with(interval).with(isoExtension).with(lenientParse));
    const start = "2024-05-15T10:00:00+02:00";

    for (const end of [
      "2024-05-16T12:00",
      "2024-05-16T1200",
      "2024-05-16T12",
      "2024-05-16T12:00:00,0",
      "2024-W20-4T12:00",
      "2024-137T12:00",
      "20240516T1200",
      "20240516 1200",
      "2024-5-16 12:00",
      "16T1200",
      "16T12",
    ])
      expect([end, loose.interval(`${start}/${end}`).toISOString()]).toEqual([
        end,
        "2024-05-15T08:00:00.000Z/2024-05-16T10:00:00.000Z",
      ]);
    for (const end of ["T12:00", "T1200", "T12"])
      expect([end, loose.interval(`${start}/${end}`).toISOString()]).toEqual([
        end,
        "2024-05-15T08:00:00.000Z/2024-05-15T10:00:00.000Z",
      ]);
    // NOTE: An end with its own offset is read as written, what the factory can't read is invalid.
    for (const end of [
      "2024-05-16T12:00Z",
      "2024-05-16T12:00:00+05:30:15",
      "2024-05-16T10:00:00 garbage",
    ])
      expect([end, loose.interval(`${start}/${end}`).end.valueOf()]).toEqual([
        end,
        loose(end).valueOf(),
      ]);
  });

  it("should keep the end's own reading after an invalid start", () => {
    const value = yuga.interval("2024-05-15T10:00-04:00[Asia/Tokyo]/2024-05-16T12:00Z");

    expect([value.start.isValid(), value.end.isValid()]).toEqual([false, true]);
  });

  it("should split only at a slash outside an annotation, also in hostile text", () => {
    for (const hostile of ["]/".repeat(1e5), "/".repeat(1e5) + "]", "[/".repeat(1e5)])
      expect(yuga.interval(hostile).isValid()).toBe(false);
  });

  it("should need chronology to read another calendar", () => {
    const bare = typedFactory(core.with(interval));
    const written =
      "2024-05-15T10:00:00-04:00[America/New_York]/2024-05-16T10:00:00-04:00[America/New_York]";

    const hebrew = written.replaceAll("]", "][u-ca=hebrew]");

    for (const other of [
      hebrew,
      written.replace("]/", "][u-ca=hebrew]/"),
      `${written}[u-ca=hebrew]`,
    ]) {
      const read = bare.interval(other);

      expect([read.isValid(), (<{ reason: string }>(<object>read)).reason]).toEqual([
        false,
        "unknown-calendar",
      ]);
    }
    expect(yuga.interval(hebrew).toString()).toBe(hebrew);
  });

  it("should read an end as the factory reads its text", () => {
    const tokyo = typedFactory(core.with(interval).tz.default("Asia/Tokyo"));

    for (const [start, end] of [
      ["2024-05-15T10:00:00Z", "2024-05-16T10:00:00+02:00"],
      ["2024-05-15T10:00:00", "2024-05-16"],
      [
        "2024-05-15T10:00:00-04:00[America/New_York]",
        "2024-05-16T10:00:00-04:00[America/New_York]",
      ],
    ] as const)
      expect(tokyo.interval(`${start}/${end}`).toString()).toBe(
        `${tokyo(start).toString()}/${tokyo(end).toString()}`
      );
  });
});

/* oxlint-disable no-await-in-loop -- a language at a time, in a registry of its own */
// NOTE: In every engine: a pack's pattern and thin spaces aren't made for these, the engine's text.
describe("a date pack given to what it isn't made for", () => {
  it.each([
    ["zh", "zh-SG", { month: "long" }],
    ["fr", "fr-CA", { hour: "numeric" }],
    ["fr", "fr-CA", { dateStyle: "medium", timeStyle: "short" }],
    ["en", "en-CA", { dateStyle: "medium", timeStyle: "short" }],
    ["ar", "ar-MA", { minute: "2-digit" }],
    ["ar", "ar-u-nu-arab", { year: "2-digit", month: "narrow" }],
    ["zh", "zh-Latn", { month: "long" }],
  ] as const)("should write %s's pack for %s %o as without it", async (language, tag, choice) => {
    const { default: pack } = await rangeLoaders[language]!();
    const factory = typedFactory(core.with(localesAddon, interval));
    const [start, end] = [Date.UTC(2011, 9, 10, 9, 1), Date.UTC(2012, 9, 10, 11, 5)];
    const write = (packs: (typeof pack)[]) =>
      factory.locale(tag, packs).interval(start, end).formatRange(choice);

    expect(write([pack])).toBe(write([]));
  });

  // NOTE: Node.js only, a browser writes other text than Node.js, which a pack may change.
  it.skipIf(!isNode).each([
    ["de", "de", { hour: "numeric", hourCycle: "h11" }],
    ["ar", "ar", { timeStyle: "short", hourCycle: "h24" }],
    ["es", "es-NI-u-hc-h23", { dateStyle: "full", timeStyle: "medium" }],
    ["de", "de", { hour: "numeric", hourCycle: "h12", hour12: false }],
    ["fr", "fr", { dayPeriod: "long", hour: "numeric" }],
  ] as const)(
    "should write %s's pack in %s with %o as Node.js writes it",
    async (language, tag, choice) => {
      const { default: pack } = await rangeLoaders[language]!();
      const factory = typedFactory(core.with(localesAddon, interval));
      // NOTE: Midnight to one, and one date twice (equal to the hour).
      for (const [start, end] of [
        [Date.UTC(2024, 0, 5, 0, 5), Date.UTC(2024, 0, 5, 1, 5)],
        [Date.UTC(2024, 0, 5, 6, 5), Date.UTC(2024, 0, 5, 6, 6)],
      ] as const) {
        const write = (packs: (typeof pack)[]) =>
          factory
            .locale(tag, packs)
            .interval(start, end)
            .formatRange({ ...choice, timeZone: "UTC" });

        expect(write([pack])).toBe(write([]));
      }
    }
  );

  // NOTE: CLDR writes the dash between a date and its time without the thin spaces of the range's.
  // NOTE: Chromium has no data of `is`.
  const hasIcelandic = Intl.DateTimeFormat.supportedLocalesOf("is").length > 0;

  it.skipIf(!hasIcelandic)("should keep the thin spaces to the range's dash in is", async () => {
    const { default: pack } = await rangeLoaders["is"]!();
    const factory = typedFactory(core.with(localesAddon, interval));
    const written = factory
      .locale("is", [pack])
      .interval(Date.UTC(2011, 9, 10, 0, 30), Date.UTC(2012, 9, 10, 12))
      .formatRange({
        timeZone: "UTC",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      });

    expect(written.split("\u2009–\u2009")).toHaveLength(2);
  });

  it.each([
    ["ta", "ta-MY", { year: "2-digit", hour: "numeric", calendar: "islamic-umalqura" }],
    ["zh-Hant", "zh-HK", { era: "short" }],
    ["he", "he", { year: "numeric", month: "numeric", calendar: "islamic-civil" }],
  ] as const)("should add no thin space in %s's pack for %s %o", async (language, tag, choice) => {
    const { default: pack } = await rangeLoaders[language]!();
    const factory = typedFactory(core.with(localesAddon, interval));
    const written = factory
      .locale(tag, [pack])
      .interval(Date.UTC(2009, 5, 17), Date.UTC(2009, 5, 28, 12))
      .formatRange(choice);

    expect(written).not.toContain("\u2009");
  });

  // NOTE: WebKit writes no era for a single Hebrew date in French.
  it.each(["fr", "fr-u-hc-h12"])("should keep the era of a Hebrew range in %s", async (tag) => {
    const { default: pack } = await rangeLoaders["fr"]!();
    const factory = typedFactory(core.with(localesAddon, interval, chronology));
    const write = (packs: (typeof pack)[]) => {
      const loaded = factory.locale(tag, packs);
      const [start, end] = [Date.UTC(2015, 2, 19), Date.UTC(2015, 3, 28)].map((time) =>
        loaded(time).chronology("hebrew")
      );

      return loaded.interval(start, end).formatRange();
    };

    expect(write([pack])).toContain("A. M.");
  });
});

// NOTE: A name is the engine's, a pattern is what a pack writes: the order, the literals and the
// widths of the numbers.
const shapeOf = (parts: Intl.DateTimeFormatPart[]) =>
  parts
    .map(({ type, value }) =>
      type === "literal" ? value : /^\p{Nd}+$/u.test(value) ? `${type}${value}` : type
    )
    .join("\0");

// NOTE: The name an app writes (`fr-CA`, not `fr-Latn-CA`, which ICU reads as `fr`).
const nameOf = (...pieces: (string | undefined)[]) =>
  `${new Intl.Locale(pieces.filter(Boolean).join("-")).minimize()}`;

// NOTE: The lists of regions a pack is or isn't made for (`x`) are written from Node.js's text when
// the packs are generated: a newer CLDR that writes a region another way fails here. Node.js only,
// with the CLDR of the lists (48) or a newer one, an older one writes regions as it did then.
describe.runIf(isNode && Number(globalThis.process?.versions?.["cldr"]) >= 48)(
  "the regions of the generated date packs",
  () => {
    it("should be written as the pack's locale unless listed", { timeout: 120_000 }, async () => {
      const letters = Array.from({ length: 26 }, (_, letter) => String.fromCodePoint(65 + letter));
      const names = new Intl.DisplayNames("en", { type: "region", fallback: "none" });
      const regions = letters
        .flatMap((first) => letters.map((second) => first + second))
        .concat("001", "150", "419")
        .filter((region) => names.of(region) !== undefined);
      const [morning, evening, later] = [
        Date.UTC(2024, 0, 5, 9, 3, 7),
        Date.UTC(2024, 0, 5, 21, 30),
        Date.UTC(2025, 10, 22, 21, 30),
      ];
      const seen = new Map<string, { kind: string; text: string }>();
      const written = (tag: string) => {
        let known = seen.get(tag);

        if (!known) {
          const formats = (<const>[
            { dateStyle: "full", timeStyle: "long" },
            { dateStyle: "short", timeStyle: "short" },
            { year: "numeric", month: "short", day: "numeric" },
          ]).map((shown) => new Intl.DateTimeFormat(tag, { ...shown, timeZone: "UTC" }));
          const { calendar, numberingSystem, hourCycle } = formats[0]!.resolvedOptions();

          known = {
            kind: `${calendar} ${numberingSystem} ${hourCycle}`,
            text: formats
              .flatMap((one) => [
                shapeOf(one.formatToParts(morning)),
                shapeOf(one.formatRangeToParts(morning, evening)),
                shapeOf(one.formatRangeToParts(morning, later)),
              ])
              .join("\n"),
          };
          seen.set(tag, known);
        }

        return known;
      };
      const wrong: string[] = [];
      for (const load of Object.values(rangeLoaders)) {
        const { default: pack } = await load();
        const { tag, range: patterns } = pack;
        const own = new Intl.Locale(tag).maximize();
        const x = patterns["x"] ?? "";
        const except = x.startsWith("+");
        const listed = new Set((except ? x.slice(1) : x).split(" "));
        const mine = written(tag);

        for (const region of regions) {
          if (x && region !== own.region && listed.has(region) !== except) continue;

          const theirs = written(nameOf(own.language, own.script, region));

          // NOTE: Another calendar, digits or hour cycle is told apart without the lists, and a
          // region without data of its own is written as the language.
          if (
            theirs.kind !== mine.kind ||
            theirs.text === mine.text ||
            theirs.text === written(nameOf(own.language, own.script)).text
          )
            continue;

          // NOTE: The difference may be in a text the pack leaves to the engine, the pack is asked.
          const name = nameOf(own.language, own.script, region);

          for (const choice of <Intl.DateTimeFormatOptions[]>[
            { dateStyle: "medium" },
            { dateStyle: "full", timeStyle: "short" },
            { dateStyle: "short", timeStyle: "short" },
            { dateStyle: "long" },
            { timeStyle: "short" },
            { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
            { year: "numeric", month: "long" },
            { month: "short" },
            { hour: "numeric" },
          ]) {
            const asked = new Intl.DateTimeFormat(name, { ...choice, timeZone: "UTC" });

            for (const end of [evening, later]) {
              const got = rangeWriter!(asked, morning, end, patterns, choice, choice, tag, false);

              if (got !== asked.formatRange(morning, end))
                wrong.push(`${tag} for ${region}: ${got}`);
            }
          }
        }
      }

      const howTo =
        "The lists of regions of the date packs don't fit this Node.js's Intl: generate the packs " +
        "again with `pnpm date-packs:probe all`, `pnpm date-packs:update`, " +
        "`pnpm date-packs:dates-probe all` and `pnpm date-packs:dates`.";

      expect(wrong.length ? [howTo, ...wrong.slice(0, 20)] : []).toEqual([]);
    });
  }
);

// NOTE: Node.js only, where a pack changes no text: the browsers' own text is what packs change.
describe.runIf(isNode)("a language's date pack for its regions", () => {
  it("should write every range as without the pack", { timeout: 300_000 }, async () => {
    const letters = Array.from({ length: 26 }, (_, letter) => String.fromCodePoint(65 + letter));
    const regions = [
      "001",
      "150",
      "419",
      ...letters.flatMap((first) => letters.map((second) => first + second)),
    ];
    const ranges = [
      [Date.UTC(2024, 0, 5, 10, 3), Date.UTC(2024, 0, 5, 22)],
      [Date.UTC(2024, 8, 15, 22), Date.UTC(2024, 8, 18, 1)],
      [Date.UTC(2023, 11, 30, 9), Date.UTC(2024, 1, 2, 23)],
    ] as const;
    const formats: (Intl.DateTimeFormatOptions | undefined)[] = [
      undefined,
      { dateStyle: "full", timeStyle: "short" },
      { dateStyle: "long" },
      { dateStyle: "short", timeStyle: "short" },
      { timeStyle: "short" },
      { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" },
      { year: "numeric", month: "long" },
      { month: "long" },
      { month: "short" },
      { hour: "numeric" },
      { minute: "2-digit" },
      { year: "2-digit", month: "narrow" },
    ];
    // NOTE: A language's own locale with other digits or another hour cycle too.
    const extensions = ["u-nu-latn", "u-nu-arab", "u-hc-h12", "u-hc-h23"];
    const wrong: string[] = [];
    let pairs = 0;

    for (const [language, load] of Object.entries(rangeLoaders)) {
      if (language.includes("-")) continue;

      // NOTE: A registry of its own for each language: at most 512 tags are built in one, and the
      // other tests keep theirs. The pack is loaded in it too, its writer is a variable of a module.
      vi.resetModules();

      const { default: pack } = await load();

      const { yuga: fresh } = await import("@/index.js");
      const { locales: freshLocales } = await import("@/addons/locales/index.js");
      const { interval: freshInterval } = await import("@/addons/interval/index.js");
      const factory = typedFactory(fresh.with(freshLocales, freshInterval));
      const loadedFactory = typedFactory(fresh.with(freshLocales, freshInterval));

      const tags = regions
        .map((region) => `${language}-${region}`)
        .filter((tag) => new Intl.DateTimeFormat(tag).resolvedOptions().locale === tag);

      for (const tag of [...tags, ...extensions.map((extension) => `${language}-${extension}`)]) {
        const without = factory.locale(tag);
        const loadedOne = loadedFactory.locale(tag, [pack]);

        pairs++;

        for (const [start, end] of ranges) {
          for (const choice of formats) {
            const expected = without.interval(start, end).formatRange(choice);
            const written = loadedOne.interval(start, end).formatRange(choice);

            if (written !== expected)
              wrong.push(`${tag} ${JSON.stringify(choice)} ${written} | ${expected}`);
          }
        }
      }
    }

    expect(pairs).toBeGreaterThan(300);
    expect(wrong.slice(0, 20)).toEqual([]);
  });
});
/* oxlint-enable no-await-in-loop */
const textsOf = (parts: Iterable<object>) => Array.from(parts, String);
const dayOf = (offset: number): string =>
  Oracle.PlainDate.from("2024-02-26").add({ days: offset }).toString();
const setOf = ([from, length]: [number, number]) => Array.from({ length }, (_, at) => from + at);

const rangeText = (from: number, to: number) => `${dayOf(from)}/${dayOf(to)}`;

const runs = (numbers: number[]): string[] => {
  const sorted = [...new Set(numbers)].toSorted((a, b) => a - b);
  const out: [number, number][] = [];

  for (const n of sorted) {
    if (out.at(-1)?.[1] === n) out.at(-1)![1] = n + 1;
    else out.push([n, n + 1]);
  }

  return out.map(([from, to]) => rangeText(from, to));
};

describe("intervals of plain dates and date-times (#619)", () => {
  const factory = core.with(plain, interval, chronology);
  const reversed = core.with(interval, plain, chronology);
  const systems = ["America/New_York", "UTC", "Pacific/Apia", "Pacific/Kiritimati"];

  const plainOf = (written: string) => factory.plainDate(written).or(null)!;
  const spanning = (start: string, end: string) => factory.plainDate.interval(start, end).or(null)!;
  it("should exclude its end, and name the last day it contains", () => {
    const holiday = factory
      .interval({ start: plainOf("2024-05-01"), last: "2024-05-05" })
      .or(null)!;
    const stay = factory.interval(plainOf("2024-05-01"), "2024-05-05").or(null)!;

    expect(holiday.toString()).toBe("2024-05-01/2024-05-06");
    expect([holiday.count(), holiday.count("day"), holiday.duration.toISOString()]).toEqual([
      5,
      5,
      "P5D",
    ]);
    expect(String(holiday.last)).toBe("2024-05-05");
    expect([stay.contains("2024-05-04"), stay.contains("2024-05-05")]).toEqual([true, false]);
    expect(spaces(stay.formatRange())).toBe("May 1 – 4, 2024");
    expect(stay.format("MMM D")).toBe("May 1 – May 4");
    expect(holiday.format("MMM D", " to ")).toBe("May 1 to May 5");
    expect(textsOf(holiday)).toEqual([1, 2, 3, 4, 5].map((n) => `2024-05-0${n}`));
    expect([stay.kind, holiday.kind]).toEqual(["date", "date"]);
    expect(factory.interval("2024-05-01", "2024-05-05").or(null)!.kind).toBe("zoned");
    expect(factory.isInterval(stay)).toBe(false);
  });

  it("should be there whichever of the addons is added first", () => {
    for (const of of [factory, reversed]) {
      const may = of.plainDate.interval("2024-05-01/P1M").or(null)!;

      expect([may.toString(), may.count("day"), String(may.last)]).toEqual([
        "2024-05-01/2024-06-01",
        31,
        "2024-05-31",
      ]);
      expect(of.interval(of.plainDate("2024-05-01"), "2024-05-05").toString()).toBe(
        "2024-05-01/2024-05-05"
      );
      expect(of.interval.merge([may, may]).map(String)).toEqual([may.toString()]);
    }
  });

  it("should be there in a factory extended with the other addon, and only with both", () => {
    const dates = core.with(plain);
    const intervals = core.with(interval);

    for (const of of [dates.with(interval), intervals.with(plain)]) {
      expect(of.plainDate.interval("2024-05-01/P1D").toString()).toBe("2024-05-01/2024-05-02");
      expect(of.interval(of.plainDate("2024-05-01"), "2024-05-05").toString()).toBe(
        "2024-05-01/2024-05-05"
      );
    }

    expect("interval" in dates.plainDate).toBe(false);
    expect("plainDate" in intervals).toBe(false);
  });

  it("should read text, objects and durations", () => {
    for (const source of ["2024-05-01/2024-05-06", "2024-05-01/P5D", "P5D/2024-05-06"]) {
      expect(String(factory.plainDate.interval(source))).toBe("2024-05-01/2024-05-06");
    }
    expect(String(factory.plainDate.interval({ duration: "P5D", last: "2024-05-05" }))).toBe(
      "2024-05-01/2024-05-06"
    );
    expect(String(factory.plainDateTime.interval("2024-05-01T10:00/PT2H"))).toBe(
      "2024-05-01T10:00:00/2024-05-01T12:00:00"
    );
    expect(JSON.stringify(spanning("2024-05-01", "2024-05-06"))).toBe('"2024-05-01/2024-05-06"');
  });

  it("should be empty without a day, and invalid with an end before the start", () => {
    const empty = spanning("2024-05-01", "2024-05-01");

    expect([empty.isEmpty(), empty.count("day"), empty.last, empty.formatRange()]).toEqual([
      true,
      0,
      null,
      "May 1, 2024",
    ]);

    const invalid = <ReturnType<typeof spanning>>(
      factory.plainDate.interval("2024-05-02", "2024-05-01")
    );

    expect([invalid.isValid(), invalid.kind, invalid.toString(), invalid.toJSON()]).toEqual([
      false,
      undefined,
      "Invalid Interval",
      null,
    ]);
    expect(Reflect.get(invalid, "reason")).toBe("end-before-start");
    expect(invalid.formatRange()).toBe("Invalid Interval");
    expect(invalid.last).toBeNull();
    expect(invalid.duration.isValid()).toBe(false);
  });

  it.each([
    ["no date", "soon", "2024-05-05"],
    ["a day past the month", "2024-02-30", "2024-05-05"],
    ["null", null, "2024-05-05"],
    ["no end", "2024-05-05", undefined],
  ])("should be invalid for %s", (_, start, end) => {
    expect(factory.plainDate.interval(<string>start, <string>end).isValid()).toBe(false);
  });

  it("should be invalid, false or NaN for a time, or another kind", () => {
    const may = spanning("2024-05-01", "2024-06-01");
    const clocks = factory.plainDateTime.interval("2024-05-01/2024-06-01").or(null)!;
    const moments = factory.interval("2024-05-01", "2024-06-01").or(null)!;
    const time = <"day">"hour";

    expect(may.count(time)).toBeNaN();
    expect(may.contains("2024-05-02", time)).toBe(false);
    expect([may.overlaps(may, time), may.isSame(may, time)]).toEqual([false, false]);
    expect(may.splitBy(1, time)).toEqual([]);
    expect(may.splitBy(<never>{ hours: 48 })).toEqual([]);
    expect(may.splitBy(<never>factory.duration({ hours: 48 }))).toEqual([]);
    expect(textsOf(may.iterate(1, time))).toEqual([]);
    expect(
      factory.plainDate.interval({ start: "2024-05-01", duration: <never>{ hours: 48 } }).isValid()
    ).toBe(false);
    for (const other of [<never>clocks, <never>moments]) {
      expect([may.overlaps(other), may.engulfs(other), may.abuts(other)]).toEqual([
        false,
        false,
        false,
      ]);
      expect(may.union(other).isValid()).toBe(false);
      expect(may.intersection(other)).toBeNull();
      expect(factory.interval.merge([may, other])).toEqual([]);
    }
    expect(moments.overlaps(<never>may)).toBe(false);
    expect(factory.interval(plainOf("2024-05-01"), <never>factory()).isValid()).toBe(false);
    expect(may.contains(<never>factory("2024-05-02"))).toBe(false);
  });

  it("should give an ordinary interval in a time zone", () => {
    const stay = spanning("2011-12-29", "2012-01-01");

    expect([...stay.in("Pacific/Apia")].length).toBe(2);
    expect(stay.count("day")).toBe(3);
    expect(String(stay.in("Asia/Tokyo"))).toBe(
      "2011-12-29T00:00:00+09:00[Asia/Tokyo]/2012-01-01T00:00:00+09:00[Asia/Tokyo]"
    );
    expect(stay.in("Mars/Olympus").isValid()).toBe(false);
    expect((<typeof stay>factory.plainDate.interval("x/y")).in("UTC").isValid()).toBe(false);
  });

  it("should split, divide and iterate in whole days", () => {
    const five = spanning("2024-05-01", "2024-05-06");

    expect(textsOf(five.splitBy(2, "day"))).toEqual([
      "2024-05-01/2024-05-03",
      "2024-05-03/2024-05-05",
      "2024-05-05/2024-05-06",
    ]);
    expect(textsOf(five.divideEqually(2))).toEqual([
      "2024-05-01/2024-05-03",
      "2024-05-03/2024-05-06",
    ]);
    expect(five.divideEqually(100).length).toBe(5);
    expect(five.divideEqually(Infinity)).toEqual([]);
    expect(five.divideEqually(NaN)).toEqual([]);
    expect(textsOf(five.iterate(1.5, "day"))).toEqual([
      "2024-05-01",
      "2024-05-02",
      "2024-05-04",
      "2024-05-05",
    ]);
    expect(textsOf(five.iterate(0.5, "day"))).toEqual([]);
    expect(textsOf(five.splitAt("2024-05-03", "soon", "2025-01-01"))).toEqual([
      "2024-05-01/2024-05-03",
      "2024-05-03/2024-05-06",
    ]);
    expect(String(five.withStart((start) => start.add(1, "day")))).toBe("2024-05-02/2024-05-06");
    expect(String(five.withEnd("2024-05-09"))).toBe("2024-05-01/2024-05-09");
  });

  it("should copy an interval, an empty one and one of date-times too", () => {
    const { plainDate, plainDateTime } = factory;

    for (const source of [
      plainDate.interval("2024-05-01", "2024-05-05").or(null)!,
      plainDate.interval("2024-05-01", "2024-05-01").or(null)!,
    ]) {
      expect(String(factory.interval(source))).toBe(String(source));
      expect(String(plainDate.interval(source))).toBe(String(source));
    }
    const meeting = plainDateTime.interval("2024-05-01T10:00", "2024-05-01T11:00").or(null)!;

    expect(String(factory.interval(meeting))).toBe(String(meeting));
    expect(String(plainDateTime.interval(meeting))).toBe(String(meeting));
  });

  it("should name no time zone in the long styles of a range of date-times", () => {
    const meeting = factory.plainDateTime
      .interval("2024-05-01T10:00", "2024-05-01T11:00")
      .or(null)!;
    const print = (timeStyle: "medium" | "long" | "full") => meeting.formatRange({ timeStyle });

    expect(print("long")).toBe(print("medium"));
    expect(print("full")).toBe(print("medium"));
    expect(print("full")).not.toMatch(/UTC|Universal/);
  });

  it("should print date and time intervals as ordinary ones", () => {
    const meeting = factory.plainDateTime.interval("2024-05-01T10:00/2024-05-01T12:30").or(null)!;
    const moments = factory.tz("2024-05-01T10:00", "UTC").or(null)!;
    const ordinary = factory.interval(moments, moments.add(150, "minute")).or(null)!;
    const clock = <const>{ hour: "numeric", minute: "2-digit" };

    expect(meeting.formatRange()).toBe(ordinary.formatRange());
    expect(meeting.formatRange(clock)).toBe(ordinary.formatRange(clock));
    expect(meeting.formatRange({ ...clock, timeZone: "Asia/Tokyo" })).toBe(
      ordinary.formatRange(clock)
    );
    expect(meeting.count()).toBe(9e6);
    expect(meeting.duration.toISOString()).toBe("PT2H30M");
  });

  it("should leave the time and the zone out of a date interval's range", () => {
    const stay = spanning("2024-05-01", "2024-05-05");

    expect(stay.formatRange({ timeStyle: "short", timeZone: "Asia/Tokyo" })).toBe(
      stay.formatRange()
    );
    expect(spaces(stay.formatRange({ month: "long", day: "numeric", hour: "numeric" }))).toBe(
      "May 1 – 4"
    );
  });

  it("should write the first and last day in every locale, as an ordinary interval does", async () => {
    const tags = Object.keys(rangeLoaders);
    const wrong: string[] = [];

    const packs = await Promise.all(tags.map(async (tag) => (await rangeLoaders[tag]!()).default));

    for (const [index, tag] of tags.entries()) {
      const pack = packs[index]!;

      for (const of of [factory, factory.locale(tag, <never>[pack])]) {
        const stay = of.plainDate.interval("2024-04-30", "2024-05-05").or(null)!.locale(tag);
        const utc = of.utc("2024-04-30").or(null)!;
        const ordinary = of.interval(utc, utc.add(4, "day")).or(null)!.locale(tag);

        if (stay.formatRange() !== ordinary.formatRange()) wrong.push(tag);
      }
    }

    expect(tags.length).toBeGreaterThan(40);
    expect(wrong).toEqual([]);
  });

  it.each([
    ["hebrew", "he"],
    ["hebrew", "en"],
    ["islamic-umalqura", "ar-SA"],
    ["islamic-umalqura", "en"],
    ["persian", "fa"],
    ["japanese", "ja"],
  ])("should write the %s calendar's dates in %s", (calendar, tag) => {
    const start = plainOf("2024-05-10").chronology(<yugaType.Chronology>calendar);
    const stay = factory.interval(start, start.add(40, "day")).or(null)!.locale(tag);
    const intl = new Intl.DateTimeFormat(tag, {
      calendar,
      dateStyle: "medium",
      timeZone: "UTC",
    });

    expect(spaces(stay.formatRange())).toBe(
      spaces(intl.formatRange(Date.UTC(2024, 4, 10), Date.UTC(2024, 5, 18)))
    );
  });

  // NOTE: The slow way: an interval is the set of its days, numbers from a fixed one.
  const span = fc.tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 20 }));

  test.prop([span, span, fc.constantFrom(...systems), fc.integer({ min: 0, max: 60 })])(
    "should agree with sets of days in every system zone",
    (a, b, system, probe) => {
      // NOTE: A browser stays in its own zone, a page can't set it.
      if (isNode) useSystemZone(system);

      const [x, y] = [a, b].map(([from, length]) => spanning(dayOf(from), dayOf(from + length)));
      const [dx, dy] = [setOf(a), setOf(b)];
      const both = dx.filter((n) => dy.includes(n));

      expect(x!.count("day")).toBe(dx.length);
      expect(textsOf(x!)).toEqual(dx.map(dayOf));
      expect(x!.contains(dayOf(probe))).toBe(dx.includes(probe));
      expect(x!.isBefore(dayOf(probe))).toBe(a[0] + a[1] <= probe);
      expect(x!.isAfter(dayOf(probe))).toBe(probe < a[0]);
      expect(x!.overlaps(y!)).toBe(both.length > 0);
      expect(x!.abuts(y!)).toBe(a[0] + a[1] === b[0] || b[0] + b[1] === a[0]);
      expect(x!.engulfs(y!)).toBe(a[0] <= b[0] && b[0] + b[1] <= a[0] + a[1]);
      expect(x!.isSame(y!)).toBe(a[0] === b[0] && a[1] === b[1]);
      expect(String(x!.intersection(y!))).toBe(both.length ? runs(both)[0] : "null");
      expect(String(x!.union(y!))).toBe(
        rangeText(Math.min(a[0], b[0]), Math.max(a[0] + a[1], b[0] + b[1]))
      );
      expect(textsOf(x!.difference(y!))).toEqual(runs(dx.filter((n) => !dy.includes(n))));
      expect(textsOf(factory.interval.merge([x!, y!]))).toEqual(
        // NOTE: An empty one between others is in their run, one apart is kept, as `merge` does.
        textsOf(
          factory.interval.merge([x!, y!].map((of) => factory.interval(of.start, of.end).or(null)!))
        )
      );
      expect(textsOf(factory.interval.xor([x!, y!]))).toEqual(
        runs([...dx, ...dy].filter((n) => !both.includes(n)))
      );
      expect(x!.last && String(x!.last)).toBe(dx.length ? dayOf(dx.at(-1)!) : null);
    }
  );

  test.prop([
    fc.integer({ min: -800_000, max: 800_000 }),
    fc.integer({ min: 0, max: 3000 }),
    fc.constantFrom(...systems),
    fc.constantFrom(...(<const>["day", "week", "month", "year"])),
    fc.integer({ min: 1, max: 5 }),
  ])("should measure and split dates as Temporal", (offset, length, system, unit, step) => {
    // NOTE: A browser stays in its own zone, a page can't set it.
    if (isNode) useSystemZone(system);

    const from = Oracle.PlainDate.from("2000-01-31").add({ days: offset });
    const to = from.add({ days: length });
    const stay = spanning(from.toString(), to.toString());
    const stepped: string[] = [];

    for (let n = 0; ; n++) {
      const next = from.add({ [`${unit}s`]: n * step });

      if (Oracle.PlainDate.compare(next, to) >= 0) break;
      stepped.push(next.toString());
    }

    expect(stay.count("day")).toBe(length);
    expect(stay.duration.days).toBe(from.until(to).days);
    expect(textsOf(stay.iterate(step, unit))).toEqual(stepped);
    expect(textsOf(stay.splitBy(step, unit))).toEqual(
      stepped.map((start, at) => `${start}/${stepped[at + 1] ?? to}`)
    );
    expect(textsOf(stay.splitBy({ [`${unit}s`]: step }))).toEqual(
      textsOf(stay.splitBy(step, unit))
    );
  });

  test.prop([
    fc.integer({ min: -1e11, max: 1e11 }),
    fc.integer({ min: 0, max: 1e8 }),
    fc.constantFrom(...systems),
  ])("should measure dates and times as Temporal", (offset, length, system) => {
    // NOTE: A browser stays in its own zone, a page can't set it.
    if (isNode) useSystemZone(system);

    const from = Oracle.PlainDateTime.from("2011-12-30T00:00").add({ milliseconds: offset * 1000 });
    const to = from.add({ milliseconds: length });
    const stay = factory.plainDateTime.interval(from.toString(), to.toString()).or(null)!;

    expect(stay.count()).toBe(length);
    expect(String(stay.duration)).toBe(String(factory.duration(from.until(to).toString())));
    expect(stay.contains(from.toString())).toBe(length > 0);
    expect(stay.contains(to.toString())).toBe(false);
    expect(String(stay.in("Europe/Paris").start)).toBe(
      from.toZonedDateTime("Europe/Paris").toString()
    );
  });
});

// NOTE: WebKit and Firefox have no day period for a Kurdish time, nor WebKit of Linux for a Chinese
// one of Malaysia: a 12-hour text without one is the same in the morning and the evening.
describe("date pack day periods of a range", () => {
  for (const [tag, before, after] of [
    ["ku-Latn-IQ", "BN", "PN"],
    ["zh-Hans-MY", "上午", "下午"],
  ] as [string, string, string][])
    it.runIf(Intl.DateTimeFormat.supportedLocalesOf(tag).length)(
      `should write whether every hour is before noon with the ${tag} pack`,
      async () => {
        const { default: pack } = await rangeLoaders[tag]!();
        const factory = yuga.locale(tag, [pack]);

        for (const timeStyle of ["short", "medium", "long", "full"] as const)
          for (let at = 0; at < 24; at++) {
            const start = factory.utc(Date.UTC(2024, 4, 5, at, 10));
            const ranged = factory
              .interval(start, start.add(1, "minute"))
              .formatRange({ timeStyle });

            expect(ranged, `${timeStyle} ${at}h`).toContain(at < 12 ? before : after);
          }
      }
    );
});

describe("a date pack of a user's own", () => {
  it("should write ranges with the `write` of the pack it starts from", async () => {
    const { default: de } = await import("@/locale/date/de.js");
    const own: yugaType.DatePack = {
      kind: "date",
      tag: "de",
      write: de.write,
      range: { ".M": "D bis D 7|~|~|~|~|~" },
    };
    const factory = typedFactory(core.with(localesAddon, interval));
    const written = factory
      .locale("de", [own])
      .interval(Date.UTC(2024, 4, 15), Date.UTC(2024, 4, 17));

    expect(written.formatRange()).toMatch(/ bis /);
  });
});
