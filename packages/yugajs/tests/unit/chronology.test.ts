import { type yuga as yugaType, yuga as olderCore } from "@/index.js";
import { chronology as olderChronology } from "@/addons/chronology/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { conversions } from "@/addons/conversions/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { get } from "@/addons/get/index.js";
import { setters } from "@/addons/setters/index.js";
// cspell:ignore rgsa Pago אייר
import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { diff } from "@/addons/diff/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
import { yuga as base } from "@/index.js";
import { test } from "@fast-check/vitest";
import dayjs from "dayjs";
import jalaliday from "jalali-plugin-dayjs";
import * as fc from "fast-check";
import moment from "moment";
// @ts-expect-error -- moment-hijri has no types, it extends the `moment` it is given.
import momentHijri from "moment-hijri";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";
import { checkRatio, isNode, stubSystemZone, useDateBackedZone, useSystemZone } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

const yuga = valid(
  base.with(
    bounds,
    dayOfYear,
    isLeapYear,
    localizedFormat,
    customParseFormat,
    chronology,
    relativeTime,
    preciseDiff,
    diff,
    get,
    setters,
    zoneNames,
    weeks,
    conversions
  )
);

dayjs.extend(jalaliday);

/**
 * A Day.js instance in the Jalali calendar (the plugin's `calendar` is typed apart from Day.js's
 * own `calendar` addon).
 */
const jalali = (value: dayjs.ConfigType, options?: object): dayjs.Dayjs =>
  (<dayjs.Dayjs & { calendar(id: "jalali"): dayjs.Dayjs }>dayjs(value, options)).calendar("jalali");

/**
 * A fresh `yuga` with the chronology addon, its caches empty (modules loaded again).
 */
const load = async () => {
  vi.resetModules();

  const { yuga: fresh } = await import("@/index.js");
  const { chronology: extension } = await import("@/addons/chronology/index.js");

  const { setters: setter } = await import("@/addons/setters/index.js");

  return valid(fresh.with(extension, setter));
};

/**
 * The name of the month of a date in the Persian calendar, in the custom locale `loc` + `n`.
 */
const persianMonth = (n: number) => {
  yuga.define({ locales: { [`loc${n}`]: { ...yuga.en, name: `loc${n}` } } });

  return yuga(1e12).locale(`loc${n}`).chronology("persian").format("MMMM");
};

/**
 * Whether a string is a date of the format in the locale, parsed strictly.
 */
const isStrict = (text: string, format: string, locale: string): boolean =>
  yuga.utc(text, format, locale, true).isValid();

/**
 * Moment-hijri's Moment.js, with the Hijri units it adds.
 */
type Hijri = moment.Moment & {
  iYear(): number;
  iMonth(): number;
  iDate(): number;
};

/**
 * Every calendar `Temporal` knows that this engine's `Intl` lists (the ISO one is the plain
 * instance).
 */
const calendars = (<base.Chronology[]>Intl.supportedValuesOf("calendar")).filter((id) => {
  try {
    return new Temporal.PlainDate(2000, 1, 1, id).calendarId === id;
  } catch {
    return false;
  }
});

/**
 * Epoch milliseconds between 1900 and 2100, inside the years every calendar has data for.
 */
const epoch = fc.oneof(
  fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
  // NOTE: Around the transitions of the system's time zone, and the ends of months.
  arb.epoch({ edges: false }).filter((value) => value > Date.UTC(1900, 0, 1))
);

/**
 * The zone of an instance (`undefined` is the system's) and the zone `Temporal` reads it in.
 */
const zone = fc.oneof(fc.constant(undefined), arb.zone);
const zoneOf = (id: string | undefined) => id ?? Temporal.Now.timeZoneId();

/**
 * The same moment in a calendar, read by `Temporal`.
 */
const zonedOf = (instant: number, id: string | undefined, calendar: base.Chronology) =>
  Temporal.Instant.fromEpochMilliseconds(instant)
    .toZonedDateTimeISO(zoneOf(id))
    .withCalendar(calendar);

/**
 * A part of the date in `Intl`, in a locale and a calendar.
 */
const intl = (
  instant: number,
  locale: string,
  calendar: base.Chronology,
  type: Intl.DateTimeFormatPartTypes,
  options: Intl.DateTimeFormatOptions
) => {
  const parts = new Intl.DateTimeFormat(locale, {
    calendar,
    timeZone: "UTC",
    ...options,
  }).formatToParts(instant);
  const from = parts.findIndex((part) => part.type === type);

  // NOTE: A month alone has what follows it (Japanese's "5月").
  return parts
    .filter((_, at) => at === from || (type === "month" && !options.day && at > from))
    .map((part) => part.value)
    .join("");
};

describe("chronology", () => {
  it("should list the calendars of the engine", () => {
    expect(calendars).toContain("persian");
    expect(calendars).toContain("hebrew");
    expect(calendars).toContain("islamic-umalqura");
  });

  describe.each(calendars)("%s", (calendar) => {
    const instance = (instant: number, id: string | undefined) =>
      (id ? yuga.tz(instant, id) : yuga(instant)).chronology(calendar);

    test.prop([epoch, zone], { numRuns: 60 })(
      "should read the fields of Temporal's calendar",
      (instant, id) => {
        const date = instance(instant, id);
        const zoned = zonedOf(instant, id, calendar);

        expect(date.calendarId).toBe(calendar);
        expect([date.year, date.month - 1, date.day]).toEqual([
          zoned.year,
          zoned.month - 1,
          zoned.day,
        ]);
        expect(date.daysInMonth).toBe(zoned.daysInMonth);
        expect(date.monthCode).toBe(zoned.monthCode);
        // NOTE: The time and the day of the week are the same in every calendar.
        expect([date.hour, date.minute, date.dayOfWeek % 7]).toEqual([
          zoned.hour,
          zoned.minute,
          zoned.dayOfWeek % 7,
        ]);
        expect(date.quarter).toBe(Math.min(4, Math.floor((zoned.month - 1) / 3) + 1));
        expect(date.dayOfYear).toBe(zoned.dayOfYear);
        expect(date.isLeapYear()).toBe(zoned.inLeapYear);
        expect(+date).toBe(instant);
      }
    );

    test.prop([epoch, zone, arb.amount, arb.unit(["y", "M", "q", "w", "d"])], {
      numRuns: 60,
    })(
      "should add and subtract in the calendar's years and months",
      (instant, id, amount, unit) => {
        const date = instance(instant, id);
        const zoned = zonedOf(instant, id, calendar);
        const by = (sign: 1 | -1) =>
          unit === "q"
            ? { months: 3 * amount * sign }
            : {
                [{ y: "years", M: "months", w: "weeks", d: "days" }[unit]]: amount * sign,
              };

        expect(+checked(date.add(amount, unit))).toBe(zoned.add(by(1)).epochMilliseconds);
        expect(+checked(date.subtract(amount, unit))).toBe(zoned.add(by(-1)).epochMilliseconds);
        expect(checked(date.add(amount, unit)).calendarId).toBe(calendar);
      }
    );

    test.prop([epoch, zone], { numRuns: 60 })(
      "should start and end the calendar's days, weeks, months, quarters and years",
      (instant, id) => {
        const date = instance(instant, id);
        const zoned = zonedOf(instant, id, calendar);
        const first = (month: number) => zoned.with({ month, day: 1 }).startOfDay();
        // NOTE: Months 10 and later are the fourth quarter, which ends with the year.
        const quarter = Math.min(10, zoned.month - ((zoned.month - 1) % 3));
        const starts = {
          d: [zoned.startOfDay(), { days: 1 }],
          w: [zoned.subtract({ days: zoned.dayOfWeek % 7 }).startOfDay(), { weeks: 1 }],
          M: [first(zoned.month), { months: 1 }],
          q: [first(quarter), quarter < 10 ? { months: 3 } : { months: zoned.monthsInYear - 9 }],
          y: [first(1), { years: 1 }],
        } as const;

        for (const [unit, [start, step]] of Object.entries(starts)) {
          const next = start.add(step).startOfDay().epochMilliseconds;

          expect([unit, +date.startOf(<"d">unit)]).toEqual([unit, start.epochMilliseconds]);
          expect([unit, +date.endOf(<"d">unit)]).toEqual([unit, next - 1]);
          expect([unit, date.isSame(next - 1, <"d">unit)]).toEqual([unit, true]);
          expect([unit, date.isSame(next, <"d">unit)]).toEqual([unit, false]);
        }
      }
    );

    test.prop([epoch, zone, fc.nat(5)], { numRuns: 60 })(
      "should set the calendar's year, month and date",
      (instant, id, offset) => {
        const date = instance(instant, id);
        const zoned = zonedOf(instant, id, calendar);
        const month = Math.min(offset, zoned.monthsInYear - 1);
        const day = Math.min(offset * 5 + 1, zoned.daysInMonth);

        // NOTE: `with` keeps the offset where Temporal's `add` doesn't, the same as `set`.
        expect(+checked(date.set("month", month + 1))).toBe(
          zoned.with({ month: month + 1 }).epochMilliseconds
        );
        expect(+checked(date.set("day", day))).toBe(zoned.with({ day }).epochMilliseconds);
        expect(+checked(date.set("year", zoned.year))).toBe(instant);
        expect(checked(date.set("month", month + 1)).month - 1).toBe(month);
        expect(checked(date.set("day", day)).day).toBe(day);
      }
    );

    test.prop([epoch, zone], { numRuns: 60 })(
      "should be the same moment in the calendar of an instance with a locale",
      (instant, id) => {
        const date = instance(instant, id);

        expect(+date.locale(`fr-u-ca-${calendar}`)).toBe(instant);
        expect(date.locale(`fr-u-ca-${calendar}`).calendarId).toBe(calendar);
        expect(date.locale(`fr-u-ca-${calendar}`).year).toBe(date.year);
        expect(+date.chronology("iso8601")).toBe(instant);
        expect(date.chronology("iso8601").year).toBe(yuga(instant, { zone: id }).year);
      }
    );
  });
});

describe("Quarters of years of 13 months", () => {
  // NOTE: An instance of each in a year of 13 months, the Hebrew, Chinese and Dangi ones leap years.
  it.each([
    ["ethiopic", "2026-09-08"],
    ["ethioaa", "2026-09-08"],
    ["coptic", "2026-09-08"],
    ["hebrew", "2024-06-01"],
    ["chinese", "2023-06-01"],
    ["dangi", "2023-06-01"],
  ] as const)("should have four in the %s calendar", (calendar, iso) => {
    const date = yuga.utc(iso).chronology(calendar);
    const last = date.set("month", 13);
    const next = date.set("month", 10).startOf("quarter");

    expect(date.endOf("year").month).toBe(13);
    expect(
      Array.from({ length: 13 }, (_, month) => checked(date.set("month", month + 1)).quarter)
    ).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4]);
    expect(last.format("Q")).toBe("4");
    expect(last.startOf("quarter").toISOString()).toBe(next.toISOString());
    expect(last.endOf("quarter").toISOString()).toBe(date.endOf("year").toISOString());
    expect(last.endOf("quarter").add(1, "ns").toISOString()).toBe(
      date.endOf("year").add(1, "ns").startOf("quarter").toISOString()
    );
    expect(last.isSame(next, "quarter")).toBe(true);
    expect(last.isSame(date.endOf("year").add(1, "ns"), "quarter")).toBe(false);
  });
});

