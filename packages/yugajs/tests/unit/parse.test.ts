import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { type yuga as Types, yuga as core } from "@/index.js";
import dayjs from "dayjs";
import "dayjs/locale/es.js";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import moment from "moment";
import "moment/locale/es.js";
import "moment/locale/fr.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { utcOffsetOf, checkRatio, useSystemZone } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(base.with(locales, customParseFormat, inputs, lenientParse));
// NOTE: The class of the factory's instances, the root class has none of its addons.
const Yuga = <Types.YugaClass>yuga().constructor;

dayjs.extend(customParseFormatPlugin);
dayjs.extend(utc);
dayjs.extend(timezone);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

// NOTE: The reference is the regex's own reading: a lowercase `t` is the same separator there and the
// scanner leaves it alone (a date alone gets a trailing `t`, the regex ignores it).
const slow = (value: string) => (/[T ]/.test(value) ? value.replace(/[T ]/, "t") : value + "t");

const exists = (date: string) => {
  try {
    Temporal.PlainDate.from(date);

    return true;
  } catch {
    return false;
  }
};

describe.concurrent("Parsing", () => {
  it("should compile formats with unclosed brackets in linear time", () => {
    // NOTE: 8 times the brackets take 8 times as long, 64 when each `[` scans to the end.
    checkRatio(
      (index) => yuga("2024", `YYYY${"[".repeat(8e3)}${index}`),
      (index) => yuga("2024", `YYYY${"[".repeat(1e3)}${index}`),
      24
    );
    expect(yuga("2024", `YYYY${"[".repeat(2e4)}`).isValid()).toBe(false);
    expect(yuga("2024 at 10", "YYYY [at] HH").hour).toBe(10);
  });

  beforeEach(() => {
    vi.useFakeTimers();

    vi.setSystemTime(new Date());

    return () => vi.useRealTimers();
  });

  describe("undefined", () => {
    it("should equal one another, now (date) === now (yuga)", () => {
      const nowYuga = yuga();
      const nowDate = new Date();

      expect(+nowYuga === +nowDate).toBeTruthy();
    });

    it("should not equal one another, start of time (date) === now (yuga)", () => {
      const nowYuga = yuga();
      const nowDate = new Date(0);

      expect(+nowYuga === +nowDate).toBeFalsy();
    });
  });

  describe("null", () => {
    it("should be NaN", () => {
      expect(isNaN(+yuga(null))).toBeTruthy();
    });
  });
});

/**
 * A fixed "now" for the inputs that default to it: 2026-07-04 11:30 in New York, already July 5th
 * in Tokyo.
 */
const NOW = Date.UTC(2026, 6, 4, 15, 30, 45, 678);

/**
 * The system's time zone (`TZ`, any one), the one of an instance without one of its own.
 */
const system = Temporal.Now.timeZoneId();

/**
 * `NOW` in the system's time zone, by Temporal.
 */
const localNow = Temporal.Instant.fromEpochMilliseconds(NOW).toZonedDateTimeISO(system);

/**
 * A date and time in the system's time zone, written as `format()` writes it.
 */
const local = (date: Temporal.PlainDate, hour = 0, minute = 0) => {
  const zoned = date.toPlainDateTime({ hour, minute }).toZonedDateTime(system);

  return `${zoned.toPlainDateTime().toString()}${zoned.offset}`;
};

/**
 * Freezes `Date.now` (which Day.js, Moment.js and yuga all read) at `NOW` for every test of the
 * enclosing `describe`.
 */
const freezeNow = () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });
};

/**
 * The moment and the validity of an instance, a Day.js or a Moment.js object, to compare them.
 */
const stateOf = (value: Types.Yuga | dayjs.Dayjs | moment.Moment) => [
  value.valueOf(),
  value.isValid(),
];

/**
 * Compares every input type against Day.js (core, `customParseFormat`, `utc`, `timezone`) and
 * Moment.js, and Temporal where neither has an equivalent, in the system's time zone (`TZ`).
 */
