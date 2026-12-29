import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { format } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { setters } from "@/addons/setters/index.js";
import { yuga as base } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it } from "vitest";
import { utcOffsetOf } from "./helpers.js";

const yuga = base.with(setters, weeks, format, locales);
const at = (text: string) => yuga.utc(text);

describe("Setters addon", () => {
  it("should set a unit by name", () => {
    expect(at("2024-05-15T10:20:30.040").set("hour", 5).valueOf()).toBe(
      Date.UTC(2024, 4, 15, 5, 20, 30, 40)
    );
    expect(at("2024-01-31").set("month", 2).valueOf()).toBe(Date.UTC(2024, 1, 29));
    expect(at("2024-05-15").set("Years", 2020).valueOf()).toBe(Date.UTC(2020, 4, 15));
  });

  it("should set a unit by its method, the same as set", () => {
    const instance = at("2024-05-15T10:20:30.040");

    expect(instance.set("millisecond", 1).valueOf()).toBe(instance.set("ms", 1).valueOf());
    expect(instance.set("second", 1).valueOf()).toBe(instance.set("s", 1).valueOf());
    expect(instance.set("minute", 1).valueOf()).toBe(instance.set("m", 1).valueOf());
    expect(instance.set("hour", 1).valueOf()).toBe(instance.set("h", 1).valueOf());
    expect(instance.set("dayOfWeek", 1).valueOf()).toBe(instance.set("d", 1).valueOf());
    expect(instance.set("weekOfYear", 1).valueOf()).toBe(instance.set("w", 1).valueOf());
    expect(instance.set("day", 1).valueOf()).toBe(instance.set("day", 1).valueOf());
    expect(instance.set("month", 2).valueOf()).toBe(instance.set("M", 2).valueOf());
    expect(instance.set("quarter", 1).valueOf()).toBe(instance.set("q", 1).valueOf());
    expect(instance.set("year", 2020).valueOf()).toBe(instance.set("y", 2020).valueOf());
  });

  it("should still read a unit without a value", () => {
    const instance = at("2024-05-15T10:20:30.040");

    expect([
      instance.millisecond,
      instance.second,
      instance.minute,
      instance.hour,
      instance.day,
      instance.month,
      instance.year,
    ]).toEqual([40, 30, 20, 10, 15, 5, 2024]);
  });

  it("should overflow out of range values like Date", () => {
    expect(at("2024-05-15").set("hour", 25).valueOf()).toBe(Date.UTC(2024, 4, 16, 1));
    expect(at("2024-05-15").set("day", 32).valueOf()).toBe(Date.UTC(2024, 5, 1));
  });

  it("should give an invalid instance for an unknown unit", () => {
    expect(
      at("2024-05-15")
        .set("bogus" as never, 1)
        .isValid()
    ).toBe(false);
    expect(at("garbage").set("hour", 5).isValid()).toBe(false);
  });

  it("should not exist on a factory without the addon", () => {
    const plain = base.utc("2024-05-15T10:20");

    expect("set" in plain).toBe(false);
    expect(plain.hour).toBe(10);
    // NOTE: Core's `hour` only reads, a value is ignored.
    expect((<typeof plain & { hour(value: number): number }>plain).set("hour", 5)).toBe(10);
  });

  it("should be installed by the addons that need it", () => {
    const withWeeks = base.with(weeks).utc("2024-05-15T10:20");

    expect(withWeeks.set("hour", 5).hour()).toBe(5);
  });
});

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * The system's time zone (`TZ`, `YUGA_TZ` in the nightly run), as `Intl` reads it.
 */
const system = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * `format()` of an instant at a fixed offset in minutes, from Temporal (`Z` for 0).
 */
const offsetFormat = (zoned: Temporal.ZonedDateTime): string =>
  zoned.toString({ timeZoneName: "never", smallestUnit: "second" }).replace(/\+00:00$/, "Z");

/**
 * An offset in minutes as `±HH:mm`, a time zone of Temporal.
 */