describe("Leap months", () => {
  it("should number the Hebrew leap month Adar I in a leap year", () => {
    // NOTE: 5784 is a leap year, Adar I was February 2024.
    const leap = yuga.utc("2024-02-20").chronology("hebrew");
    const adar = yuga.utc("2024-03-20").chronology("hebrew");

    expect([leap.year, leap.month, leap.monthCode, leap.isLeapYear()]).toEqual([
      5784,
      6,
      "M05L",
      true,
    ]);
    expect([adar.month, adar.monthCode]).toEqual([7, "M06"]);
    expect(leap.format("MMMM")).toBe("Adar I");
    expect(adar.format("MMMM")).toBe("Adar II");
    // NOTE: In a common year the same month code is the month after Shevat.
    const common = adar.add(1, "year");

    expect([common.year, common.month, common.monthCode, common.format("MMMM")]).toEqual([
      5785,
      6,
      "M06",
      "Adar",
    ]);
    expect(yuga.utc("2025-03-20").chronology("hebrew").month).toBe(6);
  });

  it("should number the Chinese leap month", () => {
    // NOTE: 2023 had a second month of the leap kind, from March 22nd.
    const leap = yuga.utc("2023-04-01").chronology("chinese");
    const zoned = zonedOf(Date.UTC(2023, 3, 1), "UTC", "chinese");

    expect(zoned.monthCode).toBe("M02L");
    expect([leap.monthCode, leap.month - 1, leap.year]).toEqual([
      "M02L",
      zoned.month - 1,
      zoned.year,
    ]);
    expect(+leap.startOf("month")).toBe(zoned.with({ day: 1 }).startOfDay().epochMilliseconds);
    expect(+leap.add(1, "month")).toBe(zoned.add({ months: 1 }).epochMilliseconds);
  });

  // NOTE: The addon reads a Chinese or Dangi year's months once (see `lunarYearOf`), every
  // month of a year (the leap one, 29 and 30 days) and its days are Temporal's, in the whole range.
  for (const id of <const>["chinese", "dangi"])
    test.prop(
      [
        fc.oneof(
          fc.integer({ min: -271_821, max: 275_760 }),
          fc.integer({ min: -1000, max: 3000 }),
          fc.integer({ min: 1900, max: 2100 }),
          fc.constantFrom(-271_821, -271_820, 275_759, 275_760)
        ),
        fc.oneof(fc.constant("UTC"), arb.zone),
      ],
      { numRuns: 30 }
    )(`should have Temporal's ${id} months and dates, writing and reading them`, (year, zoneId) => {
      const instance = yuga.tz(Date.UTC(2000, 0, 1), zoneId).chronology(id);
      const time = [3, 4, 5, 6];
      let first: Temporal.PlainDate | undefined;

      try {
        first = Temporal.PlainDate.from({
          calendar: id,
          year,
          month: 1,
          day: 1,
        });
      } catch {
        // NOTE: Past the range of dates, the addon is invalid too.
      }

      // NOTE: The year of the earliest date starts before the range, Temporal can't read it: the
      // addon places its months from the earliest date instead (see the ends of the range).
      if (!first && year === -271_821) return;

      for (let month = -1; month <= 13; month++) {
        let start: Temporal.PlainDate | undefined;

        try {
          start = first?.add({ months: month });
        } catch {
          // NOTE: The same.
        }

        for (const date of [1, 29, 30, 31]) {
          let expected = NaN;

          try {
            const iso = start!.add({ days: date - 1 }).withCalendar("iso8601");

            expected = yuga.$.fromWall([iso.year, iso.month - 1, iso.day, ...time], zoneId);
          } catch {
            // NOTE: The same.
          }

          const written =
            yuga.$.calendar.fromWall!(instance, [year, month, date, ...time], zoneId) ?? NaN;

          expect([id, year, month, date, written]).toEqual([id, year, month, date, expected]);

          if (written !== written) continue;

          const zoned = zonedOf(written, zoneId, id);
          const read = yuga.tz(written, zoneId).chronology(id);

          expect([written, read.year, read.month - 1, read.day]).toEqual([
            written,
            zoned.year,
            zoned.month - 1,
            zoned.day,
          ]);
        }
      }
    });

  for (const id of <const>["chinese", "dangi"])
    test.prop(
      [
        fc.oneof(
          fc.integer({ min: -8.64e15, max: 8.64e15 }),
          fc.integer({ min: Date.UTC(-1000, 0, 1), max: Date.UTC(3000, 0, 1) }),
          fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
          arb.edge
        ),
        fc.oneof(fc.constant("UTC"), arb.zone),
      ],
      { numRuns: 40 }
    )(`should have Temporal's ${id} fields, starts and ends of a unit`, (instant, zoneId) => {
      const instance = yuga.tz(instant, zoneId).chronology(id);
      const zoned = zonedOf(instant, zoneId, id);
      const date = zoned.toPlainDate();
      const at = (day: Temporal.PlainDate) => day.toZonedDateTime(zoneId).epochMilliseconds;
      // NOTE: An end past the range of dates is invalid (Temporal throws).
      const ends = (first: () => Temporal.PlainDate, step: Temporal.DurationLike) =>
        [() => at(first()), () => at(first().add(step)) - 1].map((end) => {
          try {
            return end();
          } catch {
            return NaN;
          }
        });

      expect([
        instance.year,
        instance.month - 1,
        instance.day,
        instance.daysInMonth,
        ...[instance.startOf("month"), instance.endOf("month")].map(Number),
        ...[instance.startOf("quarter"), instance.endOf("quarter")].map(Number),
        ...[instance.startOf("year"), instance.endOf("year")].map(Number),
      ]).toEqual([
        zoned.year,
        zoned.month - 1,
        zoned.day,
        zoned.daysInMonth,
        ...ends(() => date.subtract({ days: date.day - 1 }), { months: 1 }),
        // NOTE: Months 10 and later are the fourth quarter, which ends with the year.
        ...(date.month < 10
          ? ends(
              () =>
                date.subtract({ days: date.day - 1 }).subtract({ months: (date.month - 1) % 3 }),
              { months: 3 }
            )
          : [
              ends(
                () => date.subtract({ days: date.day - 1 }).subtract({ months: date.month - 10 }),
                {}
              )[0],
              ends(() => date.subtract({ days: date.dayOfYear - 1 }), { years: 1 })[1],
            ]),
        ...ends(() => date.subtract({ days: date.dayOfYear - 1 }), {
          years: 1,
        }),
      ]);
    });

  it("should read a Chinese year once, at the ends of the range and for a NaN month too", () => {
    const { PlainDate } = Temporal;
    let built = 0;

    // NOTE: Counts the Temporal dates the extension builds (it reads a year's months from them).
    Temporal.PlainDate = class extends PlainDate {
      constructor(...args: ConstructorParameters<typeof PlainDate>) {
        super(...args);
        built++;
      }
    };

    try {
      const chinese = yuga.utc(Date.UTC(2024, 4, 15)).chronology("chinese");

      built = 0;
      expect(yuga.$.calendar.fromWall!(chinese, [2024, NaN, 1, 0, 0, 0, 0], "UTC")).toBeNaN();
      expect(yuga.$.calendar.fromWall!(chinese, [2024, 1e9, 1, 0, 0, 0, 0], "UTC")).toBeNaN();
      expect(built).toBe(0);

      // NOTE: The months of the last and first years run past the range of dates, the years are
      // Temporal's and known after the first date.
      for (const at of [8.64e15, -8.64e15]) {
        const first = yuga.utc(at).chronology("chinese");

        built = 0;
        const again = yuga.utc(at).chronology("chinese");

        expect([again.year, again.month, again.day]).toEqual([first.year, first.month, first.day]);
        expect(built).toBeLessThan(2);
      }
    } finally {
      Temporal.PlainDate = PlainDate;
    }
  });

  it("should read every Chinese and Dangi month, the leap ones and both lengths", () => {
    for (const id of <const>["chinese", "dangi"]) {
      const seen = new Set<string>();

      // NOTE: 2023 has a leap second month (M02L, 29 days), 2033 a leap eleventh (M11L), 2036 a
      // leap sixth of 30 days.
      for (const year of [2023, 2033, 2036, -2000, 5000]) {
        const first = Temporal.PlainDate.from({
          calendar: id,
          year,
          month: 1,
          day: 1,
        });

        for (let month = 1; month <= first.monthsInYear; month++) {
          const plain = first.with({ month });
          const iso = plain.with({ day: plain.daysInMonth }).withCalendar("iso8601");
          const set = checked(
            checked(
              checked(
                yuga
                  .utc(Date.UTC(2000, 0, 1))
                  .chronology(id)
                  .set("year", year)
              ).set("month", month)
            ).set("day", plain.daysInMonth)
          );

          expect([+set, set.year, set.month - 1, set.day, set.monthCode]).toEqual([
            iso.toZonedDateTime("UTC").epochMilliseconds,
            year,
            month - 1,
            plain.daysInMonth,
            plain.monthCode,
          ]);
          seen.add(`${plain.monthCode.endsWith("L")}|${plain.daysInMonth}`);
        }
      }

      expect([...seen].toSorted()).toEqual(["false|29", "false|30", "true|29", "true|30"]);
    }
  });

  test.prop([fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) })], {
    numRuns: 200,
  })("should add months across the leap months of Hebrew and Chinese years", (instant) => {
    // NOTE: WebKit's Hebrew years on Linux aren't V8's and SpiderMonkey's (5805 has 354 days rather
    // than 355), the addon computes the calendar the same as the others.
    const webkit =
      typeof navigator !== "undefined" &&
      /AppleWebKit/.test(navigator.userAgent) &&
      !/Chrome/.test(navigator.userAgent);

    for (const calendar of webkit ? <const>["chinese"] : <const>["hebrew", "chinese"]) {
      const date = yuga.utc(instant).chronology(calendar);
      const zoned = zonedOf(instant, "UTC", calendar);

      for (const months of [1, 6, 13, -1, -7]) {
        expect(+checked(date.add(months, "month"))).toBe(zoned.add({ months }).epochMilliseconds);
      }
    }
  });
});

describe("Persian calendar against jalali-plugin-dayjs", () => {
  // NOTE: Between 1980 and 2040, jalali-plugin-dayjs's start and end of a unit are off by an hour
  // in some of the system's time zone's offsets, their dates are compared. The names of the months
  // are Intl's (Khordaad), theirs are their own table (Khordad), see the example below.
  test.prop([fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) })], {
    numRuns: 300,
  })("should have the same fields, formats and moves", (instant) => {
    // NOTE: In New York, the zone the bounds above were checked in: in Moscow a date of theirs is a
    // month off (1299/12/01 against 1300/01/01, seed 20261202).
    useSystemZone("America/New_York");

    const mine = yuga(instant).chronology("persian");
    const theirs = jalali(instant);

    expect([mine.year, mine.month - 1, mine.day, mine.daysInMonth]).toEqual([
      theirs.year(),
      theirs.month(),
      theirs.date(),
      theirs.daysInMonth(),
    ]);
    expect(mine.format("YYYY/MM/DD HH:mm:ss")).toBe(theirs.format("YYYY/MM/DD HH:mm:ss"));

    for (const unit of ["month", "year"] as const) {
      expect(mine.startOf(unit).format("YYYY/MM/DD")).toBe(
        theirs.startOf(unit).format("YYYY/MM/DD")
      );
      expect(mine.endOf(unit).format("YYYY/MM/DD")).toBe(theirs.endOf(unit).format("YYYY/MM/DD"));
      expect(mine.add(3, unit).format("YYYY/MM/DD")).toBe(theirs.add(3, unit).format("YYYY/MM/DD"));
      expect(mine.subtract(1, unit).format("YYYY/MM/DD")).toBe(
        theirs.subtract(1, unit).format("YYYY/MM/DD")
      );
    }
  });

  it("should format the documented example, with the plain tokens", () => {
    // NOTE: jalali-plugin-dayjs's README, `dayjs().calendar('jalali').locale('en').format('DD MMMM YYYY')`.
    const date = yuga("2018-09-04T10:00").chronology("persian");

    expect(date.format("DD MMMM YYYY")).toBe("13 Shahrivar 1397");
    expect(jalali("2018-09-04T10:00").locale("en").format("DD MMMM YYYY")).toBe(
      "13 Shahrivar 1397"
    );
    expect(
      yuga("1398-10-17", {
        chronology: "persian",
        format: "YYYY-MM-DD",
      }).format("YYYY-MM-DD")
    ).toBe("1398-10-17");
    expect(jalali("1398-10-17", { jalali: true }).format("YYYY-MM-DD")).toBe("1398-10-17");
    expect(
      +yuga("1398-10-17", {
        chronology: "persian",
        format: "YYYY-MM-DD",
        utc: true,
      })
    ).toBe(Date.UTC(2020, 0, 7));
  });
});

describe("Islamic calendar against moment-hijri", () => {
  const hijri = <(...args: Parameters<typeof momentHijri>) => Hijri>momentHijri;

  // NOTE: moment-hijri has an Umm al-Qura table of its own: its date is one day later than
  // `Intl`'s `islamic-umalqura` in a bit over half of the days (1410/8/28 is 1990/3/25 there, and
  // 1410/8/27 in `Intl`, which has 1410/8/28 on March 26th), and up to 3 days apart in the 1960s.
  // Their fields are read in `Intl`'s calendar, which lands within those days.
  test.prop([fc.integer({ min: Date.UTC(1940, 0, 1), max: Date.UTC(2070, 0, 1) })], {
    numRuns: 300,
  })("should be the same date to within a few days of its table", (instant) => {
    const theirs = <Hijri>hijri(instant).utc().locale("en");
    const mine = yuga(`${theirs.iYear()}-${theirs.iMonth() + 1}-${theirs.iDate()}`, {
      format: "YYYY-M-D",
      chronology: "islamic-umalqura",
      utc: true,
    });

    expect(
      Math.abs(+mine - Date.UTC(theirs.year(), theirs.month(), theirs.date()))
    ).toBeLessThanOrEqual(3 * 864e5);
  });

  it("should read and format the tokens of the documented examples", () => {
    // NOTE: moment-hijri's README, `iYYYY/iM/iD` are `YYYY/M/D` in an Islamic instance.
    const date = yuga("1410/8/28", {
      format: "YYYY/M/D",
      chronology: "islamic-umalqura",
    });

    expect(date.format("YYYY/M/D")).toBe("1410/8/28");
    expect(date.format("YYYY/M/D [is] ")).toBe("1410/8/28 is ");
    expect(hijri("1410/8/28", "iYYYY/iM/iD").locale("en").format("iYYYY/iM/iD")).toBe("1410/8/28");
    // NOTE: The Gregorian date, one day apart in the tables.
    expect(date.chronology("iso8601").format("YYYY/M/D")).toBe("1990/3/26");
    expect(
      yuga("1436/2/6 16:40", {
        format: "YYYY/M/D HH:mm",
        chronology: "islamic-umalqura",
      })
        .chronology("iso8601")
        .format("HH:mm:ss")
    ).toBe("16:40:00");
    // NOTE: A month has 29 or 30 days, strictly parsed dates beyond it are invalid.
    const month = yuga("1436/2/1", {
      format: "YYYY/M/D",
      chronology: "islamic-umalqura",
    });
    const days = month.daysInMonth;

    expect(
      [days, days + 1].map((day) =>
        isStrict(`1436/2/${day}`, "YYYY/M/D", "en-u-ca-islamic-umalqura")
      )
    ).toEqual([true, false]);
  });
});