describe("Plain inputs", () => {
  describe("undefined (now)", () => {
    freezeNow();

    it("should be now the same as Day.js", () => {
      expect(+yuga()).toBe(NOW);
      expect(stateOf(yuga())).toEqual(stateOf(dayjs()));
      expect(stateOf(yuga(undefined))).toEqual(stateOf(dayjs(undefined)));
    });

    it("should follow the clock", () => {
      vi.advanceTimersByTime(1234);

      expect(+yuga()).toBe(NOW + 1234);
      expect(+yuga()).toBe(+dayjs());
    });

    it("should be now in the time zone of the options", () => {
      const utcNow = yuga(undefined, { utc: true });

      expect(+utcNow).toBe(NOW);
      expect(utcNow.$z).toBe("UTC");
      expect(utcNow.hour).toBe(dayjs.utc().hour());
      expect(yuga(undefined, { zone: "Asia/Tokyo" }).day).toBe(5);
      expect(yuga().day).toBe(localNow.day);
    });
  });

  describe("null", () => {
    it("should be invalid the same as Day.js", () => {
      expect(stateOf(yuga(null))).toEqual(stateOf(dayjs(null)));
      expect(yuga(null, { utc: true }).isValid()).toBe(false);
      expect(yuga(null, "YYYY").isValid()).toBe(false);
      expect(yuga.tz(null, "Asia/Tokyo").isValid()).toBe(false);
    });
  });

  describe("Numbers", () => {
    const numbers = [
      0,
      -0,
      1,
      -1,
      0.999,
      1.5,
      -1.5,
      1715767230040,
      8.64e15,
      -8.64e15,
      8.64e15 + 1,
      -8.64e15 - 1,
      Number.MAX_SAFE_INTEGER,
      Number.MAX_VALUE,
      Number.MIN_VALUE,
      Number.NaN,
      Infinity,
      -Infinity,
    ];

    // NOTE: A number is a moment, `valueOf()` and validity don't depend on the system's time zone, so
    // Day.js is the reference for all of it.
    // NOTE: `%d` prints some of them the same (`-0` and `0`, fractions).
    it.each(numbers.map((value) => [Object.is(value, -0) ? "-0" : String(value), value]))(
      "should parse %s the same as Day.js",
      (_name, value) => {
        expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
        expect(stateOf(yuga(value, { utc: true }))).toEqual(stateOf(dayjs.utc(value)));
      }
    );

    it("should truncate fractions toward zero and never keep -0", () => {
      expect(+yuga(1.9)).toBe(1);
      expect(+yuga(-1.9)).toBe(-1);
      expect(Object.is(yuga(-0).$e, 0)).toBe(true);
      expect(Object.is(yuga(-0.5).$e, 0)).toBe(true);
    });

    it("should read numbers as moments in any time zone", () => {
      for (const zone of ["UTC", "Asia/Tokyo", "America/St_Johns"]) {
        expect(+yuga(1715767230040, { zone })).toBe(1715767230040);
      }
    });
  });

  describe("Dates", () => {
    const dates = [
      new Date(2024, 4, 15, 10, 20, 30, 40),
      new Date(0),
      new Date(-1),
      new Date(8.64e15),
      new Date(-8.64e15),
      // NOTE: `new Date("garbage")` is the same invalid date.
      new Date(Number.NaN),
    ];

    // NOTE: A date is a moment, nothing here depends on the system's time zone.
    it.each(dates)("should parse %s the same as Day.js", (date) => {
      expect(stateOf(yuga(date))).toEqual(stateOf(dayjs(date)));
      expect(stateOf(yuga(date, { utc: true }))).toEqual(stateOf(dayjs.utc(date)));
    });

    it("should copy the date rather than keep a reference to it", () => {
      const date = new Date(2024, 4, 15);
      const instance = yuga(date);

      date.setFullYear(2000);

      expect(instance.year).toBe(2024);
      expect(instance.toDate()).not.toBe(date);
    });

    it("should keep the years 0-99 of a date", () => {
      const date = new Date(0);

      date.setFullYear(50, 0, 1);

      expect(yuga(date).year).toBe(50);
      expect(dayjs(date).year()).toBe(50);
    });
  });

  describe("Instances", () => {
    it("should keep the moment the same as Day.js", () => {
      for (const value of ["2024-05-15 10:20", "2024-01-31", null]) {
        expect(stateOf(yuga(yuga(value)))).toEqual(stateOf(dayjs(dayjs(value))));
      }
    });

    it("should keep the time zone and the locale", () => {
      const tokyo = yuga.tz("2024-05-15 10:20", "Asia/Tokyo").locale("fr");
      const copy = yuga(tokyo);

      expect(copy).not.toBe(tokyo);
      expect([copy.$e, copy.$z, copy.$l]).toEqual([tokyo.$e, "Asia/Tokyo", "fr"]);
      // NOTE: Parsables with a time zone of their own keep it over `utc`, not over `zone`.
      expect(yuga(tokyo, { utc: true }).$z).toBe("Asia/Tokyo");
      expect(yuga(tokyo, { zone: "Europe/Berlin" }).$z).toBe("Europe/Berlin");
      expect(yuga(tokyo, { zone: "Europe/Berlin" }).hour).toBe(3);
      expect(yuga(tokyo, { locale: "de" }).localeName).toBe("de");
    });

    it("should keep invalid instances invalid", () => {
      expect(yuga(yuga(null)).isValid()).toBe(false);
      expect(yuga(yuga.tz(null, "Asia/Tokyo")).$z).toBe("Asia/Tokyo");
    });
  });

  describe("Temporal values", () => {
    it("should keep the moment and the time zone of a zoned date time", () => {
      const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.040+05:45[Asia/Kathmandu]");
      const instance = yuga(zoned);

      expect(+instance).toBe(zoned.epochMilliseconds);
      expect(instance.$z).toBe("Asia/Kathmandu");
      expect(instance.$T?.equals(zoned)).toBe(true);
      expect([instance.hour, instance.minute, instance.offset]).toEqual([10, 20, "+05:45"]);
      expect(yuga(zoned, { zone: "UTC" }).hour).toBe(4);
    });

    it("should read an instant as a moment in the system time zone", () => {
      const instant = Temporal.Instant.from("2024-05-15T10:20:30.040Z");

      const zoned = instant.toZonedDateTimeISO(system);

      expect(+yuga(instant)).toBe(instant.epochMilliseconds);
      expect([yuga(instant).format("YYYY-MM-DD HH:mm:ss.SSS"), utcOffsetOf(yuga(instant))]).toEqual(
        [
          `${zoned.toPlainDate()} ${zoned.toPlainTime().toString({ fractionalSecondDigits: 3 })}`,
          zoned.offsetNanoseconds / 6e10,
        ]
      );
      expect(yuga(instant).$z).toBeUndefined();
      expect(yuga(instant, { utc: true }).hour).toBe(10);
      // NOTE: Nanoseconds are truncated to milliseconds.
      expect(+yuga(Temporal.Instant.fromEpochNanoseconds(1_999_999n))).toBe(1);
      expect(+yuga(Temporal.Instant.fromEpochNanoseconds(-1n))).toBe(-1);
    });

    it("should read plain date times as wall clocks in the system time zone, the same as Temporal", () => {
      for (const value of [
        "2024-05-15T10:20:30.040",
        "2024-05-15T10:20:30.123456789",
        "2024-01-01T00:00",
        // NOTE: DST, 02:30 doesn't exist (moves forward) and 01:30 happens twice (the earlier one).
        "2024-03-10T02:30",
        "2024-11-03T01:30",
      ]) {
        expect(+yuga(Temporal.PlainDateTime.from(value))).toBe(
          Temporal.PlainDateTime.from(value).toZonedDateTime(system, {
            disambiguation: "compatible",
          }).epochMilliseconds
        );
        expect(stateOf(yuga(Temporal.PlainDateTime.from(value), { utc: true }))).toEqual(
          stateOf(dayjs.utc(value))
        );
      }
    });

    it("should read plain dates as midnight in the system time zone, the same as Temporal", () => {
      for (const value of ["2024-05-15", "2024-02-29", "1970-01-01", "2024-03-10", "2024-11-03"]) {
        expect(+yuga(Temporal.PlainDate.from(value))).toBe(
          Temporal.PlainDate.from(value).toZonedDateTime(system).epochMilliseconds
        );
        expect(stateOf(yuga(Temporal.PlainDate.from(value), { utc: true }))).toEqual(
          stateOf(dayjs.utc(value))
        );
      }
    });

    it("should read plain values in the time zone the same as Temporal", () => {
      const zones = ["Asia/Tokyo", "Europe/Berlin", "America/Sao_Paulo", "Pacific/Apia"];

      for (const zone of zones) {
        // NOTE: São Paulo skipped the midnight of 2018-11-04, Apia the whole of 2011-12-30.
        for (const value of ["2024-05-15", "2018-11-04", "2011-12-30", "0050-01-01"]) {
          const date = Temporal.PlainDate.from(value);

          expect(+yuga(date, { zone })).toBe(
            date.toPlainDateTime().toZonedDateTime(zone).epochMilliseconds
          );
        }
        for (const value of ["2024-03-31T02:30", "2024-10-27T02:30", "2011-12-30T12:00"]) {
          const dateTime = Temporal.PlainDateTime.from(value);

          expect(+yuga.tz(dateTime, zone)).toBe(dateTime.toZonedDateTime(zone).epochMilliseconds);
        }
      }
    });

    it("should keep the years 0-99 of plain values", () => {
      const date = Temporal.PlainDate.from("0050-01-01");

      expect(yuga(date).year).toBe(50);
      expect(+yuga(date)).toBe(date.toZonedDateTime(system).epochMilliseconds);
      expect(yuga(Temporal.PlainDateTime.from("0005-06-15T10:20"), { utc: true }).format()).toBe(
        "0005-06-15T10:20:00Z"
      );
    });
  });

  describe("Other values", () => {
    it("should read a year starting with 0 and an offset, and only digits, as Date does", () => {
      expect(yuga("0999-01-01+01:00").valueOf()).toBe(new Date("0999-01-01+01:00").getTime());
      expect(yuga("123").valueOf()).toBe(new Date("123").getTime());
    });

    // NOTE: Not parsables (without `yugajs/addons/inputs`), Day.js falls back to the `Date`
    // constructor, which reads each of them differently in each engine: they are invalid.
    it.each([
      { name: "an empty object", value: {} },
      { name: "true", value: true },
      { name: "false", value: false },
      { name: "an array of fields", value: [2024, 4, 15] },
      { name: "an object with a toString", value: { toString: () => "2024/05/15" } },
    ])("should read $name as invalid without an addon that reads it", ({ value }) => {
      expect(
        base
          .with(customParseFormat)(value as never)
          .isValid()
      ).toBe(false);
      expect(base(value as never).valueOf()).toBeNaN();
    });

    // NOTE: `String(value)` throws on each of these, reading one never does.
    it("should read a String object whose toString throws as its string", () => {
      const value = Object.assign(new String("2024-05-15"), {
        toString() {
          throw new Error("boom");
        },
      });

      expect(base(value as never).valueOf()).toBe(base("2024-05-15").valueOf());
    });

    it.each([
      {
        name: "a null-prototype object tagged as a String",
        make: () => Object.create(null, { [Symbol.toStringTag]: { value: "String" } }),
      },
      {
        name: "an object with its own length that is not a String",
        make: () => Object.create(String.prototype, { length: { value: 3 } }),
      },
      {
        name: "an object tagged as a String whose toString throws",
        make: () => ({
          [Symbol.toStringTag]: "String",
          toString() {
            throw new Error("boom");
          },
        }),
      },
    ])("should read $name as invalid, and never throw with the inputs addon", ({ make }) => {
      expect(() => base(make() as never)).not.toThrow();
      expect(base(make() as never).isValid()).toBe(false);
      expect(base.utc(make() as never).isValid()).toBe(false);
      // NOTE: `inputs` reads an object as fields, whether it is a date is its call, not a throw.
      expect(() => base.with(inputs)(make() as never)).not.toThrow();
    });

    // NOTE: A shift wraps at 32, the lengths 42, 48, 51 and 55 look like the shapes' 10, 16, 19 and 23.
    it.each([42, 48, 51, 55].flatMap((length) => ["", "Z"].map((end) => [length, end] as const)))(
      "should read a string of %i characters with a tail after a date as invalid (%j)",
      (length, end) => {
        const text =
          "2020-01-01T10:20:30.123".slice(0, length - 32).padEnd(length - end.length, "x") + end;

        expect(base(text).isValid()).toBe(false);
        expect(base.utc(text).isValid()).toBe(false);
      }
    );

    it.each(["May 15, 2024", "2024-05-15T10:20:30", "2024-05-15T10:20:30+02:00", "garbage"])(
      "should read a String object as its string %s, hooks included",
      (value) => {
        expect(base(new String(value) as never).valueOf()).toEqual(base(value).valueOf());
        expect(
          base
            .with(lenientParse)(new String(value) as never)
            .valueOf()
        ).toEqual(base.with(lenientParse)(value).valueOf());
        expect(base.utc(new String(value) as never).valueOf()).toEqual(base.utc(value).valueOf());
      }
    );

    it("should read a String object as its string where core reads a parsable without a config", () => {
      expect(base.$.epoch(new String("2024-05-15T10:20:30Z") as never)).toBe(
        Date.UTC(2024, 4, 15, 10, 20, 30)
      );
    });

    it("should read a String object like its string with a format", () => {
      const parse = valid(base.with(customParseFormat));

      expect(parse(new String("15/05/2024") as never, "DD/MM/YYYY").valueOf()).toBe(
        parse("15/05/2024", "DD/MM/YYYY").valueOf()
      );
    });
  });
});