const offsetZone = (minutes: number): string => {
  const absolute = Math.abs(minutes);

  return `${minutes < 0 ? "-" : "+"}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
};

/**
 * Wall clocks and instants around the DST changes of New York.
 */
const moments = [
  "2024-05-15T10:20:30.123Z",
  "2024-01-15T10:20:30Z",
  "2024-03-10T06:59:59Z",
  "2024-03-10T07:00:00Z",
  "2024-11-03T05:59:59Z",
  "2024-11-03T06:00:00Z",
];

describe("quarter(value) from a 13th month", () => {
  const date = base.with(setters, bounds, chronology).utc("2026-09-08").chronology("ethiopic");

  // NOTE: The 13th month is past the third month of its quarter, the other quarters have three.
  it("should set the third month of an earlier quarter, the same as set", () => {
    const last = date.set("month", 13);

    expect([1, 2, 3].map((quarter) => [last.quarter(quarter).month(), quarter])).toEqual([
      [2, 1],
      [5, 2],
      [8, 3],
    ]);
    expect(last.set("quarter", 2).month()).toBe(5);
    expect(last.quarter(2).year()).toBe(last.year());
    expect(last.quarter(4).month()).toBe(12);
    expect(last.quarter(5).format("YYYY-M Q")).toBe(`${last.year() + 1}-2 1`);
  });
});

describe("set of the week", () => {
  it("should be an invalid date without the weeks addon", () => {
    // @ts-expect-error -- the week is a unit of the weeks addon.
    expect(base.with(setters).utc("2024-05-15").set("week", 22).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").set("week", 22).isValid()).toBe(true);
  });
});

describe("utcOffset(offset, keepLocalTime?)", () => {
  // NOTE: Day.js is the reference for how an offset is read (hours below 16, minutes above, strings),
  // Temporal for the moment and the wall clock it gives in the system's time zone, DST changes
  // in between included.
  it.each([
    [-240, -240],
    [-4, -240],
    [330, 330],
    [5.5, 330],
    [16, 960],
    [-16, -960],
    [60, 60],
    [0, 0],
    ["-04:00", -240],
    ["+0530", 330],
    ["-0930", -570],
    ["+00:00", 0],
    ["UTC+02:00", 120],
  ])("should read %j as %d minutes the same as Day.js", (offset, minutes) => {
    for (const value of moments) {
      for (const keep of [undefined, true]) {
        const mine = yuga(value).utcOffset(offset, keep);
        const theirs = dayjs(value).utcOffset(offset as number, keep);
        const zone = offsetZone(minutes);
        const instant = Temporal.Instant.from(value);
        const zoned = keep
          ? instant.toZonedDateTimeISO(system()).toPlainDateTime().toZonedDateTime(zone)
          : instant.toZonedDateTimeISO(zone);

        expect([value, keep, mine.format()]).toEqual([value, keep, offsetFormat(zoned)]);
        expect(mine.valueOf()).toBe(zoned.epochMilliseconds);
        expect(utcOffsetOf(mine)).toBe(minutes);
        expect(mine.isUTC()).toBe(theirs.isUTC());
        expect(utcOffsetOf(mine)).toBe(theirs.utcOffset());
      }
    }
  });

  it("should be exact across the DST transitions", () => {
    expect(yuga("2024-03-10T06:59:59Z").utcOffset(330).format()).toBe("2024-03-10T12:29:59+05:30");
    expect(yuga("2024-11-03T06:00:00Z").utcOffset("-0930").format()).toBe(
      "2024-11-02T20:30:00-09:30"
    );
  });

  it("should read hours without minutes, Day.js gives an invalid date for them", () => {
    expect(yuga("2024-05-15T10:20:30Z").utcOffset("+05").format()).toBe(
      "2024-05-15T15:20:30+05:00"
    );
  });

  it("should read 17 as minutes, not hours", () => {
    const mine = yuga("2024-05-15T10:00:00Z").utcOffset(17);
    const theirs = dayjs("2024-05-15T10:00:00Z").utcOffset(17);

    expect(mine.valueOf()).toBe(theirs.valueOf());
    expect(mine.format("HH:mm")).toBe("10:17");
    expect(yuga("2024-05-15T10:00:00Z").utcOffset(-17).format("HH:mm")).toBe("09:43");
  });

  it("should return the same instance for unparsable strings", () => {
    for (const offset of ["", "abc", "5", "+5", "04:00"]) {
      const instance = yuga("2024-05-15T10:20:30Z");

      expect(instance.utcOffset(offset)).toBe(instance);
      expect(dayjs("2024-05-15T10:20:30Z").utcOffset(offset).valueOf()).toBe(instance.valueOf());
    }
  });

  it("should use a fixed offset that DST doesn't change", () => {
    const winter = yuga("2024-01-15T10:00:00Z").utcOffset(-240);

    expect(winter.format()).toBe("2024-01-15T06:00:00-04:00");
    expect(winter.add(6, "month").format()).toBe("2024-07-15T06:00:00-04:00");
    expect(winter.timeZoneId).toBe("-04:00");
  });

  it("should keep the wall clock with keepLocalTime", () => {
    expect(yuga("2024-05-15T10:00:00Z").utc().utcOffset(-240, true).format()).toBe(
      "2024-05-15T10:00:00-04:00"
    );
    expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").utcOffset(0, true).format()).toBe(
      "2024-05-15T06:00:00Z"
    );
    expect(yuga.utc("2024-05-15T10:20").utcOffset(-240, true).toISOString()).toBe(
      "2024-05-15T14:20:00.000Z"
    );
  });

  it("should keep the getter", () => {
    expect(utcOffsetOf(yuga("2024-05-15T10:00:00Z"))).toBe(
      Temporal.Instant.from("2024-05-15T10:00:00Z").toZonedDateTimeISO(system()).offsetNanoseconds /
        6e10
    );
    expect(yuga.tz("2024-05-15T10:00:00Z", "America/New_York").offset).toBe("-04:00");
    expect(yuga("2024-05-15T10:00:00Z").utc().offset).toBe("+00:00");
    expect(yuga("2024-05-15T10:00:00Z").utcOffset(330).offset).toBe("+05:30");
  });

  it("should be invalid when invalid", () => {
    expect(yuga(NaN).utcOffset(-240).isValid()).toBe(false);
    expect(utcOffsetOf(yuga(NaN).utc())).toBeNaN();
  });
  it("should set a fixed offset, from minutes, hours or a string", () => {
    const instance = yuga.utc("2024-05-15T10:20:30.040");

    expect(instance.utcOffset(-240).format()).toBe("2024-05-15T06:20:30-04:00");
    expect(instance.utcOffset(-4).offset).toBe("-04:00");
    expect(instance.utcOffset("+05:30").offset).toBe("+05:30");
    expect(instance.utcOffset("nonsense")).toBe(instance);
  });

  it("should be invalid for an offset of a day or more, or one that isn't a number", () => {
    expect(yuga.utc("2024-05-15T10:20").utcOffset(1440).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15T10:20").utcOffset(NaN).isValid()).toBe(false);
  });

  it("should still read the offset without a value", () => {
    expect(yuga.tz("2024-05-15T10:20", "America/New_York").offset).toBe("-04:00");
  });

  it("should not have the setter on a factory without the addon", () => {
    const plain = <{ utcOffset(offset?: number): number }>base.utc("2024-05-15T10:20");

    expect(plain.utcOffset(-240)).toBe(0);
  });
});

describe("The units below a millisecond", () => {
  it("should be set, past 999 into the larger unit", () => {
    const date = base.with(setters).utc("2024-05-15T10:20:30.123456789Z");

    expect(date.set("microsecond", 1).toISOString()).toBe("2024-05-15T10:20:30.123001789Z");
    expect(date.set("microsecond", 1000).toISOString()).toBe("2024-05-15T10:20:30.124000789Z");
    expect(date.set("nanosecond", -1).toISOString()).toBe("2024-05-15T10:20:30.123455999Z");
    expect(date.set("ns", 1.9).nanosecond).toBe(1);
    expect(date.set("ns", NaN).isValid()).toBe(false);
    expect(date.set("us", Infinity).isValid()).toBe(false);
  });

  // NOTE: As Temporal's `with`, at any moment and in zones across clock changes.
  test.prop(
    [
      fc.bigInt({ min: -(10n ** 19n), max: 10n ** 19n }),
      fc.constantFrom("UTC", "Europe/London", "Australia/Lord_Howe", "Asia/Kathmandu"),
      fc.constantFrom<["year" | "month" | "date" | "hour" | "minute" | "second", number]>(
        ["year", 2001],
        ["month", 3],
        ["date", 15],
        ["hour", 1],
        ["minute", 30],
        ["second", 45]
      ),
    ],
    { numRuns: 300 }
  )("should keep the smaller fields as Temporal does", (nanoseconds, zone, [unit, value]) => {
    const expected = Temporal.Instant.fromEpochNanoseconds(nanoseconds).toZonedDateTimeISO(zone);
    const date = base.with(setters)(expected);
    const field = unit === "date" ? "day" : unit;

    expect(date[unit](date[unit]()).toTemporal()!.epochNanoseconds).toBe(expected.epochNanoseconds);
    expect(date[unit](value).toTemporal()!.epochNanoseconds).toBe(
      expected.with({ [field]: unit === "month" ? value + 1 : value }).epochNanoseconds
    );
  });
});