describe("format", () => {
  it("should write the ISO year 0 as 1 BCE", () => {
    expect(yuga.utc("0000-06-01T00:00:00Z").format("yyyy")).toBe("0001");
  });

  const locales = ["en", "fr", "fa", "ar-u-nu-latn", "he", "ru", "ja", "th", "zh", "es", "cs"];
  const names: base.Chronology[] = [
    "persian",
    "islamic-umalqura",
    "hebrew",
    "chinese",
    "japanese",
    "ethiopic",
    "indian",
  ];

  test.prop(
    [
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
      fc.constantFrom(...locales),
      fc.constantFrom(...names),
    ],
    { numRuns: 300 }
  )("should write the month names of Intl", (instant, locale, calendar) => {
    const date = yuga.utc(instant).locale(locale).chronology(calendar);
    const month = (options: Intl.DateTimeFormatOptions) =>
      intl(instant, locale, calendar, "month", options);

    expect(date.format("MMMM")).toBe(month({ month: "long" }));
    expect(date.format("MMM")).toBe(month({ month: "short" }));
    // NOTE: The names a language uses with a day (Russian's genitive, Czech's).
    expect(date.format("D MMMM")).toBe(`${date.day} ${month({ month: "long", day: "numeric" })}`);
    expect(date.format("D MMM")).toBe(`${date.day} ${month({ month: "short", day: "numeric" })}`);
    expect(date.format("[x] MMMM [y]")).toBe(`x ${month({ month: "long" })} y`);
  });

  test.prop(
    [
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
      fc.constantFrom(...locales),
      fc.constantFrom(...names, "gregory", "buddhist", "roc", "coptic"),
    ],
    { numRuns: 200 }
  )("should write the era of Intl and its year", (instant, locale, calendar) => {
    const date = yuga.utc(instant).locale(locale).chronology(calendar);
    const zoned = zonedOf(instant, "UTC", calendar);

    expect(date.format("N")).toBe(intl(instant, locale, calendar, "era", { era: "short" }));
    expect(date.format("NNNN")).toBe(intl(instant, locale, calendar, "era", { era: "long" }));
    expect(date.format("yyyy")).toBe(String(zoned.eraYear ?? zoned.year).padStart(4, "0"));
  });

  it("should write the Gregorian era and its year in the ISO calendar, in any locale", () => {
    expect(yuga.utc("2024-05-15").format("N yyyy")).toBe("AD 2024");
    // NOTE: The name of the era is the locale's.
    expect(yuga.utc("2024-05-15").locale("th").format("N yyyy")).toBe(
      `${
        new Intl.DateTimeFormat("th", { calendar: "gregory", era: "short" })
          .formatToParts(0)
          .find((part) => part.type === "era")!.value
      } 2024`
    );
    expect(yuga.utc("-000100-05-15").format("NNNN yyyy")).toBe("Before Christ 0101");
  });

  it("should keep the month names of the ISO calendar", () => {
    expect(yuga.utc("2024-05-15").format("MMMM MMM D MMMM")).toBe("May May 15 May");
    // NOTE: Every month name of a template with a day before the month has the form with a day.
    expect(yuga.utc("2024-05-15").locale("ru").format("D MMMM MMMM")).toBe("15 мая мая");
    expect(yuga.utc("2024-05-15").locale("ru").format("MMMM")).toBe("май");
    expect(yuga.utc("2024-05-15").locale("ru").chronology("gregory").format("D MMMM MMMM")).toBe(
      "15 мая мая"
    );
  });

  it("should format the localized formats and the default format in the calendar", () => {
    const date = yuga.utc("2024-03-20T10:20:30").chronology("persian");

    // NOTE: `Intl`'s long date has the era in the Persian calendar.
    expect(date.format("LL")).toMatch(/^Farvardin 0?1, 1403/);
    expect(date.format("YYYY-MM-DD HH:mm")).toBe("1403-01-01 10:20");
    // NOTE: The default template is ISO 8601, in the ISO calendar.
    expect(date.format()).toBe("2024-03-20T10:20:30Z");
    expect(yuga.tz("2024-03-20T10:20:30", "Asia/Tokyo").chronology("persian").format()).toBe(
      "2024-03-20T10:20:30+09:00"
    );
  });

  it("should print an instance in the ISO calendar", () => {
    const date = yuga.tz("2024-03-20T10:20:30", "Asia/Tokyo");

    expect(String(date.chronology("persian"))).toBe(`${String(date)}[u-ca=persian]`);
    expect(String(yuga("2024-03-20T10:20:30").chronology("persian"))).toBe(
      `${String(yuga("2024-03-20T10:20:30"))}[u-ca=persian]`
    );
    expect(date.chronology("persian").toISOString()).toBe(date.toISOString());
    expect(date.chronology("persian").toPlainDate().toString()).toBe("2024-03-20[u-ca=persian]");
  });
});

describe("Parsing", () => {
  test.prop(
    [
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2100, 0, 1) }),
      fc.constantFrom(...calendars),
      zone,
    ],
    { numRuns: 200 }
  )("should read the fields in the calendar of the options or the locale", (instant, id, tz) => {
    const date = yuga(instant, { zone: tz }).chronology(id);
    const text = date.format("YYYY-MM-DD HH:mm:ss.SSS");

    for (const parsed of [
      yuga(text, {
        format: "YYYY-MM-DD HH:mm:ss.SSS",
        chronology: id,
        zone: tz,
      }),
      // NOTE: Read in UTC, a wall clock the system zone skips (Chatham, 2064-09-28 02:45) is not
      // moved out of its gap before it is kept in the zone of the test.
      yuga(text, {
        format: "YYYY-MM-DD HH:mm:ss.SSS",
        locale: `en-u-ca-${id}`,
        utc: true,
      }).tz(zoneOf(tz), true),
    ]) {
      expect(checked(parsed).calendarId).toBe(id);
      expect(checked(parsed).format("YYYY-MM-DD HH:mm:ss.SSS")).toBe(text);
    }

    // NOTE: DST can skip or repeat the time, the date is the same.
    expect(
      yuga(text, {
        format: "YYYY-MM-DD HH:mm:ss.SSS",
        chronology: id,
        zone: tz,
      }).day
    ).toBe(date.day);
  });

  it("should read overflowing months and dates of the calendar", () => {
    const first = yuga("1403-13-01", {
      format: "YYYY-MM-DD",
      chronology: "persian",
      utc: true,
    });

    expect(first.format("YYYY-MM-DD")).toBe("1404-01-01");
    expect(isStrict("1403-12-30", "YYYY-MM-DD", "fa-u-ca-persian")).toBe(true);
    // NOTE: 1404 is a common year, Esfand has 29 days.
    expect(isStrict("1404-12-30", "YYYY-MM-DD", "fa-u-ca-persian")).toBe(false);
    expect(yuga("x", { format: "YYYY", chronology: "persian", utc: true }).isValid()).toBe(false);
  });

  it("should leave the ISO strings as they are", () => {
    const date = yuga("2024-03-20T10:20:30", {
      chronology: "persian",
      utc: true,
    });

    expect(date.toISOString()).toBe("2024-03-20T10:20:30.000Z");
    expect(date.format("YYYY-MM-DD")).toBe("1403-01-01");
    expect(yuga("2024-03-20", "YYYY-MM-DD", true).format("YYYY-MM-DD")).toBe("2024-03-20");
  });
});

describe("chronology()", () => {
  it("should be ISO by default and name the calendar of an instance", () => {
    expect(yuga().calendarId).toBe("iso8601");
    expect(yuga().chronology("persian").calendarId).toBe("persian");
    expect(yuga().chronology("gregory").calendarId).toBe("gregory");
    expect(yuga().chronology("islamicc").calendarId).toBe("islamic-civil");
    expect(yuga().chronology(<base.Chronology>"PERSIAN").calendarId).toBe("persian");
    expect(yuga().chronology("persian").chronology("iso8601").calendarId).toBe("iso8601");
    expect(yuga().locale("fa-IR-u-ca-persian").calendarId).toBe("persian");
    expect(yuga().locale("en-u-ca-bogus").calendarId).toBe("iso8601");
  });

  // NOTE: Ids Temporal returns as they are skip it (see `canonical`), the others are Temporal's:
  // every id of `Intl`, aliases, other cases and unknown ids, on an instance, globally, in a locale
  // name and in a config.
  const ids = [
    ...Intl.supportedValuesOf("calendar"),
    "islamicc",
    "ethiopic-amete-alem",
    "gregorian",
    "Persian",
    "HEBREW",
    "Islamic-Civil",
    "ISO8601",
    "islamic-xyz",
    "bogus",
    "",
    "persian ",
    "u-ca-persian",
  ].map((id): [base.Chronology, string | undefined] => {
    try {
      return [<base.Chronology>id, new Temporal.PlainDate(1970, 1, 1, id).calendarId];
    } catch {
      // NOTE: An unknown calendar throws (a `RangeError`).
      return [<base.Chronology>id, undefined];
    }
  });

  it.each(ids.filter(([, expected]) => expected !== undefined))(
    "should name the calendar %j %j, the same as Temporal",
    async (id, expected) => {
      const date = yuga.utc("2024-03-20").locale("fa").chronology(id);

      expect([date.calendarId, date.localeName]).toEqual([expected, "fa"]);
      expect(date.chronology(id).calendarId).toBe(expected);
      expect(yuga.utc("2024-03-20").locale(`de-u-nu-latn-ca-${id}`).localeName).toBe(
        "de-u-nu-latn"
      );
      expect(yuga.utc("2024-03-20").locale(`de-u-nu-latn-ca-${id}`).calendarId).toBe(expected);
      expect(yuga("2024-01-01", { chronology: id }).calendarId).toBe(expected);
      expect(yuga("2024-01-01", { locale: `de-u-ca-${id}` }).calendarId).toBe(expected);
      expect(yuga.chronology(id).chronology()).toBe(expected);
      expect(yuga.chronology()).toBe("iso8601");
      expect((await yuga.locale(`fr-u-ca-${id}`)).locale()).toBe("fr");
      expect((await yuga.locale(`fr-u-ca-${id}`)).chronology()).toBe(expected);
      expect(yuga.locale()).toBe("en");
    }
  );

  it.each(ids.filter(([, expected]) => expected === undefined).map(([id]) => id))(
    "should ignore the calendar %j, where Temporal throws",
    (id) => {
      const date = yuga.utc("2024-03-20").locale("fa").chronology("hebrew");

      expect(date.chronology(id).isValid()).toBe(true);
      expect(date.chronology(id).calendarId).toBe("hebrew");
      expect(date.chronology(id).valueOf()).toBe(date.valueOf());
      expect(yuga().locale("fa").chronology(id).calendarId).toBe("iso8601");
      expect(yuga.chronology(id)).toBe(yuga);
      expect(yuga("2024-01-01", { chronology: id }).calendarId).toBe("iso8601");
      // NOTE: `"u-ca-persian"` and `"persian "` make another tag, with a calendar of their own.
      const tag = /^[a-z]*$/i.test(id) ? `en-u-ca-${id}` : "en";

      expect(date.locale(tag).calendarId).toBe("hebrew");
    }
  );

  // NOTE: `Intl`'s old spellings no engine's Temporal reads (V8, SpiderMonkey, JavaScriptCore), they
  // aren't ids of the types either.
  it.each(["islamic", "islamic-rgsa"])("should ignore %s, an id no engine reads", (id) => {
    expect(yuga().chronology(<base.Chronology>id).calendarId).toBe("iso8601");
    expect(yuga.chronology(<base.Chronology>id)).toBe(yuga);
  });

  it("should ignore an unknown calendar, the current one stays", () => {
    expect(
      yuga()
        .chronology(<base.Chronology>"bogus")
        .isValid()
    ).toBe(true);
    expect(yuga().chronology(<base.Chronology>"bogus").calendarId).toBe("iso8601");
    expect(yuga.chronology(<base.Chronology>"bogus")).toBe(yuga);
    // NOTE: The option of a config is ignored, the parsed instance's or the factory's one stays.
    expect(yuga("2024-01-01", { chronology: <base.Chronology>"bogus" }).calendarId).toBe("iso8601");
    expect(
      yuga(yuga().chronology("persian"), {
        chronology: <base.Chronology>"bogus",
      }).calendarId
    ).toBe("persian");
  });

  it("should keep the locale and its other parts apart from the calendar", () => {
    const date = yuga().locale("de").chronology("hebrew");

    expect(date.localeName).toBe("de");
    expect(date.chronology("persian").localeName).toBe("de");
    expect(date.chronology("iso8601").localeName).toBe("de");
    expect(yuga().locale("en-u-nu-latn").chronology("persian").localeName).toBe("en-u-nu-latn");
    expect(yuga().locale("en-u-nu-latn-ca-persian").localeName).toBe("en-u-nu-latn");
    expect(yuga().locale("en-u-nu-latn-ca-persian").calendarId).toBe("persian");
    expect(yuga.locales["de-u-ca-hebrew"]).toBeUndefined();
  });

  it("should keep the data of a custom locale in another calendar", () => {
    yuga.define({
      locales: {
        "custom-calendar": {
          months: "a_b_c_d_e_f_g_h_i_j_k_l".split("_"),
          weekdays: "s_m_t_w_t_f_s".split("_"),
          ordinal: String,
          weekStart: 3,
        },
      },
    });

    const date = yuga().locale("custom-calendar").chronology("persian");

    expect(date.localeName).toBe("custom-calendar");
    expect(date.startOf("week").dayOfWeek).toBe(3);
  });

  it("should keep the calendar through every method that returns an instance", () => {
    const date = yuga.utc("2024-03-20T10:20:30").chronology("persian");

    yuga.define({ locales: { "custom-kept": { ...yuga.en, name: "custom-kept" } } });

    for (const other of [
      date.clone(),
      date.add(1, "day"),
      date.subtract(1, "hour"),
      date.startOf("year"),
      date.endOf("month"),
      date.set("hour", 3),
      date.tz("Asia/Tokyo"),
      date.utc(),
      date.local(),
      date.utcOffset(60),
      date.locale("fr"),
      date.locale("custom-kept"),
      yuga(date),
      date.set("year", 1400),
    ])
      expect(other.calendarId).toBe("persian");
  });

  it("should be the calendar of new instances of the factory, apart from its locale", async () => {
    expect((await yuga.locale("en")).locale()).toBe("en");
    expect(yuga.chronology()).toBe("iso8601");

    const persian = yuga.chronology("persian");

    expect(persian).not.toBe(yuga);
    expect(persian.chronology()).toBe("persian");
    expect(persian.locale()).toBe("en");
    expect(persian.utc("2024-03-20").format("YYYY-MM-DD")).toBe("1403-01-01");
    expect(persian.utc("2024-03-20").calendarId).toBe("persian");
    expect(persian.utc(0).year).toBe(1348);
    // NOTE: The factory it was made from is as it was.
    expect(yuga.chronology()).toBe("iso8601");
    expect(yuga.utc("2024-03-20").format("YYYY-MM-DD")).toBe("2024-03-20");
    // NOTE: Another language keeps it, a locale tag with a calendar sets it.
    const farsi = await persian.locale("fa");

    expect(farsi.locale()).toBe("fa");
    expect(farsi.chronology()).toBe("persian");

    const hebrew = await farsi.locale("he-u-ca-hebrew");

    expect(hebrew.locale()).toBe("he");
    expect(hebrew.chronology()).toBe("hebrew");

    const german = await hebrew.locale("de-u-ca-bogus");

    expect(german.locale()).toBe("de");
    expect(german.chronology()).toBe("hebrew");
    expect(german.chronology("iso8601").chronology()).toBe("iso8601");
    expect(german.chronology("iso8601").locale()).toBe("de");
    expect(german.utc("2024-03-20").format("YYYY-MM-DD")).not.toBe("2024-03-20");
    expect(german.chronology("iso8601").utc("2024-03-20").format("YYYY-MM-DD")).toBe("2024-03-20");
  });

  it("should take the calendar of a config, of its locale and of a parsed instance", () => {
    const date = yuga("2024-03-20", {
      chronology: "persian",
      locale: "fr",
      zone: "UTC",
    });

    expect(date.localeName).toBe("fr");
    expect(date.calendarId).toBe("persian");
    expect(yuga(date).calendarId).toBe("persian");
    expect(yuga(date, { chronology: "hebrew" }).calendarId).toBe("hebrew");
    // NOTE: A language keeps the parsed instance's calendar, a locale tag with one sets it.
    expect(yuga(date, { locale: "en" }).calendarId).toBe("persian");
    expect(yuga(date, { locale: "en" }).localeName).toBe("en");
    expect(yuga(date, { locale: "he-u-ca-hebrew" }).calendarId).toBe("hebrew");
    // NOTE: The `chronology` of the config wins over the locale's.
    expect(yuga(date, { locale: "he-u-ca-hebrew", chronology: "roc" }).calendarId).toBe("roc");
    expect(yuga("2024-03-20", { chronology: "iso8601", utc: true }).calendarId).toBe("iso8601");
    expect(yuga("2024-03-20", "YYYY-MM-DD", "he-u-ca-hebrew").calendarId).toBe("hebrew");
  });
});