/**
 * The moment of a wall clock string in the system's time zone, from Temporal (a skipped one moved
 * forward, a repeated one the earlier), or `undefined` where Temporal doesn't read it.
 */
const wallClock = (value: string) => {
  try {
    return Temporal.PlainDateTime.from(value).toZonedDateTime(system, {
      disambiguation: "compatible",
    }).epochMilliseconds;
  } catch {
    return undefined;
  }
};

describe("Strings", () => {
  const loose = [
    "2024",
    "2024-05",
    "2024-5",
    "202405",
    "2024/5",
    "2024-05-15",
    "2024-5-5",
    "2024/05/15",
    "2024/5/15",
    "20240515",
    "2024-05-15 10",
    "2024-05-15T10",
    "2024-05-15 10:20",
    "2024-05-15 1:2",
    "2024-05-15 10:20:30",
    "2024-05-15T10:20:30",
    "2024-05-15t10:20:30",
    "2024-05-15  10:20",
    "2024-05-15T 10:20",
    "20240515 102030",
    "20240515T102030",
    "2024-05-15 10:20:30:040",
    "2024-12-31 23:59:59.999",
    "2024-02-29",
    // NOTE: DST, 02:30 doesn't exist (moves forward) and 01:30 happens twice (the earlier one).
    "2024-03-10 02:30",
    "2024-03-10 03:00",
    "2024-11-03 01:30",
    "2024-11-03 02:00",
  ];
  // NOTE: Not 1 or 2 digits: without an offset Day.js reads them as milliseconds ("5" is 5 ms),
  // here they are fractions of a second (`should read a fraction of a second as a fraction`).
  const fractions = ["040", "0405", "12345", "123456", "1234567", "12345678", "123456789"];
  const utcAndOffsets = [
    "2024-05-15T10:20:30Z",
    // NOTE: Lowercase `t` and `z` are read the same in every engine (Firefox's and WebKit's `Date`,
    // so Day.js there, reject them), see `iso.test.ts`.
    "2024-05-15T10:20Z",
    "2024-05-15Z",
    "2024-05-15T10:20:30+02:00",
    "2024-05-15T10:20:30-02:00",
    "2024-05-15T10:20:30+0200",
    "2024-05-15T10:20:30-0530",
    "2024-05-15T10:20:30+05:45",
    "2024-05-15T10:20:30+14:00",
    "2024-05-15T10:20:30-12:00",
    "2024-05-15T10:20:30+00:00",
    "2024-05-15T10:20:30.123+05:30",
    "2024-05-15 10:20:30+02:00",
    "2024-03-10T02:30:00-05:00",
    "+275760-09-13T00:00:00Z",
    "+275760-09-13T00:00:00.001Z",
    "-271821-04-20T00:00:00Z",
    "-271821-04-19T23:59:59.999Z",
  ];
  const whitespace = [
    " 2024-05-15",
    "2024-05-15 ",
    "\t2024-05-15",
    "2024-05-15\n",
    " 2024-05-15 10:20 ",
    "2024-05-15T10:20:30Z ",
    " 2024-05-15T10:20:30Z",
  ];
  const others = [
    "",
    " ",
    "garbage",
    "NaN",
    "Infinity",
    "2024-",
    "2024--05",
    "24-05-15",
    "12345",
    "1715767230040",
    "May 15, 2024",
    "15 May 2024 10:20 GMT+0200",
    "Wed, 15 May 2024 10:20:30 GMT",
    "Wed May 15 2024 10:20:30 GMT-0400 (Eastern Daylight Time)",
    "2024-05-15T10:20:30+25:00",
    "2024-05-15T10:20:30.Z",
  ];

  it.each(loose)("should parse the loose %j the same as Day.js and Temporal", (value) => {
    // NOTE: Day.js is the reference for what's valid and for the strings Temporal doesn't read
    // (loose or overflowing ones), a wall clock in the system's time zone is Temporal's.
    const zoned = wallClock(value);

    expect(yuga(value).isValid()).toBe(dayjs(value).isValid());
    expect(+yuga(value)).toBe(zoned ?? +dayjs(value));
    expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
    expect(stateOf(yuga(value, { utc: true }))).toEqual(stateOf(dayjs.utc(value)));
  });

  it.each(fractions)("should parse a fraction of %j the same as Day.js", (fraction) => {
    for (const value of [`2024-05-15T10:20:30.${fraction}`, `2024-05-15T10:20:30.${fraction}Z`]) {
      expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
      expect(stateOf(yuga(value, { utc: true }))).toEqual(stateOf(dayjs.utc(value)));
    }
  });

  it.each([
    ["5", 500],
    ["04", 40],
    ["12", 120],
    ["040", 40],
    ["123456789", 123],
    ["9999999999", 999],
  ])("should read a fraction of a second as a fraction: %j", (fraction, millisecond) => {
    const values = ["T10:20:30", " 10:20:30"].flatMap((time) => {
      const text = `2024-05-15${time}.${fraction}`;

      return [text, `${text}Z`, `${text}+02:00`, `+002024-05-15${time}.${fraction}`];
    });

    expect(
      values.flatMap((value) => [
        yuga(value).millisecond,
        yuga(value, { utc: true }).millisecond,
        yuga.tz(value, "Europe/Berlin").millisecond,
      ])
    ).toEqual(values.flatMap(() => [millisecond, millisecond, millisecond]));
  });

  // NOTE: Every one of them has a `Z` or an offset, so it's a moment whichever the system's time zone
  // is, and Day.js is the reference for all of it.
  it.each(utcAndOffsets)("should parse %j the same as Day.js", (value) => {
    expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
    expect(stateOf(yuga(value, { utc: true }))).toEqual(stateOf(dayjs.utc(value)));
    // NOTE: A moment, the time zone doesn't change it.
    expect(+yuga.tz(value, "Asia/Tokyo")).toBe(+yuga(value));
  });

  it.each(whitespace)("should parse %j the same as Day.js", (value) => {
    expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
  });

  it.each(others)("should parse %j the same as Day.js", (value) => {
    expect(stateOf(yuga(value))).toEqual(stateOf(dayjs(value)));
  });

  describe("The fixed-width scanner", () => {
    const dates = [
      "2024-05-15",
      "2024-02-29",
      "2023-02-29",
      "2024-02-30",
      "2024-02-31",
      "2024-04-31",
      "2024-12-31",
      "2024-01-01",
      "0000-01-01",
      "0050-07-25",
      "0099-12-31",
      "0100-01-01",
      "1969-12-31",
      "1900-01-01",
      "1970-01-01",
      "9999-12-31",
      "2024-00-15",
      "2024-13-15",
      "2024-05-00",
      "2024-05-32",
      "2024-5-15",
      "2024-05-1",
      "2024-05-1x",
      "2024/05/15",
      "20240515",
      "x024-05-15",
    ];
    const times = [
      "00:00",
      "10:20",
      "23:59",
      "24:00",
      "25:00",
      "10:60",
      "10:20:00",
      "10:20:30",
      "10:20:59",
      "10:20:60",
      "10:20:61",
      "23:59:60",
      "10:20:30.000",
      "10:20:30.5",
      "10:20:30.05",
      "10:20:30.123",
      "10:20:30.1234",
      "10:20:30.123456789",
      "10:20:60.999",
      "02:30",
      "1:20",
      "10:2",
      "10:20:3",
      "10-20",
      "10:20:30,123",
      "10:20:30.12x",
    ];
    // NOTE: A date with a time, in each separator the scanner reads (and the ones it leaves to the
    // regex, the lowercase `t` and two spaces).
    const strings = [
      ...dates,
      ...dates.flatMap((date) => times.flatMap((time) => [`${date}T${time}`, `${date} ${time}`])),
    ];

    it("should read the same as the regex for every shape, in the system's time zone", () => {
      for (const value of strings) {
        const actual = yuga(value);
        // NOTE: A date alone with a "t" after it is not ISO 8601, `lenient-parse` rolls it over:
        // Temporal says which dates don't exist.
        const rejected = /^\d{4}-\d\d-\d\d$/.test(value) && !exists(value);
        const expected = rejected ? yuga(NaN) : yuga(slow(value));

        expect([value, Object.is(+actual, +expected), actual.isValid()]).toEqual([
          value,
          true,
          expected.isValid(),
        ]);
      }
    });

    it("should read the same as the regex in a time zone", () => {
      for (const value of strings.filter((_, index) => index % 7 === 0)) {
        for (const zone of ["Asia/Kolkata", "America/New_York", "UTC"]) {
          expect([value, +yuga.tz(value, zone)]).toEqual([value, +yuga.tz(slow(value), zone)]);
        }
      }
    });

    it("should read a leap second as the second before it", () => {
      expect(yuga("2024-05-15T10:20:60").second).toBe(59);
      expect(yuga("2024-05-15 10:20:60.500").millisecond).toBe(500);
    });

    it("should read a nonexistent day as invalid", () => {
      expect(yuga("2024-02-30").isValid()).toBe(false);
      expect(yuga("2023-02-29 10:20").isValid()).toBe(false);
    });

    it("should read the years 0 to 99 as the years themselves", () => {
      expect(yuga("0050-07-25 08:48").year).toBe(50);
      expect(yuga("0000-01-01").year).toBe(0);
    });

    it("should leave anything else to the regex and to Date", () => {
      expect(yuga("2024-05-15t10:20:30").format()).toBe(yuga("2024-05-15T10:20:30").format());
      expect(+yuga("2024-05-15T10:20:30+05:45")).toBe(Date.parse("2024-05-15T10:20:30+05:45"));
      expect(+yuga("2024-05-15  10:20")).toBe(+new Date(2024, 4, 15, 10, 20));
      expect(yuga("x".repeat(42)).isValid()).toBe(false);
    });
  });

  it("should read loose strings as local wall clocks, unlike Date", () => {
    expect(+yuga("2024-05-15")).toBe(+new Date(2024, 4, 15));
    // NOTE: `Date` reads a date alone as UTC, yuga at the system's offset that day.
    expect(+yuga("2024-05-15") - Date.parse("2024-05-15")).toBe(
      -Temporal.PlainDate.from("2024-05-15").toZonedDateTime(system).offsetNanoseconds / 1e6 + 0
    );
    expect(+yuga("2024-05-15", { utc: true })).toBe(Date.parse("2024-05-15"));
  });

  it.each(<((length: number) => string)[]>[
    (length) => "\t".repeat(length),
    (length) => `${"\t".repeat(length)}x`,
    (length) => `${" ".repeat(length)}+01:00x`,
    (length) => `2024-05-15${"T".repeat(length)}`,
  ])("should parse long runs of separators in linear time (%#)", (text) => {
    // NOTE: A run 8 times as long takes 8 times as long, 64 when each separator scans to the end.
    checkRatio(
      () => yuga(text(8e4)),
      () => yuga(text(1e4)),
      24
    );
    expect(yuga(text(1e5)).isValid()).toBe(dayjs(text(1e5)).isValid());
  });

  // NOTE: Strings without a digit skip `Date.parse` (perf), which reads none of them in any engine.
  it.each([
    "not a date",
    "May",
    "Tuesday",
    "now",
    "today",
    "Z",
    "GMT",
    "Wed, May GMT",
    "",
    "Infinity",
  ])("should be invalid without a digit, the same as Day.js (%j)", (value) => {
    expect(Number.isNaN(Date.parse(value))).toBe(true);
    expect(yuga(value).isValid()).toBe(false);
    expect(yuga(value).isValid()).toBe(dayjs(value).isValid());
    expect(yuga(value, { utc: true }).isValid()).toBe(false);
    expect(yuga.tz(value, "Asia/Tokyo").isValid()).toBe(false);
  });

  it("should still read a string with a digit through `Date`", () => {
    expect(yuga("May 15 2024").valueOf()).toBe(Date.parse("May 15 2024"));
  });
});

describe("Custom formats", () => {
  freezeNow();

  // NOTE: Every token, and the fields a format doesn't have default to now (2026-07-04 11:30).
  const cases = [
    ["2024", "YYYY"],
    ["24", "YY"],
    ["5", "M"],
    ["12", "M"],
    ["05", "MM"],
    ["May", "MMM"],
    ["Sep", "MMM"],
    ["September", "MMMM"],
    ["5", "D"],
    ["31", "D"],
    ["05", "DD"],
    ["0", "H"],
    ["23", "H"],
    ["07", "HH"],
    ["7 PM", "h A"],
    ["07 pm", "hh a"],
    ["5", "m"],
    ["05", "mm"],
    ["5", "s"],
    ["05", "ss"],
    ["040", "SSS"],
    ["1715767230", "X"],
    ["1715767230.5", "X"],
    ["-1715767230", "X"],
    ["1715767230040", "x"],
    ["-1000", "x"],
    ["2024-05-15 10:20:30.040", "YYYY-MM-DD HH:mm:ss.SSS"],
    ["15/05/2024 10:20", "DD/MM/YYYY HH:mm"],
    ["5/7/2024", "M/D/YYYY"],
    ["15 5 2024", "D M YYYY"],
    ["May 15th, 2024 3:04 pm", "MMMM Do, YYYY h:mm a"],
    ["15th May 2024", "Do MMMM YYYY"],
    ["1st Jan 2024", "Do MMM YYYY"],
    ["2nd Feb 2024", "Do MMM YYYY"],
    ["3rd Mar 2024", "Do MMM YYYY"],
    ["11th Apr 2024", "Do MMM YYYY"],
    ["22nd Jun 2024", "Do MMM YYYY"],
    ["31st Dec 2024", "Do MMM YYYY"],
    ["2024-05-15T10:20:30Z", "YYYY-MM-DDTHH:mm:ssZ"],
    ["2024-05-15T10:20:30+05:30", "YYYY-MM-DDTHH:mm:ssZ"],
    ["2024-05-15T10:20:30-0800", "YYYY-MM-DDTHH:mm:ssZ"],
    ["2024-05-15T10:20:30+0530", "YYYY-MM-DDTHH:mm:ssZZ"],
    ["2024-05-15T10:20:30-08:00", "YYYY-MM-DDTHH:mm:ssZZ"],
    ["2024-05-15T10:20:30.040+05:45", "YYYY-MM-DDTHH:mm:ss.SSSZ"],
    ["at 2024", "[at] YYYY"],
    ["2024 at 10", "YYYY [at] H"],
    ["[2024]", "[[]YYYY[]]"],
    ["2024 MM", "YYYY [MM]"],
    ["2024-05-15 extra", "YYYY-MM-DD"],
    ["2024 2", "YYYY Q"],
    // NOTE: Missing fields: a year alone is January 1st, a month alone the 1st of the current year.
    ["2024 15", "YYYY DD"],
    ["05 15", "MM DD"],
    ["10:20", "HH:mm"],
    ["3 PM", "h A"],
    ["2024-05", "YYYY-MM"],
  ] as const;
  // NOTE: Values out of range overflow in Day.js (and yuga), Moment.js makes them invalid.
  const overflows = [
    ["2024-02-30", "YYYY-MM-DD"],
    ["2024-13-01", "YYYY-MM-DD"],
    ["2024-05-15 25:00", "YYYY-MM-DD HH:mm"],
    ["2024-05-15 10:61", "YYYY-MM-DD HH:mm"],
  ] as const;
  // NOTE: Strings that don't match the format, invalid in Day.js (Moment.js is more lenient).
  const invalid = [
    ["garbage", "YYYY-MM-DD"],
    ["", "YYYY"],
    ["20", "YYYY"],
    ["2024", "YYYY-MM"],
    ["2024-05", "YYYY-MM-DD"],
    ["2024-5-15", "YYYY-MM-DD"],
    ["Foo 2024", "MMM YYYY"],
    ["Sept 2024", "MMM YYYY"],
    ["2024-05-15T10:20:30.5", "YYYY-MM-DDTHH:mm:ss.SSS"],
  ] as const;

  it.each(cases)("should parse %j as %j the same as Day.js and Moment.js", (value, format) => {
    expect(stateOf(yuga(value, format))).toEqual(stateOf(dayjs(value, format)));
    expect(stateOf(yuga(value, format))).toEqual(stateOf(moment(value, format)));
  });

  it.each(cases)("should parse %j as %j in UTC the same as Day.js", (value, format) => {
    // NOTE: Day.js takes the missing date from the system's time zone, yuga from UTC (see "should
    // default to now in the time zone of the instance"), a "now" on the same day in both.
    const offset = localNow.offsetNanoseconds / 1e6;

    vi.setSystemTime(Date.UTC(2026, 6, 4, 12) - offset / 2);
    expect(stateOf(yuga(value, { format, utc: true }))).toEqual(stateOf(dayjs.utc(value, format)));
  });

  it.each(overflows)("should overflow %j as %j the same as Day.js", (value, format) => {
    expect(stateOf(yuga(value, format))).toEqual(stateOf(dayjs(value, format)));
    expect(moment(value, format).isValid()).toBe(false);
  });

  it.each(invalid)("should not parse %j as %j, the same as Day.js", (value, format) => {
    expect(stateOf(yuga(value, format))).toEqual(stateOf(dayjs(value, format)));
    expect(yuga(value, format).isValid()).toBe(false);
  });

  it("should read 12 AM as midnight and 12 PM as noon the same as Day.js and Moment.js", () => {
    for (let hour = 0; hour <= 12; hour += 1) {
      // NOTE: Day.js's `A` only reads "AM" / "PM" and `a` only "am" / "pm".
      for (const [meridiem, format, width] of [
        ["AM", "YYYY-MM-DD h:mm A", 1],
        ["PM", "YYYY-MM-DD hh:mm A", 2],
        ["am", "YYYY-MM-DD H:mm a", 1],
        ["pm", "YYYY-MM-DD HH:mm a", 2],
      ] as const) {
        const value = `2024-05-15 ${String(hour).padStart(width, "0")}:30 ${meridiem}`;

        expect(stateOf(yuga(value, format))).toEqual(stateOf(dayjs(value, format)));
        expect(stateOf(yuga(value, format))).toEqual(stateOf(moment(value, format)));
      }
    }
    expect(yuga("12:00 AM", "hh:mm A").hour).toBe(0);
    expect(yuga("12:00 PM", "hh:mm A").hour).toBe(12);
    expect(yuga("12:59 am", "hh:mm a").hour).toBe(0);
    expect(yuga("01:00 PM", "hh:mm A").hour).toBe(13);
    expect(yuga("11:59 PM", "hh:mm A").hour).toBe(23);
  });

  it("should read the meridiem case-insensitively (the same as Moment.js)", () => {
    for (const [value, format] of [
      ["3:30 pm", "h:mm A"],
      ["3:30 Pm", "h:mm A"],
      ["3:30 PM", "h:mm a"],
      ["12:30 Am", "h:mm a"],
    ] as const) {
      expect(stateOf(yuga(value, format))).toEqual(stateOf(moment(value, format)));
    }
    // NOTE: Day.js reads the other case as AM.
    expect(dayjs("3:30 pm", "h:mm A").hour()).toBe(3);
  });

  it("should keep 24-hour hours after PM the same as Day.js and Moment.js", () => {
    for (let hour = 13; hour <= 23; hour += 1) {
      expect(stateOf(yuga(`${hour}:30 PM`, "H:mm A"))).toEqual(
        stateOf(dayjs(`${hour}:30 PM`, "H:mm A"))
      );
      expect(stateOf(yuga(`${hour}:30 PM`, "H:mm A"))).toEqual(
        stateOf(moment(`${hour}:30 PM`, "H:mm A"))
      );
    }
  });

  // NOTE: An hour past 12 is already in 24-hour time, an AM doesn't turn 13:30 into 01:30.
  it("should keep 24-hour hours after AM the same as Day.js and Moment.js", () => {
    for (let hour = 13; hour <= 23; hour += 1) {
      expect(yuga(`${hour}:30 AM`, "H:mm A").hour).toBe(hour);
      expect(stateOf(yuga(`${hour}:30 AM`, "H:mm A"))).toEqual(
        stateOf(dayjs(`${hour}:30 AM`, "H:mm A"))
      );
      expect(stateOf(yuga(`${hour}:30 AM`, "H:mm A"))).toEqual(
        stateOf(moment(`${hour}:30 AM`, "H:mm A"))
      );
    }
  });

  it("should pivot two-digit years at 68 the same as Day.js and Moment.js", () => {
    for (let year = 0; year < 100; year += 1) {
      const value = `${String(year).padStart(2, "0")}-05-15`;

      expect(stateOf(yuga(value, "YY-MM-DD"))).toEqual(stateOf(dayjs(value, "YY-MM-DD")));
      expect(stateOf(yuga(value, "YY-MM-DD"))).toEqual(stateOf(moment(value, "YY-MM-DD")));
    }
    expect(yuga("68", "YY").year).toBe(2068);
    expect(yuga("69", "YY").year).toBe(1969);
    expect(yuga("00", "YY").year).toBe(2000);
    expect(yuga("99", "YY").year).toBe(1999);
  });

  it("should default the fields a format doesn't have to now", () => {
    // NOTE: Today in the system's time zone, written by Temporal.
    const today = localNow.toPlainDate();

    expect(yuga("10:20", "HH:mm").format()).toBe(local(today, 10, 20));
    expect(yuga("15", "DD").format()).toBe(local(today.with({ day: 15 })));
    expect(yuga("05", "MM").format()).toBe(local(today.with({ month: 5, day: 1 })));
    expect(yuga("2024", "YYYY").format()).toBe(local(Temporal.PlainDate.from("2024-01-01")));
    expect(yuga("2024 15", "YYYY DD").format()).toBe(local(Temporal.PlainDate.from("2024-01-15")));
  });

  it("should default to now in the time zone of the instance", () => {
    // NOTE: It is already July 5th in Tokyo, Day.js's `tz` takes the date from the system's zone.
    const today = Temporal.Instant.fromEpochMilliseconds(NOW)
      .toZonedDateTimeISO("Asia/Tokyo")
      .toPlainDate();

    expect(today.toString()).toBe("2026-07-05");
    expect(+yuga.tz("10:20", "HH:mm", "Asia/Tokyo")).toBe(
      today.toPlainDateTime({ hour: 10, minute: 20 }).toZonedDateTime("Asia/Tokyo")
        .epochMilliseconds
    );
    expect(yuga("10:20", { format: "HH:mm", utc: true }).format()).toBe("2026-07-04T10:20:00Z");
  });

  it("should read an offset or a timestamp as a moment in any time zone", () => {
    const value = "2024-05-15T10:20:30+05:30";

    for (const zone of ["UTC", "Asia/Tokyo", "Europe/Berlin"]) {
      expect(+yuga.tz(value, "YYYY-MM-DDTHH:mm:ssZ", zone)).toBe(Date.UTC(2024, 4, 15, 4, 50, 30));
      expect(+yuga.tz("1715767230", "X", zone)).toBe(1715767230000);
    }
  });

  it("should read wall clocks in a time zone the same as Day.js's tz", () => {
    for (const zone of ["UTC", "Asia/Tokyo", "Europe/Berlin", "Asia/Kathmandu"]) {
      const value = "15/05/2024 10:20";

      expect(+yuga.tz(value, "DD/MM/YYYY HH:mm", zone)).toBe(
        +dayjs.tz(value, "DD/MM/YYYY HH:mm", zone)
      );
    }
  });

  it("should read month names in the locale the same as Day.js and Moment.js", () => {
    for (const [value, format] of [
      ["15 mayo 2024", "D MMMM YYYY"],
      ["1 enero 2024", "D MMMM YYYY"],
      ["15 may 2024", "D MMM YYYY"],
      ["31 dic 2024", "D MMM YYYY"],
    ] as const) {
      expect(stateOf(yuga(value, format, "es"))).toEqual(stateOf(dayjs(value, format, "es")));
      expect(stateOf(yuga(value, format, "es"))).toEqual(stateOf(moment(value, format, "es")));
      expect(yuga(value, format, "es").localeName).toBe("es");
    }
  });
});