describe("A language switch keeps the calendar", () => {
  it("should keep the calendar of an instance, in either order", () => {
    const date = yuga.utc("2024-05-15").chronology("hebrew");
    const he = date.locale("he");

    expect(he.localeName).toBe("he");
    expect(he.calendarId).toBe("hebrew");
    expect(he.format("D MMMM YYYY")).toBe("7 אייר 5784");
    expect(he.valueOf()).toBe(date.valueOf());
    expect(yuga.utc("2024-05-15").locale("he").chronology("hebrew").format("D MMMM YYYY")).toBe(
      he.format("D MMMM YYYY")
    );
    expect(date.locale("fr").locale("de").calendarId).toBe("hebrew");
    expect(date.locale("de-u-nu-latn").localeName).toBe("de-u-nu-latn");
    expect(date.locale("de-u-nu-latn").calendarId).toBe("hebrew");
    expect(date.locale("fa").format("YYYY-MM-DD")).toBe("5784-09-07");
  });

  it("should set the calendar a locale tag names", () => {
    const date = yuga.utc("2024-05-15").chronology("hebrew");

    expect(date.locale("he-u-ca-persian").calendarId).toBe("persian");
    expect(date.locale("he-u-ca-gregory").calendarId).toBe("gregory");
    expect(date.locale("he-u-ca-iso8601").calendarId).toBe("iso8601");
    expect(date.locale("he-u-ca-iso8601").localeName).toBe("he");
    expect(date.chronology("iso8601").locale("he").calendarId).toBe("iso8601");
  });

  it("should keep the calendar for a custom locale and an unknown one", () => {
    const date = yuga.utc("2024-03-20").chronology("persian");

    // NOTE: Registered after `date` was made.
    yuga.define({
      locales: {
        "custom-kept": {
          months: "a_b_c_d_e_f_g_h_i_j_k_l".split("_"),
          weekdays: "s_m_t_w_t_f_s".split("_"),
          ordinal: String,
        },
      },
    });

    expect(date.locale("custom-kept").localeName).toBe("custom-kept");
    expect(date.locale("custom-kept").format("YYYY-MM-DD")).toBe("1403-01-01");
    // NOTE: An unknown locale keeps the instance's, and its calendar.
    expect(date.locale("x-bogus-!").localeName).toBe("en");
    expect(date.locale("x-bogus-!").calendarId).toBe("persian");
  });

  it("should keep the calendar of the factory", async () => {
    const persian = yuga.chronology("persian");

    expect(persian.utc("2024-03-20").locale("fa").calendarId).toBe("persian");
    expect(persian("2024-03-20", { locale: "fa", utc: true }).format("YYYY-MM-DD")).toBe(
      "1403-01-01"
    );
    expect((await persian.locale("fr")).chronology()).toBe("persian");
    expect(persian.chronology()).toBe("persian");
  });

  it("should keep the calendar of a parsed instance over the factory's", () => {
    const date = yuga.utc("2024-05-15").chronology("hebrew");
    const persian = yuga.chronology("persian");

    expect(persian(date, { locale: "he" }).calendarId).toBe("hebrew");
    expect(persian(date, { locale: "he", chronology: "persian" }).calendarId).toBe("persian");
    expect(persian("2024-05-15", { locale: "he" }).calendarId).toBe("persian");
  });

  it("should leave ISO instances as they were", async () => {
    expect(yuga().locale("he").localeName).toBe("he");
    expect(yuga().locale("fa").calendarId).toBe("iso8601");
    expect(yuga("2024-05-15", { locale: "fr" }).localeName).toBe("fr");
    expect((await yuga.locale("de")).locale()).toBe("de");
    expect((await yuga.locale("de")).chronology()).toBe("iso8601");
  });
});

describe("ISO instances", () => {
  test.prop([epoch, zone, arb.amount, arb.unit(["y", "M", "q", "w", "d"])], {
    numRuns: 100,
  })(
    "should be the ones of the core, with or without the calendar",
    (instant, id, amount, unit) => {
      const date = id ? yuga.tz(instant, id) : yuga(instant);

      for (const calendar of <const>["iso8601", "gregory"]) {
        const other = date.chronology(calendar);

        expect([other.year, other.month, other.day, other.daysInMonth]).toEqual([
          date.year,
          date.month,
          date.day,
          date.daysInMonth,
        ]);
        expect(other.monthCode).toBe(`M${String(date.month).padStart(2, "0")}`);
        expect(other.dayOfYear).toBe(date.dayOfYear);
        expect(other.isLeapYear()).toBe(date.isLeapYear());
        expect(+checked(other.add(amount, unit))).toBe(+checked(date.add(amount, unit)));
        expect(+other.startOf(unit)).toBe(+date.startOf(unit));
        expect(+other.endOf(unit)).toBe(+date.endOf(unit));
        expect(+other.set("month", 4)).toBe(+date.set("month", 4));
        const named = calendar === "gregory" ? "[u-ca=gregory]" : "";

        expect(other.toPlainDate().toString()).toBe(
          date.toPlainDate().withCalendar(calendar).toString()
        );
        expect(String(other)).toBe(String(date) + named);
      }
    }
  );

  it("should be valid or not the same as the core", () => {
    for (const calendar of <const>["persian", "hebrew", "iso8601"]) {
      const invalid = yuga("garbage").chronology(calendar);

      expect([invalid.isValid(), invalid.year, invalid.day, invalid.daysInMonth]).toEqual([
        false,
        NaN,
        NaN,
        NaN,
      ]);
      expect([invalid.add(1, "month").isValid(), invalid.startOf("year").isValid()]).toEqual([
        false,
        false,
      ]);
      expect([invalid.add(1, "day").isValid(), invalid.endOf("week").isValid()]).toEqual([
        false,
        false,
      ]);
      expect(invalid.isLeapYear()).toBe(false);
      expect(invalid.dayOfYear).toBe(NaN);
      expect(invalid.format()).toBe("Invalid Date");
      expect(invalid.toPlainDate()).toBeNull();
    }
  });
});

describe("The ends of the range of dates", () => {
  it("should be invalid where Temporal has no date, and the ISO moments", () => {
    for (const calendar of calendars)
      for (const edge of [-8.64e15, 8.64e15]) {
        const date = yuga(edge).chronology(calendar);

        expect(+date).toBe(edge);
        expect(date.isValid()).toBe(true);
        expect(date.year).toBe(zonedOf(edge, undefined, calendar).year);
        // NOTE: Past the range of dates, `Temporal` throws and the result is invalid.
        expect(date.add(1, "month").isValid()).toBe(edge < 0);
        expect(date.add(1, "day").isValid()).toBe(edge < 0);
        expect(date.startOf("month").isValid()).toBe(edge > 0);
      }
  });

  it("should set a date in the first month of the range, where the first of the month is out of it", () => {
    // NOTE: The first of the month of the earliest date is before the range of dates, a date of the
    // month is valid where the result is within the range (and not where it is before it).
    for (const calendar of <base.Chronology[]>[
      "buddhist",
      "japanese",
      "persian",
      "hebrew",
      "islamic-umalqura",
      "indian",
    ]) {
      const date = yuga.tz(-8.64e15, "UTC").chronology(calendar);
      const own = date.day;

      expect(+checked(date.set("day", own))).toBe(-8.64e15);
      expect(+checked(date.set("day", own + 1))).toBe(
        -8.64e15 + (Math.min(own + 1, date.daysInMonth) - own) * 864e5
      );
      // NOTE: A day past the month is its last.
      expect(+date.set("day", 115_763)).toBe(+checked(date.set("day", date.daysInMonth)));
      // A day before the earliest epoch.
      expect(checked(date.set("day", own - 1)).isValid()).toBe(false);
      expect(date.set("day", 1).isValid()).toBe(false);
    }
  });

  it("should set a date in the first Chinese and Dangi month of the range, where the year starts before it", () => {
    // NOTE: The year (and the month) of the earliest date starts before the range of dates, where
    // Temporal can't read it: a date is valid where the result is within the range, as in the
    // arithmetic calendars, and invalid where it is before it.
    for (const calendar of <base.Chronology[]>["chinese", "dangi"]) {
      const date = yuga.tz(-8.64e15, "UTC").chronology(calendar);
      const own = date.day;

      expect(+checked(date.set("day", own))).toBe(-8.64e15);
      expect(+checked(date.set("day", own + 1))).toBe(-8.64e15 + 864e5);
      expect(+date.set("day", 30)).toBe(-8.64e15 + (Math.min(30, date.daysInMonth) - own) * 864e5);
      // NOTE: A day past the month is its last.
      expect(+date.set("day", 1000)).toBe(+checked(date.set("day", date.daysInMonth)));
      // The first of the month is before the range (the day numbers of the earliest date and of the
      // range's first day are 1 apart).
      expect(date.set("day", 1).isValid()).toBe(-1e8 - (own - 1) >= -100000001);
      // A day before the earliest epoch.
      expect(checked(date.set("day", own - 1)).isValid()).toBe(false);
      expect(+checked(date.set("month", date.month))).toBe(-8.64e15);
      expect(checked(date.set("month", date.month)).day).toBe(own);
      expect(+checked(date.set("year", date.year))).toBe(-8.64e15);
      expect(checked(date.set("month", date.month - 1)).isValid()).toBe(false);
    }
  });

  it("should set the months after the first in the range of Chinese and Dangi on the days Temporal counts", () => {
    // NOTE: The year of the earliest date starts before the range, so its months are added up from
    // the lengths of the months Temporal can read, the earliest date's and those after it.
    for (const calendar of <base.Chronology[]>["chinese", "dangi"]) {
      const date = yuga.tz(-8.64e15, "UTC").chronology(calendar);
      const read = (day: number) =>
        Temporal.PlainDate.from("-271821-04-19")
          .add({ days: day + 100000001 })
          .withCalendar(calendar);
      // The earliest date Temporal has is a day before the earliest epoch's.
      const earliest = read(-100000001);
      const firsts = [-100000001 - earliest.day + 1];

      let length = earliest.daysInMonth;

      for (let next = 0; next < 14; next++) {
        firsts.push(firsts[next]! + length);
        length = read(firsts[next + 1]!).daysInMonth;
      }

      // A month's first day is the 1st.
      expect(read(firsts[1]!).day).toBe(1);
      expect(date.year).toBe(earliest.year);
      expect(date.month).toBe(earliest.month);

      // The months from the earliest date's, 13 more (a year has 12 or 13): one past the year is
      // its last.
      for (let next = 0; next <= 13; next++) {
        const at = Math.min(next, earliest.monthsInYear - earliest.month);
        const set = checked(date.set("month", date.month + next));

        expect(+set).toBe((firsts[at]! + date.day - 1) * 864e5);
        const zoned = read(firsts[at]! + date.day - 1);

        expect([set.year, set.month, set.day]).toEqual([zoned.year, zoned.month, zoned.day]);

        // A date of the month is its first day's and the date, before the range where it is.
        for (const day of [1, 17, 29, 30]) {
          // NOTE: A day past the month is its last.
          const result = firsts[at]! + Math.min(day, set.daysInMonth) - 1;

          expect(+checked(set.set("day", day))).toBe(result >= -1e8 ? result * 864e5 : NaN);
        }
      }
    }
  });

  it("should not set a date past the end of the range of dates in Chinese and Dangi", () => {
    for (const calendar of <base.Chronology[]>["chinese", "dangi"]) {
      const date = yuga.tz(8.64e15, "UTC").chronology(calendar);

      expect(+checked(date.set("day", date.day))).toBe(8.64e15);
      expect(checked(date.set("day", date.day + 1)).isValid()).toBe(false);
      expect(checked(date.set("month", date.month + 1)).isValid()).toBe(false);
    }
  });

  it("should read a Chinese date from Temporal where the year can't be read in full", () => {
    const first = yuga(-8.64e15).chronology("chinese");
    const zoned = Temporal.Instant.fromEpochMilliseconds(-8.64e15)
      .toZonedDateTimeISO(zoneOf(undefined))
      .withCalendar("chinese");

    expect([first.year, first.month, first.day]).toEqual([zoned.year, zoned.month, zoned.day]);
  });

  // NOTE: V8's Intl can't write the last date in the Chinese calendar, Firefox's and WebKit's can.
  const intlThrows = (() => {
    try {
      new Intl.DateTimeFormat("en-u-ca-chinese", { month: "long" }).format(8.64e15 - 1);
      return false;
    } catch {
      return true;
    }
  })();

  it.runIf(intlThrows)(
    "should write the month as its number and no era where Intl can't write the date",
    () => {
      const last = yuga(8.64e15 - 1).chronology("chinese");

      expect(last.format("MMMM|MMM|N|NNNN")).toBe(`${last.month}|${last.month}||`);
    }
  );

  it("should be invalid for years Temporal's calendars can't have", () => {
    expect(yuga.utc(8.64e15).chronology("persian").set("year", 1e9).isValid()).toBe(false);
    expect(checked(yuga.utc(0).chronology("persian").set("year", NaN)).isValid()).toBe(false);
    expect(
      checked(
        yuga
          .utc(0)
          .chronology("persian")
          .set("month", NaN + 1)
      ).isValid()
    ).toBe(false);
    expect(checked(yuga.utc(0).chronology("persian").set("day", Infinity)).isValid()).toBe(false);
  });
});

describe("Setting and moving", () => {
  it("should add a fraction of a month or year as days after the whole ones", () => {
    // NOTE: The fall-back of New York, 01:30 happens twice.
    const second = yuga("2024-11-03T06:30:00Z").chronology("persian");

    expect(+second.add(0.5, "month")).toBe(+second + 15 * 864e5);
    expect(+second.add(0.5, "year")).toBe(+second + 182.5 * 864e5);
  });

  it("should start and end a date like a day in another calendar", () => {
    const date = yuga.utc("2024-05-15T10:00:00").chronology("persian");

    expect(+date.startOf("day")).toBe(+date.startOf("day"));
    expect(+date.endOf("day")).toBe(+date.endOf("day"));
  });

  it("should constrain dates, months and times as Temporal", () => {
    const date = yuga.utc("2024-03-20T10:20:30").chronology("persian");

    // NOTE: 1403-01-01, Farvardin has 31 days.
    expect(date.set("day", 32).format("YYYY-MM-DD")).toBe("1403-01-31");
    expect(date.set("month", 13).format("YYYY-MM-DD")).toBe("1403-12-01");
    expect(date.set("hour", 30).format("YYYY-MM-DD HH")).toBe("1403-01-01 23");
    expect(date.set("day", 0).isValid()).toBe(false);
    expect(date.set("month", 0).isValid()).toBe(false);
    expect(date.set("day", 1.9).isValid()).toBe(false);
  });

  it("should clamp the date when adding months and years", () => {
    // NOTE: 1403 is a Persian leap year, Esfand 30th plus a year is Esfand 29th.
    const leap = yuga.utc("2025-03-20T10:00").chronology("persian");

    expect(leap.format("YYYY-MM-DD")).toBe("1403-12-30");
    expect(leap.add(1, "year").format("YYYY-MM-DD")).toBe("1404-12-29");
    // NOTE: September 21st is Shahrivar 31st, Bahman has 30 days and Esfand 30 in a leap year.
    const shahrivar = yuga.utc("2024-09-21").chronology("persian");

    expect(shahrivar.format("MM-DD")).toBe("06-31");
    expect(shahrivar.add(5, "month").format("YYYY-MM-DD")).toBe("1403-11-30");
    expect(shahrivar.add(6, "month").format("YYYY-MM-DD")).toBe("1403-12-30");
    expect(shahrivar.add(7, "month").format("YYYY-MM-DD")).toBe("1404-01-31");
    expect(+leap.add(0.5, "month")).toBe(+leap + 15 * 864e5);
    expect(+leap.add(1.9, "year")).toBe(+leap.add(1, "year") + Math.round(0.9 * 365 * 864e5));
    expect(+leap.add(-0.5, "year")).toBe(+leap - 182.5 * 864e5);
    expect(checked(leap.add(NaN, "month")).isValid()).toBe(false);
  });

  it("should set the day of the week and the quarter in the calendar", () => {
    const date = yuga.utc("2024-03-20T10:20:30").chronology("persian");

    expect(date.quarter).toBe(1);
    expect(date.set("quarter", 3).format("YYYY-MM-DD")).toBe("1403-07-01");
    expect(date.set("dayOfWeek", 1).format("YYYY-MM-DD")).toBe("1402-12-28");
    expect(date.set("weekOfYear", 1).isValid()).toBe(true);
    expect(date.set("dayOfYear", 40).format("YYYY-MM-DD")).toBe("1403-02-09");
    expect(date.dayOfYear).toBe(1);
  });

  it("should keep the wall clock across DST, and the time zone's rules", () => {
    const date = yuga.tz("2024-03-08T02:30", "America/New_York").chronology("persian");

    expect(date.add(1, "day").format("YYYY-MM-DD HH:mm Z")).toBe("1402-12-19 02:30 -05:00");
    // NOTE: 02:30 doesn't exist on March 10th, it moves forward.
    expect(date.add(2, "day").format("YYYY-MM-DD HH:mm Z")).toBe("1402-12-20 03:30 -04:00");
    expect(date.add(3, "day").format("YYYY-MM-DD HH:mm Z")).toBe("1402-12-21 02:30 -04:00");
    expect(date.set("day", 20).format("HH:mm Z")).toBe("03:30 -04:00");
    expect(date.startOf("day").format("HH:mm Z")).toBe("00:00 -05:00");
    expect(date.tz("Asia/Tokyo", true).format("YYYY-MM-DD HH:mm Z")).toBe(
      "1402-12-18 02:30 +09:00"
    );
  });

  it("should prefer the offset of the instance in the repeated hour of a fall back", () => {
    // NOTE: November 3rd 2024 01:30 happens twice in New York.
    const second = yuga.tz("2024-11-03T06:30:00Z", "America/New_York").chronology("persian");

    expect(second.format("HH:mm Z")).toBe("01:30 -05:00");
    expect(second.set("minute", 0).format("HH:mm Z")).toBe("01:00 -05:00");
  });
});

/**
 * An instance of the factory under test, with every addon of it.
 */
type Instance = ReturnType<typeof yuga>;

/**
 * The rules of the calendars whose months are counted here: the day (since 1970-01-01) of the first
 * of a month (0 to 11) and the month's days, and the years that are Temporal's instead (yuga's own,
 * see `arithmetic`).
 */
type Rule = {
  isTemporal: (year: number) => boolean;
  start: (year: number, month: number) => number;
  length: (year: number, month: number) => number;
};

// NOTE: The leap days before a year: 11 in 30 years (tabular Islamic), 8 in 33 (Persian).
const islamicLeaps = (year: number): number => Math.floor((3 + 11 * year) / 30);
const persianLeaps = (year: number): number => Math.floor((8 * year + 21) / 33);

const rules: Partial<Record<string, Rule>> = {
  "islamic-umalqura": {
    isTemporal: (year) => year > 1299 && year < 1602,
    start: (year, month) =>
      -492_148 + 354 * (year - 1) + islamicLeaps(year) + Math.ceil(29.5 * month),
    length: (year, month) =>
      month < 11 ? 30 - (month % 2) : 29 + islamicLeaps(year + 1) - islamicLeaps(year),
  },
  persian: {
    isTemporal: (year) => year > 1501,
    start: (year, month) =>
      -492_268 +
      365 * (year - 1) +
      persianLeaps(year) +
      31 * Math.min(month, 6) +
      30 * Math.max(month - 6, 0),
    length: (year, month) =>
      month < 6 ? 31 : month < 11 ? 30 : 29 + persianLeaps(year + 1) - persianLeaps(year),
  },
};

/**
 * The ISO date of months added by a calendar's rule: the same day of the month (the month's last
 * where it's shorter) exactly `months` months on.
 *
 * NOTE: Not Temporal's `add`: far from today WebKit's moves by another number of months (in Umm
 * al-Qura, from -167465-09-30, 3 months give -167464-01-30, four months on).
 */
const addedByRule = (
  rule: Rule,
  instance: Instance,
  months: number
): { year: number; month: number; day: number } => {
  const total = checked(instance).year * 12 + checked(instance).month - 1 + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;

  if (rule.isTemporal(year))
    return Temporal.PlainDate.from({
      calendar: checked(instance).calendarId,
      year,
      month: month + 1,
      day: checked(instance).day,
    }).withCalendar("iso8601");

  return isoOfDays(
    rule.start(year, month) + Math.min(checked(instance).day, rule.length(year, month)) - 1
  );
};

/**
 * The epochs of Temporal's `add` of months to an instance in a calendar (`"constrain"`), and of the
 * same date set with the instance's offset preferred (`with`), `NaN` where Temporal throws.
 *
 * NOTE: At the start of the range, V8's `with` throws for a date whose offset it would prefer
 * (-271821-04-19T19:03:58-04:56:02 in New York, -8.64e15), the date without it is valid.
 */
const addedByTemporal = (instance: Instance, months: number): number[] => {
  try {
    const zoned = zonedOf(
      +instance,
      checked(instance).timeZoneId,
      <base.Chronology>checked(instance).calendarId
    );
    // NOTE: A calendar with a rule is set in the ISO calendar, on a date found without the engine's
    // `add`.
    const rule = rules[checked(instance).calendarId];
    const date = rule ? addedByRule(rule, instance, months) : zoned.toPlainDate().add({ months });
    const from = rule ? zoned.withCalendar("iso8601") : zoned;
    const { year, month, day } = date;
    const at = (offset: "ignore" | "prefer") => {
      try {
        return from.with({ year, month, day }, { offset }).epochMilliseconds;
      } catch {
        return NaN;
      }
    };
    const added = at("ignore");
    const set = at("prefer");

    return [added, set === set ? set : added];
  } catch {
    return [NaN, NaN];
  }
};

// NOTE: macOS WebKit (Apple's ICU4C in JavaScriptCore's Temporal) counts fewer Chinese months to
// the end of the range than V8's and SpiderMonkey's (ICU4X): its months are ISO's past about 10,000
// years. Bug to file at bugs.webkit.org: "Temporal Chinese/dangi month lengths differ from ICU4X
// (V8, SpiderMonkey)", see #444.
const macWebkit =
  typeof navigator !== "undefined" &&
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome/.test(navigator.userAgent);
const monthsFloor = macWebkit ? 3.2e6 : 3.3e6;

/**
 * Whether the engine's Chinese (or Dangi) months are lunar to the end of the range (WebKit's are
 * ISO's past about 10,000 years), the addon's check.
 */
const isLunar = (id: base.Chronology): boolean => {
  try {
    return new Temporal.PlainDate(275759, 1, 15, id).daysInMonth < 31;
  } catch {
    return false;
  }
};

/**
 * The same day of the next leap month (Temporal's), the instance itself past the range of dates.
 */
const inLeapMonth = (instance: Instance): Instance => {
  try {
    const zoned = zonedOf(
      +instance,
      checked(instance).timeZoneId,
      <base.Chronology>checked(instance).calendarId
    );

    for (let months = 0; months < 40; months++) {
      const moved = zoned.add({ months });

      if (moved.monthCode.endsWith("L"))
        return checked(yuga(moved.epochMilliseconds).tz(checked(instance).timeZoneId)).chronology(
          <base.Chronology>checked(instance).calendarId
        );
    }
  } catch {
    // NOTE: Past the range of dates.
  }

  return instance;
};

/**
 * The Chinese-like calendars whose months the engine doesn't count as lunar to the end of the range
 * (WebKit's), by calendar.
 */
const moonCalendars = new Set(
  (<base.Chronology[]>["chinese", "dangi"]).filter((id) => !isLunar(id))
);

/**
 * The days since 1970-01-01 of an ISO date, and the date of a day (Howard Hinnant's civil
 * algorithms: `Date` can't count the day before the start of its range, which a zone's offset moves
 * the start of the range's date to).
 */
const daysOfIso = (year: number, month: number, day: number): number => {
  const y = year - +(month <= 2);
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;

  return era * 146097 + doe - 719468;
};

const isoOfDays = (days: number): { year: number; month: number; day: number } => {
  const z = days + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const month = mp + (mp < 10 ? 3 : -9);

  return {
    year: yoe + era * 400 + +(month <= 2),
    month,
    day: doy - Math.floor((153 * mp + 2) / 5) + 1,
  };
};

/**
 * The epoch of the instance's wall time on the ISO date `days` after the first of its month (the
 * calendar's), `NaN` past the range of dates.
 */
const onDayOfMonth = (instance: Instance, days: number, offset: "ignore" | "prefer"): number => {
  try {
    const iso = zonedOf(
      +instance,
      checked(instance).timeZoneId,
      <base.Chronology>checked(instance).calendarId
    ).withCalendar("iso8601");

    return iso.with(
      isoOfDays(daysOfIso(iso.year, iso.month, iso.day) - checked(instance).day + 1 + days),
      {
        offset,
      }
    ).epochMilliseconds;
  } catch {
    return NaN;
  }
};

/**
 * Whether the engine's Temporal can add a month to the instance's date (WebKit's can't past about
 * 80,000 years, nor in the last month of the range).
 */
const canAddMonth = (instance: Instance): boolean => {
  try {
    zonedOf(+instance, checked(instance).timeZoneId, <base.Chronology>checked(instance).calendarId)
      .toPlainDate()
      .add({ months: 1 });

    return true;
  } catch {
    return false;
  }
};

/**
 * What Temporal gives for months added, where the engine can add them. Where it can't (WebKit's
 * Chinese and Dangi months past about 80,000 years, in the last month of the range) yuga gives the
 * moon's month: the same day of the month (the 29th for a 30th) of the month that starts `months`
 * mean synodic months (29.530588853 days, rounded) after the instance's month.
 */
const expectedMoved = (id: string, instance: Instance, months: number): number[] =>
  addedByTemporal(instance, months).map((expected, index) =>
    moonCalendars.has(<base.Chronology>id) && (Number.isNaN(expected) || !canAddMonth(instance))
      ? onDayOfMonth(
          instance,
          Math.round(months * 29.530588853) + Math.min(checked(instance).day, 29) - 1,
          index ? "prefer" : "ignore"
        )
      : expected
  );

describe.each(<base.Chronology[]>["chinese", "dangi", "islamic-umalqura", "persian"])(
  "Adding months in %s the same as Temporal",
  (id) => {
    // NOTE: Any number of months, up to past the range of dates (6.77 million lunar months). The
    // instants are anywhere in the range, on the 1st, the 29th or the 30th (the last day of a
    // Chinese month), in leap months.
    test.prop(
      [
        fc.oneof(arb.edge, fc.integer({ min: -8.64e15, max: 8.64e15 }), epoch),
        arb.zone,
        fc.constantFrom(0, 1, 29, 30),
        fc.boolean(),
        fc.oneof(
          fc.integer({ min: -30, max: 30 }),
          fc.integer({ min: -1e4, max: 1e4 }),
          fc.integer({ min: -1e6, max: 1e6 }),
          fc.integer({ min: -7e6, max: 7e6 })
        ),
        fc.constantFrom("month", "quarter"),
      ],
      { numRuns: 150 }
    )("should be Temporal's", (at, zoneId, day, leap, value, how) => {
      let instance = checked(yuga(at).tz(zoneId)).chronology(id);

      if (leap && /chinese|dangi/.test(id)) instance = checked(inLeapMonth(instance));
      if (day) instance = checked(instance.set("day", Math.min(day, instance.daysInMonth)));

      const months = how === "quarter" ? value * 3 : value;
      expect(+checked(instance.add(value, how))).toBe(expectedMoved(id, instance, months)[0]);
    });

    // NOTE: From the ends of the range (and the days of their months inside it) to the months at
    // the other end and next to it, the first and last month of the range start or end past it.
    it.each(["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"])(
      "should be Temporal's at the ends of the range in %s",
      (zoneId) => {
        // NOTE: The mean month (Umm al-Qura's are lunar too).
        const iso = /chinese|dangi/.test(id) && !isLunar(id);
        const mean = id === "persian" || iso ? 30.436875 : 29.530588853;
        let validCount = 0;

        for (const at of [-8.64e15, 8.64e15]) {
          const start = checked(yuga(at).tz(zoneId)).chronology(id);
          const far = Math.round((-2 * at) / 864e5 / mean);

          for (const instance of [1, 15, 29, 30]
            .map((day) => checked(start.set("day", day)))
            .concat(start)) {
            if (!instance.isValid()) continue;

            for (const months of [-1, 1, far - 1, far, far + 1]) {
              const moved = +checked(instance.add(months, "month"));

              expect([+instance, months, moved]).toEqual([
                +instance,
                months,
                expectedMoved(id, instance, months)[0],
              ]);
              validCount += +(moved === moved);
            }
          }
        }

        // NOTE: The first and last months of the range, from the other end too (WebKit's Chinese
        // and Dangi months are lunar ones between ISO ones, the other end is elsewhere).
        expect(validCount).toBeGreaterThan(iso ? 5 : 9);
      }
    );
  }
);