describe("Intentional differences", () => {
  it("should keep the years 0000-0099 as written (Day.js reads them as 1900-1999)", () => {
    for (const [value, year] of [
      ["0000-01-01", 0],
      ["0001-05-15", 1],
      ["0050-01-01", 50],
      ["0099-12-31 23:59", 99],
      ["0100-01-01", 100],
    ] as const) {
      expect(yuga(value).year).toBe(year);
      expect(yuga(value, "YYYY-MM-DD").year).toBe(year);
      expect(yuga(value, { utc: true }).year).toBe(year);
      expect(yuga.tz(value, "Europe/Berlin").year).toBe(year);
    }
    expect(dayjs("0050-01-01").year()).toBe(1950);
    expect(yuga("0050-01-01", { utc: true }).toISOString()).toBe("0050-01-01T00:00:00.000Z");
    expect(yuga("0050-03-01").day).toBe(1);
  });

  it("should require the separators of the format (Day.js and Moment.js skip them)", () => {
    for (const [value, format] of [
      ["2024/05/15", "YYYY-MM-DD"],
      ["2024.05.15", "YYYY-MM-DD"],
      ["x2024", "YYYY"],
      ["2024-05-15 10.20", "YYYY-MM-DD HH:mm"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(false);
      expect(dayjs(value, format).isValid()).toBe(true);
      expect(moment(value, format).isValid()).toBe(true);
    }
    expect(+yuga("2024/05/15", "YYYY/MM/DD")).toBe(+new Date(2024, 4, 15));
  });

  it("should read month names case-insensitively, short or long (the same as Moment.js)", () => {
    for (const value of ["may 2024", "MAY 2024", "mAy 2024"]) {
      expect(+yuga(value, "MMM YYYY")).toBe(+new Date(2024, 4, 1));
      expect(+yuga(value, "MMM YYYY")).toBe(+moment(value, "MMM YYYY"));
      expect(dayjs(value, "MMM YYYY").isValid()).toBe(false);
    }
    expect(+yuga("September 2024", "MMM YYYY")).toBe(+new Date(2024, 8, 1));
    expect(+yuga("Sep 2024", "MMMM YYYY")).toBe(+new Date(2024, 8, 1));
  });

  it("should read a string second argument as a format (Day.js core ignores it)", () => {
    // NOTE: "es" is the literal "e" followed by the `s` token, "2024-05-15" doesn't match.
    const instance = yuga("2024-05-15", "es");

    expect(instance.isValid()).toBe(false);
    expect(instance.localeName).toBeNull();
    expect(+yuga("e5", "es")).toBe(+yuga("0:0:5", "H:m:s"));
    // NOTE: The format and locale signature, or the options, set the locale.
    expect(yuga("2024-05-15", "YYYY-MM-DD", "es").localeName).toBe("es");
    expect(yuga("2024-05-15", { locale: "es" }).localeName).toBe("es");
    expect(+yuga("2024-05-15", { locale: "es" })).toBe(+dayjs("2024-05-15"));
  });
});

describe("Options", () => {
  it("should read wall clocks in UTC the same as Day.js", () => {
    for (const value of ["2024-05-15 10:20", "2024-03-10 02:30", "2024-05-15T10:20:30+02:00"]) {
      const instance = yuga(value, { utc: true });

      expect(stateOf(instance)).toEqual(stateOf(dayjs.utc(value)));
      expect(instance.$z).toBe("UTC");
      expect(instance.format()).toBe(dayjs.utc(value).format());
    }
    expect(yuga("2024-05-15 10:20", { utc: false }).$z).toBeUndefined();
  });

  it("should read wall clocks in a time zone the same as Day.js's tz", () => {
    for (const zone of ["Asia/Tokyo", "Europe/Berlin", "Asia/Kolkata", "America/Los_Angeles"]) {
      for (const value of ["2024-05-15 10:20", "2024-01-31", "2024-03-10 02:30"]) {
        const instance = yuga(value, { zone });

        expect(+instance).toBe(+dayjs.tz(value, zone));
        expect(+instance).toBe(+yuga.tz(value, zone));
        expect(instance.$z).toBe(zone);
      }
    }
  });

  it("should keep the moment of a string with an offset (Day.js's tz reads its wall clock)", () => {
    const value = "2024-05-15T10:20:30Z";

    expect(+yuga(value, { zone: "Asia/Tokyo" })).toBe(Date.UTC(2024, 4, 15, 10, 20, 30));
    expect(yuga(value, { zone: "Asia/Tokyo" }).hour).toBe(19);
    expect(dayjs.tz(value, "Asia/Tokyo").hour()).toBe(10);
  });

  it("should canonicalize the zone, which takes precedence over utc", () => {
    expect(yuga("2024-05-15", { zone: "asia/tokyo" }).$z).toBe("Asia/Tokyo");
    expect(yuga("2024-05-15", { zone: "Asia/Tokyo", utc: true }).$z).toBe("Asia/Tokyo");
    expect(yuga("2024-05-15 10:20", { zone: "+05:30" }).toISOString()).toBe(
      "2024-05-15T04:50:00.000Z"
    );
    expect(yuga("2024-05-15", { zone: "Mars/Olympus_Mons" }).isValid()).toBe(false);
    expect(yuga("2024-05-15", { zone: "Mars/Olympus_Mons" }).$z).toBeUndefined();
  });

  it("should set the locale, by name or by object", () => {
    expect(yuga("2024-05-15", { locale: "fr" }).format("MMMM")).toBe("mai");
    expect(yuga("2024-05-15", { locale: "fr" }).localeName).toBe("fr");
    // NOTE: An unknown locale is the global one, the same as Day.js.
    expect(yuga("2024-05-15", { locale: "xx-invalid-" }).localeName).toBe("en");
    expect(dayjs("2024-05-15", { locale: "xx-invalid-" }).locale()).toBe("en");
    expect(yuga.locale()).toBe("en");
  });

  it("should combine the format, the time zone and the locale", () => {
    const instance = yuga("15 mai 2024 10:20", {
      format: "D MMMM YYYY HH:mm",
      locale: "fr",
      zone: "Europe/Paris",
    });

    expect(instance.toISOString()).toBe("2024-05-15T08:20:00.000Z");
    expect([instance.$z, instance.$l]).toEqual(["Europe/Paris", "fr"]);
    expect(+yuga("15 mai 2024", "D MMMM YYYY", "fr")).toBe(+new Date(2024, 4, 15));
    expect(+yuga("15 mai 2024", "D MMMM YYYY", "fr")).toBe(
      +moment("15 mai 2024", "D MMMM YYYY", "fr")
    );
    expect(+new Yuga({ parsable: "15/05/2024", format: "DD/MM/YYYY", utc: true })).toBe(
      Date.UTC(2024, 4, 15)
    );
  });

  it("should ignore a format for parsables other than strings", () => {
    const date = new Date(2024, 4, 15);

    expect(+yuga(date, "YYYY")).toBe(+date);
    expect(+yuga(1715767230040, "YYYY")).toBe(1715767230040);
    expect(+yuga(Temporal.PlainDate.from("2024-05-15"), "DD/MM")).toBe(+date);
  });
});

describe("DST when parsing wall clocks", () => {
  // NOTE: Skipped wall clocks move forward and repeated ones use the earlier offset, the same as
  // `Date`, Day.js and Temporal's "compatible" disambiguation. New York's transitions as wall clocks
  // of the system's time zone, whichever it is (a gap or a repeat in some, none in others).
  const newYork = [
    "2024-03-10 01:59",
    "2024-03-10 02:00",
    "2024-03-10 02:30",
    "2024-03-10 02:59:59.999",
    "2024-03-10 03:00",
    "2024-11-03 00:59",
    "2024-11-03 01:00",
    "2024-11-03 01:30",
    "2024-11-03 01:59:59.999",
    "2024-11-03 02:00",
  ];

  it.each(newYork)("should read %j the same as Temporal", (value) => {
    // NOTE: The pin is for the data (these transitions exist in New York), not for Day.js, Temporal
    // is the reference in any zone.
    useSystemZone("America/New_York");

    const zone = Temporal.Now.timeZoneId();
    const expected = Temporal.PlainDateTime.from(value.replace(" ", "T")).toZonedDateTime(zone, {
      disambiguation: "compatible",
    }).epochMilliseconds;

    expect(+yuga(value)).toBe(expected);
    expect(+yuga(value, "YYYY-MM-DD HH:mm")).toBe(
      Temporal.PlainDateTime.from(value.slice(0, 16).replace(" ", "T")).toZonedDateTime(zone, {
        disambiguation: "compatible",
      }).epochMilliseconds
    );
  });

  it.each([
    ["Europe/Berlin", "2024-03-31 02:30"],
    ["Europe/Berlin", "2024-10-27 02:30"],
    ["Australia/Lord_Howe", "2024-10-06 02:15"],
    ["Australia/Lord_Howe", "2024-04-07 01:45"],
    ["America/Sao_Paulo", "2018-11-04 00:30"],
    ["Pacific/Apia", "2011-12-30 12:00"],
    ["Pacific/Chatham", "2024-09-29 02:45"],
    ["Pacific/Chatham", "2024-04-07 02:45"],
  ])("should read wall clocks in %s at %j the same as Temporal", (zone, value) => {
    const expected = Temporal.PlainDateTime.from(value.replace(" ", "T")).toZonedDateTime(zone);

    expect(+yuga.tz(value, zone)).toBe(expected.epochMilliseconds);
    expect(+yuga.tz(value, "YYYY-MM-DD HH:mm", zone)).toBe(expected.epochMilliseconds);
    expect(+yuga(value, { zone })).toBe(expected.epochMilliseconds);
    expect(yuga.tz(value, zone).format("YYYY-MM-DD HH:mm Z")).toBe(
      `${expected.toPlainDate()} ${expected.toPlainTime().toString().slice(0, 5)} ${expected.offset}`
    );
  });
});

describe("Bad input", () => {
  it("should not throw for a second argument that isn't a format", () => {
    for (const format of [true, 1, [2020], Symbol("s"), 1n]) {
      expect(() => yuga("2024-05-15", <never>format).format()).not.toThrow();
    }
  });

  it("should be invalid for an unknown time zone, not throw", () => {
    expect(yuga("2024-05-15", { zone: "Mars/Olympus" }).isValid()).toBe(false);
    expect(yuga.tz("2024-05-15", "Mars/Olympus").isValid()).toBe(false);
    expect(yuga("2024-05-15").tz("Mars/Olympus").isValid()).toBe(false);
  });
});

// NOTE: A `Date` of another realm (`vm`, an iframe, jsdom) has another prototype, in a browser and
// Node alike.
const foreignDate = (time: number): Date => {
  const date = new Date(time);

  Object.setPrototypeOf(date, { getTime: Date.prototype.getTime.bind(date) });

  return date;
};

describe("Dates of another realm", () => {
  it("should read a Date that isn't an instance of this realm's Date", () => {
    expect(foreignDate(5)).not.toBeInstanceOf(Date);
    expect(base(foreignDate(5)).valueOf()).toBe(5);
    expect(base.utc(foreignDate(5)).valueOf()).toBe(5);
    expect(base(5).add(1, "ms").valueOf()).toBe(base(foreignDate(5)).add(1, "ms").valueOf());
  });

  it("should read a Date made before a mock replaced Date", () => {
    const Original = Date;
    const before = new Original(5);

    vi.stubGlobal("Date", class extends Original {});

    const mocked = [base(before).valueOf(), base(new Date(7)).valueOf()];

    // NOTE: Before the hooks: the nightly run's `afterEach` puts the real `Date` back, and removing
    // the mock after it would bring its fake one back for the tests that follow.
    vi.unstubAllGlobals();

    expect(mocked).toEqual([5, 7]);
  });

  it("should be invalid, not throw, for what only looks like a Date", () => {
    const throwing = {
      [Symbol.toStringTag]: "Date",
      getTime() {
        throw new Error("no time");
      },
    };

    expect(base(<Date>(<object>throwing)).isValid()).toBe(false);
    expect(base(<Date>Object.create(Date.prototype)).isValid()).toBe(false);
    expect(base(<Date>(<object>{ [Symbol.toStringTag]: "Date" })).isValid()).toBe(false);
  });
});

describe("A factory passed to an array method", () => {
  const values = ["2024-01-01", "2024-02-02", "2024-03-03"];
  const expected = values.map((value) => dayjs(value).valueOf());

  it("should read strings, the index is no format and the array no locale", () => {
    for (const mapped of [values.map(yuga), values.map(base), Array.from(values, yuga)]) {
      expect(mapped.map((instance) => instance.valueOf())).toEqual(expected);
    }
    expect(values.map(yuga).map((instance) => checked(instance).localeName)).toEqual([
      "en",
      "en",
      "en",
    ]);
    expect(values.flatMap(yuga).map((instance) => instance.valueOf())).toEqual(expected);
  });

  it("should read what forEach gives it", () => {
    const read: number[] = [];

    const call = <(value: string, index: number, array: string[]) => Types.Yuga>yuga;

    values.forEach((...args) => read.push(call(...args).valueOf()));

    expect(read).toEqual(expected);
  });

  it("should read numbers, dates and instances", () => {
    const numbers = [1e12, 2e12];

    expect(numbers.map(yuga).map((instance) => instance.valueOf())).toEqual(numbers);
    expect(
      numbers
        .map((value) => new Date(value))
        .map(yuga)
        .map(Number)
    ).toEqual(numbers);
    expect(
      numbers
        .map((value) => yuga(value))
        .map(yuga)
        .map(Number)
    ).toEqual(numbers);
  });
});

describe("The year -000000", () => {
  const forms = [
    "-000000",
    "-000000-01",
    "-000000-01-01",
    "-000000-01-01 10:20",
    "-000000-01-01T10:20:30.000",
    "-000000-01-01T10:20:30.000Z",
    "-000000-01-01t10:20:30z",
    "-000000-01-01T10:20:30+01:00",
    "-000000-01-01+01:00",
  ];

  it.each(forms)("is invalid in %s, with and without lenientParse", (form) => {
    for (const factory of [base, base.with(lenientParse)]) {
      expect(factory(form).isValid()).toBe(false);
      expect(factory.utc(form).isValid()).toBe(false);
    }
  });

  it.each(["-000000/01/01", "-0000000101"])("is invalid in the loose %s", (form) => {
    expect(base.with(lenientParse)(form).isValid()).toBe(false);
  });

  it.each(["+000000-01-01T00:00:00Z", "0000-01-01T00:00:00Z"])("is not %s", (form) => {
    expect(base(form).toISOString()).toBe("0000-01-01T00:00:00.000Z");
  });
});