describe("Differences", () => {
  test.prop([epoch, epoch, arb.unit(["M", "q", "y", "d", "w", "h"])], {
    numRuns: 100,
  })("should count the calendar's months", (a, b, unit) => {
    const [from, to] = [yuga.utc(a).chronology("persian"), yuga.utc(b).chronology("persian")];
    const months = (to.year - from.year) * 12 + (to.month - 1 - (from.month - 1));
    const size = { M: 1, q: 3, y: 12 }[<"M" | "q" | "y">unit];

    if (size)
      expect(Math.abs(to.diff(from, unit, true) - months / size)).toBeLessThan(1 / size + 1);
    else expect(to.diff(from, unit)).toBe(yuga.utc(b).diff(a, unit));
  });

  it("should add by the difference", () => {
    const from = yuga.utc("2024-03-20").chronology("persian");
    const to = yuga.utc("2025-09-01").chronology("persian");

    expect(from.diff(to, "month")).toBe(-17);
    expect(to.diff(from, "month")).toBe(17);
    expect(+checked(from.add(to.diff(from, "month"), "month"))).toBeLessThanOrEqual(+to);
  });
});

describe("Locale data", () => {
  it("should use the week of the locale and keep the weekdays", () => {
    const date = yuga.utc("2024-03-20T10:20:30").locale("fa").chronology("persian");
    const first =
      (<Intl.Locale & { getWeekInfo(): { firstDay: number } }>new Intl.Locale("fa")).getWeekInfo()
        .firstDay % 7;

    expect(date.startOf("week").dayOfWeek % 7).toBe(first);
    expect(date.startOf("week").format("YYYY-MM-DD")).toBe(
      checked(date.subtract(((date.dayOfWeek % 7) - first + 7) % 7, "day")).format("YYYY-MM-DD")
    );
    expect(date.format("dddd")).toBe(
      new Intl.DateTimeFormat("fa", {
        weekday: "long",
        timeZone: "UTC",
      }).format(date.toDate())
    );
  });
});

/**
 * Every calendar `Intl` has, and the ones Temporal doesn't (`islamic` and `islamic-rgsa` are
 * unknown in some engines).
 */
const everyCalendar = [
  ...new Set<base.Chronology>(<base.Chronology[]>[
    ...Intl.supportedValuesOf("calendar"),
    "islamic",
    "islamic-rgsa",
    "ethioaa",
  ]),
];

/**
 * A Chinese instance of an ISO date, and Temporal's count of Chinese months between ISO dates.
 */
const chinese = (iso: string) => yuga(iso).chronology("chinese");
const until = (a: string, b: string) =>
  Temporal.PlainYearMonth.from(Temporal.PlainDate.from(a).withCalendar("chinese")).until(
    Temporal.PlainYearMonth.from(Temporal.PlainDate.from(b).withCalendar("chinese")),
    { largestUnit: "month" }
  ).months;

type SpanArgument =
  | Parameters<Temporal.PlainDate["add"]>[0]
  | Parameters<Temporal.PlainDate["until"]>[0];

/**
 * The methods of a Temporal type whose time can grow with the span.
 */
type Spanning = {
  until(...args: SpanArgument[]): void;
  since(...args: SpanArgument[]): void;
  add(...args: SpanArgument[]): void;
  subtract(...args: SpanArgument[]): void;
};

/**
 * Whether a Temporal call takes time that grows with the span (see `spansInCalendars`).
 */
const isLong = (name: string, duration: SpanArgument): boolean => {
  if (name === "until" || name === "since") return true;

  const { months, years } = Temporal.Duration.from(<Temporal.DurationLike>duration);

  return Math.abs(months) > 1000 || Math.abs(years) > 100;
};

/**
 * The calendars of the Temporal calls a function makes outside the ISO calendar whose time grows
 * with the span: `until` and `since` (with the square of the span, a second for 20,000 Chinese
 * years), and `add` and `subtract` of more than 1,000 months or 100 years (with the months, 30 ms
 * for 6.77 million Chinese months). The addon counts and moves long spans itself, a few months or
 * years (a correction) are Temporal's.
 */
const spansInCalendars = (call: () => void): string[] => {
  const outside: string[] = [];
  const restore: (() => void)[] = [];

  for (const type of [
    Temporal.PlainDate,
    Temporal.PlainDateTime,
    Temporal.PlainYearMonth,
    Temporal.ZonedDateTime,
  ]) {
    const prototype = <Spanning>type.prototype;

    for (const name of <const>["until", "since", "add", "subtract"]) {
      const original = prototype[name];

      prototype[name] = function (this: { calendarId: string }, ...args: SpanArgument[]) {
        if (this.calendarId !== "iso8601" && isLong(name, args[0]!)) outside.push(this.calendarId);

        return original.apply(this, args);
      };
      restore.push(() => (prototype[name] = original));
    }
  }

  try {
    call();
  } finally {
    for (const undo of restore) undo();
  }

  return outside;
};

describe("Never throws", () => {
  it("should have no day of the year for an invalid Chinese instance", () => {
    expect(yuga(NaN).chronology("chinese").dayOfYear).toBeNaN();
    expect(yuga("nope", { chronology: "chinese" }).dayOfYear).toBeNaN();
  });

  it.each(<[string, string][]>[
    ["an empty string", ""],
    ["year", "year"],
    ["bogus", "bogus"],
    ["a recurrence rule", "DTSTART:garbage\nRRULE:FREQ=DAILY"],
    ["a string of a million characters", "x".repeat(1e6)],
  ])("should ignore the unknown calendar %s", (_name, id) => {
    const calendar = <base.Chronology>id;
    const instance = yuga("2024-05-15T10:00:00").tz("Asia/Tokyo").locale("fr").chronology("hebrew");

    expect(instance.chronology(calendar).valueOf()).toBe(instance.valueOf());
    expect(instance.chronology(calendar).calendarId).toBe("hebrew");
    expect(instance.chronology(calendar).timeZoneId).toBe("Asia/Tokyo");
    expect(instance.chronology(calendar).localeName).toBe("fr");
    // NOTE: No locale is the getter.
    expect(instance.locale(id || "de").calendarId).toBe("hebrew");
    expect(yuga.chronology(calendar)).toBe(yuga);

    const persian = yuga.chronology("persian");

    expect(persian.chronology(calendar)).toBe(persian);
    expect(persian("2024-01-01", { chronology: calendar }).calendarId).toBe("persian");
    expect(yuga("2024-01-01", { chronology: calendar }).calendarId).toBe("iso8601");
    expect(yuga("2024-01-01", { chronology: calendar }).isValid()).toBe(true);
  });

  it("should read toPlainDate, toString and format the same as the core", () => {
    for (const id of <const>["chinese", "islamic-umalqura", "hebrew"]) {
      for (const at of [Date.UTC(2024, 4, 15), -8.64e15, 8.64e15]) {
        const instance = yuga(at).chronology(id);

        expect(instance.toPlainDate()?.toString()).toBe(
          yuga(at).toPlainDate()?.withCalendar(id).toString()
        );
        expect(instance.toString()).toBe(instance.toTemporal().toString());
        expect(instance.format()).toBe(yuga(at).format());
      }
    }
  });

  it("should be null or Invalid Date for invalid instances", () => {
    const invalid = yuga(NaN).chronology("hebrew");

    expect(invalid.toPlainDate()).toBeNull();
    expect(invalid.toTemporal()).toBeNull();
    expect(invalid.toString()).toBe("Invalid Date");
    expect(invalid.format("MMMM N yyyy")).toBe("Invalid Date");
    expect(invalid.monthCode).toBeNull();
    expect(invalid.daysInMonth).toBeNaN();
  });

  it("should be invalid for values past the range in the setters", () => {
    const instance = yuga("2024-01-15").chronology("hebrew");

    expect(instance.add(1e21, "month").isValid()).toBe(false);
    expect(checked(instance.add(Infinity, "year")).isValid()).toBe(false);
  });

  it("should be invalid at once for values far past the range, in every calendar", () => {
    for (const id of everyCalendar) {
      const instance = yuga("2024-01-15").chronology(id);
      const results = (far: number[]) => [
        checked(instance.set("month", -far[1]! + 1)),
        checked(instance.set("year", -far[2]!)),
        checked(instance.set("year", far[1]!)),
        checked(instance.add(far[1]!, "month")),
        checked(instance.add(-far[2]!, "year")),
        checked(instance.add(far[1]!, "quarter")),
      ];

      for (const result of results([1, 1e21, 1e30]))
        expect([id, result.isValid()]).toEqual([id, false]);

      // NOTE: At once, as fast as a step of a few months or years: a step at a time past the range
      // (or until a cap) takes many times as long.
      checkRatio(
        () => results([1, 1e21, 1e30]),
        () => results([0, 5, 5]),
        4
      );
    }
  });

  it("should name a month of a custom locale in English", () => {
    yuga.define({
      locales: {
        de_custom: {
          months: yuga.en.months,
          weekdays: yuga.en.weekdays,
          ordinal: yuga.en.ordinal,
        },
      },
    });

    expect(yuga("2024-05-15").locale("de_custom").chronology("hebrew").format("MMMM")).toBe("Iyar");
  });

  it("should write the month as a number where Intl can't name it", () => {
    const instance = yuga(8.64e15).chronology("chinese");

    for (const template of ["MMM", "MMMM", "LLLL", "N", "NNNN", "millisecond", "D MMMM"])
      expect(instance.format(template)).toBeTypeOf("string");
  });

  it("should follow the rule of unknown units", () => {
    const instance = yuga("2024-05-15T10:00:00").chronology("hebrew");

    expect(instance.add(1, <never>"bogus").isValid()).toBe(false);
    expect(instance.startOf(<never>"bogus").isValid()).toBe(false);
    expect(instance.endOf(<never>"bogus").isValid()).toBe(false);
    expect(instance.get(<never>"bogus")).toBeNaN();
    expect(instance.diff(yuga(), <never>"bogus")).toBeNaN();
    expect(instance.isSame(instance, <never>"bogus")).toBe(false);
    expect(+instance.startOf("isoWeek")).toBe(+yuga("2024-05-13T00:00:00"));
    expect(+instance.add(1, "isoWeek")).toBe(+instance.add(1, "week"));
  });

  it("should measure and move long spans in every calendar without Temporal's, Chinese months by the moon", () => {
    // NOTE: The calendars that call Temporal's for a long span, all of them named. WebKit's
    // Chinese and Dangi months are ISO's past about 10,000 years, they are its own `add` and
    // `until`'s (which take no time there, see the next test).
    const long = everyCalendar.flatMap((id) => {
      if (/chinese|dangi/.test(id) && !isLunar(id)) return [];

      const top = yuga(8.64e15).chronology(id);
      const bottom = yuga(-8.64e15).chronology(id);

      return (<const>[
        [top, bottom],
        [bottom, top],
        [top, yuga().chronology(id)],
      ]).flatMap(([a, b]) =>
        spansInCalendars(() => {
          a.diff(b, "month");
          a.diff(b, "year", true);
          a.diff(b, "quarter", { exact: true });
          a.from(b);
          a.fromNow();
          a.toNow();
          a.preciseDiff(b);
          checked(a.add(b.diff(a, "month"), "month"));
          checked(a.subtract(a.diff(b, "quarter"), "quarter"));
          checked(a.set("month", a.month + b.diff(a, "month")));
        })
      );
    });

    expect([...new Set(long)]).toEqual([]);

    // NOTE: Temporal's count of months.
    for (const [a, b] of [
      ["2024-01-01", "2124-06-30"],
      ["1900-02-10", "2024-05-15"],
      ["2033-12-01", "1700-04-04"],
    ] as const) {
      expect(yuga.$.calendar.months!(chinese(a), chinese(b))).toBe(until(a, b));
    }
  });

  // NOTE: In every engine, WebKit's months that are ISO's too: the months are whole between the
  // month added and the next one, from the instance `diff` anchors on (Moment.js's, the one later
  // in its month). WebKit on Linux doesn't come back with its `add` to the month it left from. "Now"
  // is pinned on the days of the ends of the range in the system's time zone (in New York the first
  // instant is on the 17th of a month at 19:03:58, the last on the 29th at 20:00), the day before,
  // an hour before and after their times, on the 30th, and in a leap month (M06L of 2025): the
  // month next to the anchor is past the range, the difference is still a number.
  it.each(<const>["chinese", "dangi"])(
    "should count the whole months across the range in the %s calendar, now on the days of its ends",
    (id) => {
      // NOTE: In New York, whose times of the ends are an hour away from a midnight (in UTC the first
      // instant is at midnight, an hour on is another day).
      useSystemZone("America/New_York");

      const [bottom, top] = <[Instance, Instance]>(
        [-8.64e15, 8.64e15].map((value) => yuga(value).chronology(id))
      );
      // NOTE: A day of M11 of 2026 (30 days) or of a leap month at the time of an end, `hours` on.
      const at = (month: string, day: number, end: Instance, hours: number) =>
        checked(
          checked(
            checked(yuga(month).chronology(id).set("day", day)).set({
              hour: checked(end).hour,
              minute: checked(end).minute,
              second: checked(end).second,
              millisecond: checked(end).millisecond,
            })
          ).add(hours, "hour")
        );
      const nows = [
        at("2026-12-10", checked(bottom).day - 1, bottom, 0),
        at("2026-12-10", checked(bottom).day, bottom, -1),
        at("2026-12-10", checked(bottom).day, bottom, 1),
        at("2026-12-10", checked(top).day, top, -1),
        at("2026-12-10", checked(top).day, top, 1),
        at("2026-12-10", 30, top, 0),
        at("2025-08-10", checked(bottom).day, bottom, 1),
      ];

      vi.useFakeTimers({ toFake: ["Date"] });

      try {
        for (const pinned of nows) {
          vi.setSystemTime(+pinned);

          const now = yuga().chronology(id);

          for (const [from, to] of <[Instance, Instance][]>[
            [bottom, now],
            [now, bottom],
            [now, top],
            [top, now],
            [bottom, top],
            [top, bottom],
          ]) {
            // NOTE: Moment.js's anchor, the one later in its month, moved to the other one, `whole`
            // months don't pass it and one more does.
            const whole = checked(to).diff(checked(from), "month");
            const [anchor, other, months] =
              checked(to).day < checked(from).day ? [from, to, whole] : [to, from, -whole];
            const sign = Math.sign(+other - +anchor) || 1;
            const passes = (by: number) =>
              !((+checked(checked(anchor).add(months + by, "month")) - +other) * sign <= 0);

            expect([+from, +to, Number.isInteger(whole), passes(0), passes(sign)]).toEqual([
              +from,
              +to,
              true,
              false,
              true,
            ]);

            for (const unit of <const>["month", "quarter", "year", "week"]) {
              const float = checked(to).diff(checked(from), unit, true);

              expect([+from, +to, unit, Number.isFinite(float)]).toEqual([+from, +to, unit, true]);
              expect(Math.trunc(float) + 0).toBe(checked(to).diff(checked(from), unit));
            }
          }
        }
      } finally {
        vi.useRealTimers();
      }

      // NOTE: The pinned days are the days of the ends.
      expect(nows.map((now) => (<base.Yuga>now).day)).toEqual([
        checked(bottom).day - 1,
        checked(bottom).day,
        checked(bottom).day,
        checked(top).day,
        checked(top).day,
        30,
        checked(bottom).day,
      ]);
    }
  );

  // NOTE: Walking to the end of the range, the months from another date grow, across the switch to
  // the month past the range (its length can't be read). In Tokyo the last 9 hours are on one day:
  // a change of day is Moment.js's own jump (Day.js's too, its anchor moves).
  it.each(<const>["chinese", "dangi", "islamic-civil", "persian"])(
    "should grow the months to the end of the range in the %s calendar",
    (id) => {
      for (const day of [1, 15, 29, 30]) {
        const other = checked(
          yuga(Date.UTC(2024, 4, 15, 13))
            .tz("Asia/Tokyo")
            .chronology(id)
            .set("day", day)
        );
        const months = Array.from({ length: 10 }, (_, hours) =>
          yuga(8.64e15 - (9 - hours) * 36e5)
            .tz("Asia/Tokyo")
            .chronology(id)
            .diff(other, "month", true)
        );

        expect(months.every((value, index) => index === 0 || value >= months[index - 1]!)).toBe(
          true
        );
        expect(months.every(Number.isFinite)).toBe(true);
      }
    }
  );

  it("should add and count months with Temporal when the engine can't build the dates at the ends", async () => {
    const { PlainDate } = Temporal;
    // NOTE: A fresh addon, whose check of the engine's months hasn't run, in WebKit's way of
    // failing past about 80,000 years ("Failed to read calendar fields from ICU").
    const throwing = new Proxy(PlainDate, {
      construct(target, args: ConstructorParameters<typeof PlainDate>) {
        if (Math.abs(args[0]) > 200_000) throw new RangeError("Failed to read calendar fields");

        return new target(...args);
      },
    });

    vi.resetModules();

    const { yuga: core } = await import("@/index.js");
    const { diff: diffAddon } = await import("@/addons/diff/index.js");
    const { chronology: extension } = await import("@/addons/chronology/index.js");
    const fresh = valid(core.with(extension, diffAddon, setters));

    Temporal.PlainDate = throwing;

    try {
      const date = fresh.utc("2024-05-15T10:00:00").chronology("chinese");
      const zoned = zonedOf(+date, "UTC", "chinese");

      for (const months of [1, 1, 13, -40])
        expect(+checked(date.add(months, "month"))).toBe(zoned.add({ months }).epochMilliseconds);
      expect(date.add(1, "month").diff(date, "month")).toBe(1);

      // NOTE: The months are Temporal's then, from a date later in its month too.
      const [late, early] = [date.set("day", 20), date.add(1, "month").set("day", 5)];

      expect([
        fresh.$.calendar.months!(late, early),
        fresh.$.calendar.months!(early, late),
      ]).toEqual([1, -1]);

      // NOTE: A year apart, the month code alone can't tell the years.
      const year = date.add(1, "year");

      expect(fresh.$.calendar.months!(date, year)).toBe(12);
      expect(fresh.$.calendar.months!(year, date)).toBe(-12);
    } finally {
      Temporal.PlainDate = PlainDate;
    }
  });

  // NOTE: Engines that fail where Node's don't (WebKit's ISO months past about 10,000 years, a
  // month with a day 0), faked in `Temporal.PlainDate`, on a fresh extension (the years read and the
  // check of the engine's months are kept).
  describe("with an engine that fails where Node's doesn't", () => {
    const { PlainDate } = Temporal;
    const fake = (
      construct: (args: ConstructorParameters<typeof PlainDate>) => Temporal.PlainDate | undefined
    ) => {
      Temporal.PlainDate = new Proxy(PlainDate, {
        construct: (target, args: ConstructorParameters<typeof PlainDate>) =>
          construct(args) ?? new target(...args),
      });
    };

    afterEach(() => {
      Temporal.PlainDate = PlainDate;
    });

    it("should count the months to the end of the range when the engine's add fails there", async () => {
      const { add } = PlainDate.prototype;
      const fresh = await load();
      const from = fresh.utc("2024-05-15").chronology("chinese");
      const to = fresh(8.64e15).chronology("chinese");
      const count = yuga.$.calendar.months!(
        yuga.utc("2024-05-15").chronology("chinese"),
        yuga(8.64e15).chronology("chinese")
      );

      // NOTE: The probe of the engine's months fails (not lunar), and its `add` fails where the
      // months would pass the end of the range (here, a bit short of the 3,385,646 months).
      fake(([year, month, day]) => {
        if (year === 275759 && month === 1 && day === 15) throw new RangeError("not lunar");
      });
      PlainDate.prototype.add = function (duration, options) {
        if (((<{ months?: number }>duration).months ?? 0) > monthsFloor)
          throw new RangeError("past the range");

        return add.call(this, duration, options);
      };

      try {
        const counted = fresh.$.calendar.months!(from, to);

        expect(counted).toBeGreaterThan(monthsFloor - 1);
        expect(counted).toBeLessThanOrEqual(count!);
        expect(Number.isInteger(counted!)).toBe(true);
      } finally {
        PlainDate.prototype.add = add;
      }
    });

    it("should count and add the months by the moon far from now when the engine's add fails there", async () => {
      const { add } = PlainDate.prototype;
      const fresh = await load();
      const from = fresh.utc("2024-05-15").chronology("chinese");
      const to = fresh(8.64e15 - 864e5 * 40).chronology("chinese");
      const first = fresh(-8.64e15 + 864e5 * 40).chronology("chinese");
      const count = yuga.$.calendar.months!(
        yuga.utc("2024-05-15").chronology("chinese"),
        yuga(8.64e15 - 864e5 * 40).chronology("chinese")
      );
      const expected = +yuga.utc("2024-05-15").chronology("chinese").add(-3e6, "month");

      // NOTE: WebKit's months are ISO's past about 10,000 years and its `add` fails from about 80,000
      // years on: the months are the mean synodic month's (within 35 days of Temporal's).
      fake(([year, month, day]) => {
        if (year === 275759 && month === 1 && day === 15) throw new RangeError("not lunar");
      });
      PlainDate.prototype.add = function (duration, options) {
        if (Math.abs(this.year) > 2e5) throw new RangeError("past the range");

        return add.call(this, duration, options);
      };

      try {
        const counted = fresh.$.calendar.months!(from, to);
        const back = fresh.$.calendar.months!(to, from);
        const moved = +from.add(-3e6, "month");

        expect(Math.abs(counted! - count!)).toBeLessThanOrEqual(1);
        expect(back).toBe(-counted!);
        expect(Math.abs(moved - expected)).toBeLessThan(35 * 864e5);
        expect(+first.add(1, "month")).toBeGreaterThan(+first);
        expect(Number.isFinite(+to.add(-1, "month"))).toBe(true);
      } finally {
        PlainDate.prototype.add = add;
      }
    });

    it("should not set a date in the first Chinese month of the range when the engine can't read its earliest date", async () => {
      const fresh = await load();
      const date = fresh.tz(-8.64e15, "UTC").chronology("chinese");
      const own = date.day;

      // NOTE: The day before the earliest epoch (-271821-04-19), where the months of the year of the
      // earliest date are counted from, fails: the date is invalid, it doesn't throw.
      fake(([year, month, day, id]) => {
        if (id === "chinese" && year === -271821 && month === 4 && day === 19)
          throw new RangeError("past the range");
      });

      expect(checked(date.set("day", own + 1)).isValid()).toBe(false);
    });

    // NOTE: A browser doesn't load the module again (`vi.resetModules` only clears Node's), so its
    // years read before are kept: each of these two tests has a year (3777, 4321) no other test
    // reads. The real dates are read after (a year the engine can't read is Temporal's, the same dates).
    it("should use Temporal's date when a month has a day 0", async () => {
      const fresh = await load();
      let calls = 0;

      // NOTE: WebKit has months with a day 0 (2057-09-28 is the Chinese M09 0): not 29 or 30 days.
      fake(([year, , , id]) => {
        if (id !== "chinese" || year !== 3777 || ++calls !== 2) return undefined;

        const date = new PlainDate(...(<ConstructorParameters<typeof PlainDate>>[3777, 1, 1, id]));

        return new Proxy(date, {
          get: (target, key) => (key === "day" ? 0 : Reflect.get(target, key)),
        });
      });

      const date = fresh.utc("3777-03-10").chronology("chinese");
      const real = yuga.utc("3777-03-10").chronology("chinese");

      expect(calls).toBeGreaterThan(1);
      expect([date.year, date.month, date.day]).toEqual([real.year, real.month, real.day]);
      expect(date.isValid()).toBe(true);
    });

    it("should use Temporal's date when the engine can't read the first date of a year", async () => {
      const fresh = await load();
      let failed = false;

      // NOTE: The first read of the first day of a Chinese year fails: the year has no months.
      fake(([year, , , id]) => {
        if (id === "chinese" && !failed && year === 4321) {
          failed = true;
          throw new RangeError("Failed to read calendar fields");
        }
      });

      const date = fresh.utc("4321-03-10").chronology("chinese");
      const real = yuga.utc("4321-03-10").chronology("chinese");

      expect(failed).toBe(true);
      expect([date.year, date.month, date.day]).toEqual([real.year, real.month, real.day]);
    });

    it("should write a month before the first of a year the engine can't read the year before", async () => {
      const fresh = await load();
      const date = fresh.utc("2024-02-20").chronology("chinese");
      const wall = [2024, -1, 1, 0, 0, 0, 0];
      const real = yuga.$.calendar.fromWall!(
        yuga.utc("2024-02-20").chronology("chinese"),
        wall,
        "UTC"
      );

      // NOTE: The year before (2023) can't be read: its months are Temporal's.
      fake(([year, , , id]) => {
        if (id === "chinese" && year === 2023)
          throw new RangeError("Failed to read calendar fields");
      });

      expect(fresh.$.calendar.fromWall!(date, wall, "UTC")).toBe(real);
      expect(real).not.toBeNaN();
    });
  });

  // NOTE: A cache of at most 1000 clears when it is full, then builds again.
  it("should format the same names after the caches of 1000 locales clear", () => {
    const first = [0, 1, 2].map(persianMonth);

    for (let n = 3; n < 1100; n++) persianMonth(n);

    expect([0, 1, 2].map(persianMonth)).toEqual(first);
    expect(first[0]).toBe(yuga(1e12).chronology("persian").format("MMMM"));
  });

  // NOTE: One test per calendar, end and time zone, each in the default timeout. The Chinese and
  // Dangi calendars are slow in `Intl` (a millisecond a call at the ends), they get fewer arguments
  // and two tests, each with half of the methods.
  it.each(
    everyCalendar.flatMap((id) =>
      [8.64e15, -8.64e15].flatMap((at) =>
        [undefined, "Pacific/Kiritimati", "Pacific/Pago_Pago"].flatMap((zoneId) =>
          (/chinese|dangi/.test(id) ? [0, 1] : [-1]).map((half) => <const>[id, at, zoneId, half])
        )
      )
    )
  )("should never throw at the ends of the range: %s at %d in %s (%d)", (id, at, zoneId, half) => {
    const units = ["year", "quarter", "month", "week", "isoWeek", "day", "date", "hour"] as const;
    const methods = <(keyof base.Yuga)[]>(
      Object.getOwnPropertyNames(Object.getPrototypeOf(yuga())).filter(
        (name, index) =>
          name !== "constructor" &&
          (half < 0 || index % 2 === half) &&
          typeof Object.getOwnPropertyDescriptor(Object.getPrototypeOf(yuga()), name)!.value ===
            "function"
      )
    );
    const argumentSets = [
      [],
      [1],
      [-1],
      [0],
      [13],
      [400],
      [1n],
      ...units.map((unit) => [unit]),
      ...units.flatMap((unit) =>
        /chinese|dangi/.test(id)
          ? [
              [1, unit],
              [yuga(), unit],
            ]
          : [
              [1, unit],
              [-100, unit],
              [yuga(), unit],
              [yuga(), unit, true],
            ]
      ),
      ["MMMM MMM Do dddd YYYY YY Q LLLL l N NN NNNN yyyy w W gggg GGGG"],
    ];

    const thrown = new Set<string>();

    let instance = yuga(at);

    if (zoneId) instance = checked(instance.tz(zoneId));
    instance = instance.chronology(id);

    // NOTE: These take a unit or a template first: a value of another type is outside their types.
    const stringFirst = new Set<string>(["startOf", "endOf", "get", "set", "format"]);

    for (const method of methods)
      for (const args of argumentSets) {
        if (stringFirst.has(String(method)) && args.length && typeof args[0] !== "string") continue;

        try {
          (<(...args: (typeof argumentSets)[number]) => void>instance[method])(...args);
        } catch (error) {
          thrown.add(`${id} ${at} ${zoneId} ${String(method)}(${args.map(String)}): ${error}`);
        }
      }

    expect([...thrown].slice(0, 20)).toEqual([]);
  });
});

describe("The calendar of a locale name with other parts", () => {
  const date = yuga.utc("2024-03-20");

  /**
   * A part of the date in `Intl`, in the Gregorian calendar.
   */
  const gregorian = (locale: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, {
      calendar: "gregory",
      timeZone: "UTC",
      ...options,
    }).format(date.valueOf());

  // NOTE: A language of its own for each, not built yet: a locale without the calendar is resolved
  // (not English).
  it.each([
    // NOTE: A `-u` left without keys goes, and so does the calendar before the private use part.
    ["it-u-ca-hebrew-x-foo", "hebrew", "it-x-foo"],
    ["nl-u-ca-hebrew-t-en", "hebrew", "nl-t-en"],
    ["pt-u-ca-hebrew-nu-latn-x-foo", "hebrew", "pt-u-nu-latn-x-foo"],
    // NOTE: Names are lowercase.
    ["sv-U-CA-hebrew", "hebrew", "sv"],
    // NOTE: A `-u-ca` in the private use part isn't a calendar.
    ["da-x-u-ca-hebrew", "iso8601", "da-x-u-ca-hebrew"],
    ["pl-x-foo", "iso8601", "pl-x-foo"],
    // NOTE: Every `ca` key goes, with or without a value, and only in the `-u` extension (`-ca`
    // is a region, Canada).
    ["tr-u-ca-hebrew-ca-buddhist", "hebrew", "tr"],
    ["uk-u-ca", "iso8601", "uk"],
    ["ro-u-ca-nu-latn", "iso8601", "ro-u-nu-latn"],
    ["es-ca-u-ca-hebrew", "hebrew", "es-ca"],
    ["fi-u-ca-hebrew", "hebrew", "fi"],
    ["fa-IR-u-ca-persian", "persian", "fa-ir"],
    ["nb-u-nu-latn-ca-hebrew", "hebrew", "nb-u-nu-latn"],
    ["hu-u-ca-hebrew-nu-latn", "hebrew", "hu-u-nu-latn"],
    ["da-u-nu-latn", "iso8601", "da-u-nu-latn"],
    ["de", "iso8601", "de"],
  ])("should read %j as %j, without it %j", (name, id, language) => {
    const instance = date.locale(name);
    const short = name.slice(0, 2);

    expect(instance.calendarId).toBe(id);
    expect(instance.localeName).toBe(language);
    expect(yuga(date, { locale: name }).calendarId).toBe(id);
    expect(yuga(date, { locale: name }).localeName).toBe(language);
    expect(instance.chronology("persian").localeName).toBe(language);
    // NOTE: A name `Intl` accepts, the same as the tag without its calendar, with the names of the
    // language (not English's).
    expect(Intl.getCanonicalLocales(language)).toHaveLength(1);
    expect(new Intl.Locale(language).calendar).toBeUndefined();
    expect(instance.chronology("iso8601").format("dddd MMMM")).toBe(
      `${gregorian(short, { weekday: "long" })} ${gregorian(short, { month: "long" })}`
    );
    expect(instance.chronology("persian").format("dddd MMMM")).toBe(
      `${gregorian(short, { weekday: "long" })} ${intl(date.valueOf(), short, "persian", "month", { month: "long" })}`
    );
    expect(instance.chronology("iso8601").format("Do")).toBe(date.locale(short).format("Do"));
  });
});

describe("A rejected locale tag", () => {
  // NOTE: An unknown locale keeps the locale, and the chronology too: `"!!-u-ca-hebrew"` left the
  // locale English and set the Hebrew calendar.
  it.each<[string, boolean]>([
    ["!!-u-ca-hebrew", false],
    ["en-u-ca-persian", true],
    ["xx-u-ca-hebrew", false],
  ])("should keep the chronology for %j", async (tag, resolves) => {
    const date = yuga.utc("2024-05-15").locale("de").chronology("roc");

    // NOTE: An unknown tag is the same factory, the other resolves.
    const tagged = await yuga.locale(tag);

    expect(tagged.chronology()).toBe(resolves ? "persian" : "iso8601");
    expect(tagged.locale()).toBe("en");
    expect(resolves ? undefined : tagged).toBe(resolves ? undefined : yuga);
    expect(yuga.chronology()).toBe("iso8601");
    expect([date.locale(tag).localeName, date.locale(tag).calendarId]).toEqual(
      resolves ? ["en", "persian"] : ["de", "roc"]
    );
    expect(yuga("2024-05-15", { locale: tag }).calendarId).toBe(resolves ? "persian" : "iso8601");
  });

  it("should make a factory with the chronology of a tag it resolves, and leave the first one", async () => {
    const hebrew = await yuga.locale("de-u-ca-hebrew");

    expect(hebrew.locale()).toBe("de");
    expect(hebrew.chronology()).toBe("hebrew");
    expect(yuga.locale()).toBe("en");
    expect(yuga.chronology()).toBe("iso8601");
    expect(yuga.utc("2024-05-15").locale("fr-u-ca-persian").calendarId).toBe("persian");
  });
});

describe("The cached system time zone", () => {
  it("should write the era in the zone core cached, not the live one", () => {
    stubSystemZone("Pacific/Kiritimati");
    // NOTE: The era after Heisei started on May 1st 2019, it is already there at +14:00.
    const instant = Date.UTC(2019, 3, 30, 12);

    expect(yuga.utc(instant).chronology("japanese").format("N")).toBe("Heisei");
    expect(yuga(instant).chronology("japanese").format("N")).toBe("Reiwa");
    expect(yuga(instant).chronology("japanese").format("N")).toBe(
      yuga(instant).tz("Pacific/Kiritimati").chronology("japanese").format("N")
    );
  });
});

describe("A Date-backed system time zone", () => {
  it("should read the calendar date at the offset Date has at the instant, like a named zone", () => {
    // NOTE: May 1st 2019 starts the era Reiwa: 00:30 in New York (EDT), April 30th 23:30 an hour
    // earlier (the winter offset Date has when the test runs).
    const instant = Date.UTC(2019, 4, 1, 4, 30);
    const named = yuga(instant).tz("America/New_York").chronology("japanese");

    useDateBackedZone("America/New_York");

    const date = yuga(instant).chronology("japanese");

    expect([date.format("N"), date.monthCode, date.dayOfYear, date.daysInMonth]).toEqual([
      named.format("N"),
      named.monthCode,
      named.dayOfYear,
      named.daysInMonth,
    ]);
    expect(date.format("N")).toBe("Reiwa");
  });
});

describe("The known and names hooks of yuga.$.calendar", () => {
  const hooks = yuga.$.calendar;

  afterEach(() => {
    delete hooks.known;
    delete hooks.names;
  });

  it("should take an id known by the hook as it is, and any other as Temporal's", () => {
    // NOTE: Temporal's id of `"islamicc"` is `"islamic-civil"`.
    expect(yuga.chronology("islamicc").chronology()).toBe("islamic-civil");

    hooks.known = (id) => id === "islamicc";

    expect(yuga.chronology("islamicc").chronology()).toBe("islamicc");
    expect(yuga.chronology("hebrew").chronology()).toBe("hebrew");
    expect(yuga.chronology("not-a-calendar" as never)).toBe(yuga);

    hooks.known = () => undefined;

    expect(yuga.chronology("persian").chronology()).toBe("persian");
  });

  it("should write the month and era names the hook returns, and Intl's for undefined", () => {
    // NOTE: Not the arithmetic calendars (Persian), their names are read once and kept.
    const date = yuga.utc("2024-03-20").chronology("chinese");
    const before = date.format("MMMM N");

    hooks.names = (_, type, style, withDay, locale) =>
      type === "era" ? "E" : [style, withDay, locale].join(" ");

    expect(date.format("MMMM|MMM|N|NNNN")).toBe("long false en|short false en|E|E");
    expect(date.format("D MMMM")).toBe("11 long true en");

    hooks.names = () => undefined;

    expect(date.format("MMMM N")).toBe(before);
  });
});

/**
 * The Chinese date of the first of June of a year, and what Temporal has.
 */
const chineseRead = (year: number) => {
  const date = yuga.tz(Date.UTC(year, 5, 1), "UTC").chronology("chinese");

  return [date.year, date.month, date.day];
};
const chineseExpected = (year: number) => {
  const {
    year: y,
    month,
    day,
  } = Temporal.PlainDate.from({ year, month: 6, day: 1 }).withCalendar("chinese");

  return [y, month, day];
};

describe("Caches", () => {
  it("should read Chinese dates the same after the cache of years was emptied", () => {
    // NOTE: The months of the years read are kept, at most 500: more years than that empty it, and
    // a year read again is the same as when it was kept.
    const years = Array.from({ length: 700 }, (_, at) => 1400 + at);

    // Twice: the second time the years are read again.
    for (const year of [...years, ...years])
      expect(chineseRead(year)).toEqual(chineseExpected(year));

    // The years apart, in turns.
    for (const year of [1400, 2100, 1401, 2099, 1400, 2100])
      expect(chineseRead(year)).toEqual(chineseExpected(year));
  });
});

describe("A child factory's default chronology", () => {
  it("copies the default chronology and the locale's calendar of the parent, then is independent", async () => {
    const parent = await base.with(chronology).locale("fa-u-ca-persian");
    const child = valid(parent.with(dayOfYear));

    expect(child.chronology()).toBe("persian");
    expect(child("2024-03-05").format("YYYY")).toBe("1402");

    const hebrew = child.chronology("hebrew");
    const gregory = parent.chronology("gregory");

    expect(hebrew.chronology()).toBe("hebrew");
    expect(child.chronology()).toBe("persian");
    expect(parent.chronology()).toBe("persian");
    expect(checked(parent("2024-03-05")).format("YYYY")).toBe("1402");
    expect(gregory.chronology()).toBe("gregory");
    expect(hebrew.chronology()).toBe("hebrew");
    expect(base.with(chronology).chronology()).toBe("iso8601");
  });

  it("copies a default chronology set with chronology()", () => {
    const parent = base.with(chronology).chronology("hebrew");
    const child = valid(parent.with(isLeapYear));

    expect(child.chronology()).toBe("hebrew");
    expect(child("2024-03-05").calendarId).toBe("hebrew");
    expect(base.with(chronology).chronology()).toBe("iso8601");
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should write a month of another calendar as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = olderCore
        .with(olderChronology)
        .locale("en-SC", [parentPack("ja-JP", "en-SC")]);

      expect(checked(factory.utc("2024-03-01")).chronology("persian").format("MMMM")).toBe("12月");
    });
  });
});

/**
 * A date in `id` with fresh modules on a polyfill's `Temporal`.
 */
const inPolyfill = async <T>(polyfill: { Temporal: T }, ids: string[]) => {
  vi.stubGlobal("Temporal", polyfill.Temporal);
  vi.resetModules();
  const { yuga: fresh } = await import("@/index.js");
  const addons = await Promise.all([
    import("@/addons/chronology/index.js"),
    import("@/addons/format/index.js"),
  ]);
  const date = fresh.with(addons[1].format, addons[0].chronology).utc("2024-03-15T12:00");

  return ids.map((id) =>
    checked(date)
      .chronology(<"hebrew">id)
      .format("D MMMM YYYY")
  );
};

// NOTE: Fresh modules (`vi.resetModules`) are Node only, a browser keeps the ones it loaded.
describe.runIf(isNode)("Calendars with temporal-polyfill", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("should format a calendar with the full polyfill", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(
      inPolyfill(await import("temporal-polyfill/full/implementation"), ["hebrew"])
    ).resolves.toEqual(["5 Adar II 5784"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("should ignore a calendar the basic polyfill lacks, with one warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(
      inPolyfill(await import("temporal-polyfill/implementation"), ["klingon", "hebrew", "persian"])
    ).resolves.toEqual(["15 March 2024", "15 March 2024", "15 March 2024"]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("temporal-polyfill/full/global")
    );
  });
});

describe("nanoseconds in another calendar", () => {
  const nano = valid(base.with(chronology));

  it("should keep the moment", () => {
    expect(
      nano
        .utc("2024-05-15T10:00:00.123456789Z")
        .chronology("hebrew")
        .chronology("iso8601")
        .toISOString()
    ).toBe("2024-05-15T10:00:00.123456789Z");
    expect(nano.utc("2024-05-15T10:00:00.123456789Z").locale("en-u-ca-hebrew").nanosecond).toBe(
      789
    );
  });
});

describe("The fields in every calendar", () => {
  const calendarIds = <const>[
    "iso8601",
    "gregory",
    "buddhist",
    "roc",
    "japanese",
    "persian",
    "hebrew",
    "islamic-civil",
    "indian",
    "coptic",
    "ethiopic",
    "chinese",
  ];

  test.prop(
    [
      fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2090, 0, 1) }),
      fc.constantFrom("UTC", "America/New_York", "Asia/Kolkata", "Pacific/Chatham"),
      fc.constantFrom(...calendarIds),
    ],
    { numRuns: 400 }
  )("should be Temporal's", (instant, timeZone, calendar) => {
    const temporal = Temporal.Instant.fromEpochMilliseconds(instant)
      .toZonedDateTimeISO(timeZone)
      .withCalendar(calendar);
    const date = checked(base.with(chronology, dayOfYear).tz(instant, timeZone)).chronology(
      calendar
    );
    const fields = <const>[
      "year",
      "month",
      "monthCode",
      "day",
      "dayOfWeek",
      "dayOfYear",
      "daysInMonth",
      "hour",
      "minute",
      "calendarId",
      "timeZoneId",
    ];

    expect(fields.map((name) => date[name])).toEqual(fields.map((name) => temporal[name]));
  });
});

describe("Reasons of chronology (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { chronology: addon } = await import("@/addons/chronology/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[
      [factory("nope").chronology("hebrew"), "unreadable"],
      [factory.tz("2024-01-01", "No/Zone").chronology("hebrew"), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("Calendars in text and Temporal values (#736)", () => {
  const factory = olderCore.with(olderChronology);
  const read = (value: string | Temporal.ZonedDateTime) =>
    <yugaType.Yuga<"chronology">>(<object>factory(<string>value));

  it("should write and read back every calendar Temporal has here", () => {
    for (const calendar of Intl.supportedValuesOf("calendar")) {
      let zoned: Temporal.ZonedDateTime;

      try {
        zoned = Temporal.ZonedDateTime.from("2024-05-15T10:00[Asia/Tokyo]").withCalendar(calendar);
      } catch {
        continue;
      }

      const date = read(zoned);
      const text = date.toString();

      expect(text).toBe(zoned.toString());
      expect(date.toTemporal().equals(zoned)).toBe(true);
      expect(read(text).calendarId).toBe(zoned.calendarId);
      expect(read(text).toString()).toBe(text);
    }
  });

  it("should be unknown-calendar for one it doesn't have", () => {
    const date = read("2024-05-15T10:00[UTC][u-ca=nope]");

    expect(date.isValid()).toBe(false);
    expect(Reflect.get(date, "reason")).toBe("unknown-calendar");
  });
});
