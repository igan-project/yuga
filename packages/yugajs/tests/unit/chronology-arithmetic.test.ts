import { setters } from "@/addons/setters/index.js";
// NOTE: The arithmetic calendars of `yugajs/addons/chronology` against Temporal, the
// oracle: every day of three centuries, samples across the whole range of dates, and properties of
// what moves through months and years (add, set, startOf, endOf, diff) anywhere in the range.
import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { dayOfYear } from "@/addons/day-of-year/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { yuga as base } from "@/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";

const yuga = base.with(bounds, dayOfYear, isLeapYear, chronology, diff, setters);

/**
 * The calendars the extension computes, the others are Temporal's (and the Persian years after
 * 1501, Umm al-Qura's 1300 to 1600).
 */
const calendars: base.Chronology[] = [
  "japanese",
  "buddhist",
  "roc",
  "coptic",
  "ethiopic",
  "ethioaa",
  "islamic-civil",
  "islamic-tbla",
  "islamic-umalqura",
  "persian",
  "hebrew",
  "indian",
];

/**
 * The ISO date of days since 1970-01-01 as a Temporal date in a calendar.
 */
const plainOf = (day: number, calendar: base.Chronology) =>
  Temporal.PlainDate.from("1970-01-01").add({ days: day }).withCalendar(calendar);

/**
 * What an instance reads of its date, and Temporal's.
 */
const read = (date: ReturnType<typeof yuga>) => [
  date.year(),
  date.month(),
  date.date(),
  date.daysInMonth(),
  date.monthCode(),
  date.dayOfYear(),
  date.isLeapYear(),
];
const expected = (plain: Temporal.PlainDate) => [
  plain.year,
  plain.month - 1,
  plain.day,
  plain.daysInMonth,
  plain.monthCode,
  plain.dayOfYear,
  plain.inLeapYear,
];

/**
 * Whether the tests run in WebKit, whose Temporal differs from V8's and SpiderMonkey's (the same as
 * the addon, and as Calendrical Calculations) and from itself between macOS and Linux: the leap
 * years and the lengths of the months of the Islamic and Persian years before 1 (AH 1 is in 622),
 * Hebrew years (5805 has 354 days on Linux, 355 in the others), the Persian year 1502, and a date
 * months past the end of the range wraps around rather than being out of it. It counts months one
 * at a time, slowly. There it is the oracle for the years 1 to 9999 of the other calendars only.
 */
const webkit =
  typeof navigator !== "undefined" &&
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome/.test(navigator.userAgent);

/**
 * Whether Temporal's date is the oracle (see `webkit`).
 */
const trusted = ({ year }: { year: number }) => !webkit || (year > 0 && year < 10_000);

/**
 * Any epoch of the range (the ends too), or one between 1900 and 2200.
 */
const anyEpoch = fc.oneof(
  fc.integer({ min: -8.64e15, max: 8.64e15 }),
  fc.integer({ min: Date.UTC(1900, 0, 1), max: Date.UTC(2200, 0, 1) }),
  arb.epoch()
);

/**
 * Epochs between the years -3000 and 5000 (Temporal counts the months of longer spans slowly).
 */
const inner = fc.integer({ min: Date.UTC(-3000, 0, 1), max: Date.UTC(5000, 0, 1) });

const zone = fc.oneof(fc.constant(undefined), arb.zone);

/**
 * An instance of an epoch in a time zone (`undefined` is the system's) and a calendar, and the same
 * moment in Temporal.
 */
const both = (epoch: number, id: string | undefined, calendar: base.Chronology) => {
  const date = (id ? yuga.tz(epoch, id) : yuga(epoch)).chronology(calendar);
  const zoned = Temporal.Instant.fromEpochMilliseconds(epoch)
    .toZonedDateTimeISO(id ?? Temporal.Now.timeZoneId())
    .withCalendar(calendar);

  return { date, zoned };
};

/**
 * The epoch milliseconds of a Temporal computation, `NaN` when it throws (out of range).
 */
const attempt = (run: () => number) => {
  try {
    return run();
  } catch {
    return NaN;
  }
};

// NOTE: WebKit's Hebrew calendar isn't the oracle (see `webkit`), and its Umm al-Qura counts the
// years from 1 for every date (50 ms a date on Linux, see the test of its civil years below).
describe.each(
  calendars.filter(
    (calendar) => !webkit || (calendar !== "hebrew" && calendar !== "islamic-umalqura")
  )
)("%s", (calendar) => {
  it("should read Temporal's date every day from 1800 to 2200", () => {
    const from = Date.UTC(1800, 0, 1) / 864e5;
    const to = Date.UTC(2200, 0, 1) / 864e5;
    const mismatches: [string, ReturnType<typeof read>, ReturnType<typeof expected>][] = [];
    let plain = plainOf(from, calendar);

    const factory = yuga.chronology(calendar);

    // NOTE: Every 5th day under mutation testing (`MUTATION`, see `vitest.mutation.config.ts`):
    // instrumented, the whole sweep of a calendar takes over 15 s, 5 days still cover every month
    // length, leap rule and era boundary the 400 years reach, and each mutant has its shot at one.
    const step = import.meta.env["MUTATION"] ? 5 : 1;

    for (let day = from; day < to; day += step, plain = plain.add({ days: step })) {
      const date = factory.utc(day * 864e5);

      if (read(date).join() !== expected(plain).join())
        mismatches.push([plain.toString(), read(date), expected(plain)]);
    }

    expect(mismatches).toEqual([]);
  });

  it("should read Temporal's date across the range of dates", () => {
    const mismatches: [string, ReturnType<typeof read>, ReturnType<typeof expected>][] = [];
    const factory = yuga.chronology(calendar);

    for (let day = -1e8; day <= 1e8; day += 2477) {
      const date = factory.utc(day * 864e5);
      const plain = plainOf(day, calendar);

      if (trusted(plain) && read(date).join() !== expected(plain).join())
        mismatches.push([plain.toString(), read(date), expected(plain)]);
    }

    expect(mismatches).toEqual([]);

    // NOTE: The first and last dates, and the last instant (its date is the next one in UTC).
    for (const epoch of [-8.64e15, 8.64e15, 8.64e15 - 1]) {
      const plain = plainOf(Math.floor(epoch / 864e5), calendar);

      expect(read(factory.utc(epoch))).toEqual(
        trusted(plain) ? expected(plain) : read(factory.utc(epoch))
      );
    }
  });

  it("should write the ISO date of every first and last day of a month back", () => {
    // NOTE: Through `set` (`fromWall`), 300 years around 2000 and a few far ones.
    for (const isoYear of [-271_000, -3000, 1, 1900, 2000, 2100, 2124, 2200, 3000, 275_000]) {
      const start = Temporal.PlainDate.from({ year: isoYear, month: 6, day: 1 }).withCalendar(
        calendar
      );

      for (let year = start.year - 2; year <= start.year + 2; year++) {
        const first = Temporal.PlainDate.from({ calendar, year, month: 1, day: 1 });

        for (let month = 1; month <= first.monthsInYear; month++) {
          const plain = first.with({ month });

          for (const day of [1, plain.daysInMonth]) {
            const iso = plain.with({ day }).withCalendar("iso8601");
            const date = yuga
              .utc(Date.UTC(2000, 0, 1))
              .chronology(calendar)
              .set("year", year)
              .set("month", month - 1)
              .set("date", day);

            expect([calendar, year, month, day, +date]).toEqual([
              calendar,
              year,
              month,
              day,
              iso.toZonedDateTime("UTC").epochMilliseconds,
            ]);
          }
        }
      }
    }
  });

  test.prop([anyEpoch, zone, fc.integer({ min: -40, max: 40 }), arb.unit(["y", "M", "q"])], {
    numRuns: 300,
  })("should add years, quarters and months, clamped the same", (epoch, id, amount, unit) => {
    const { date, zoned } = both(epoch, id, calendar);

    fc.pre(trusted(zoned));
    const duration =
      unit === "y" ? { years: amount } : { months: unit === "q" ? 3 * amount : amount };

    expect(+date.add(amount, unit)).toBe(attempt(() => zoned.add(duration).epochMilliseconds));
  });

  test.prop(
    [
      anyEpoch,
      zone,
      fc.oneof(fc.integer({ min: -30, max: 30 }), fc.integer()),
      arb.unit(["year", "month", "date"]),
    ],
    {
      numRuns: 300,
      // NOTE: The earliest date, whose first of the month is out of the range of dates: a date in
      // the month is valid (here by core's arithmetic, far from the end, and by the addon's,
      // at it).
      examples: [
        [-8.64e15, undefined, 115_763, "date"],
        [-8.64e15, undefined, 19, "date"],
      ],
    }
  )("should set the year, month and date, overflowing the same", (epoch, id, value, unit) => {
    const { date, zoned } = both(epoch, id, calendar);

    // NOTE: Far past the range (see `webkit`).
    fc.pre(trusted(zoned) && (!webkit || Math.abs(value) < 100_000));
    const iso = attempt(() => {
      // NOTE: A year and a month are added to the date (clamped, the same as `add`), a date is
      // added to the first of the month (how the addon reads a wall clock), which is the date
      // moved by the difference without the first of the month: it is out of the range of dates at
      // its earliest date.
      const plain = zoned
        .toPlainDate()
        .add(
          unit === "date"
            ? { days: value - zoned.day }
            : unit === "year"
              ? { years: value - zoned.year }
              : { months: value - zoned.month + 1 }
        )
        .withCalendar("iso8601");

      // NOTE: Its own date is the instance, Temporal's `with` throws for the earliest date's wall
      // clock in a zone west of UTC (the day before the range's first day at its end).
      if (plain.equals(zoned.toPlainDate().withCalendar("iso8601"))) return zoned.epochMilliseconds;

      // NOTE: `with` keeps the offset of the instance when it is valid, the same as `set`.
      return zoned
        .withCalendar("iso8601")
        .with({ year: plain.year, month: plain.month, day: plain.day }).epochMilliseconds;
    });

    expect(+date.set(unit, value)).toBe(iso);
  });

  test.prop([anyEpoch, zone, arb.unit(["y", "q", "M", "w", "d"])], { numRuns: 300 })(
    "should start and end the units the same",
    (epoch, id, unit) => {
      const { date, zoned } = both(epoch, id, calendar);

      fc.pre(trusted(zoned));

      const at = (plain: Temporal.PlainDate) =>
        plain.toZonedDateTime(zoned.timeZoneId).epochMilliseconds;
      const plain = zoned.toPlainDate();
      // NOTE: Temporal's days start at their first instant, a bound past the range is invalid (and
      // both are when the first day is out of the range of dates).
      const first = () =>
        unit === "d"
          ? plain
          : unit === "w"
            ? plain.subtract({ days: zoned.dayOfWeek % 7 })
            : plain.with({
                month:
                  unit === "y"
                    ? 1
                    : unit === "q"
                      ? Math.min(10, plain.month - ((plain.month - 1) % 3))
                      : plain.month,
                day: 1,
              });
      const step =
        unit === "d"
          ? { days: 1 }
          : unit === "w"
            ? { weeks: 1 }
            : unit === "y"
              ? { years: 1 }
              : { months: unit === "q" ? 3 : 1 };

      // NOTE: Months 10 and later are the fourth quarter, which ends with the year.
      const next = () =>
        unit === "q" && plain.month >= 10
          ? plain.with({ month: 1, day: 1 }).add({ years: 1 })
          : first().add(step);

      expect([+date.startOf(unit), +date.endOf(unit)]).toEqual([
        attempt(() => at(first())),
        attempt(() => at(next()) - 1),
      ]);
    }
  );

  // NOTE: WebKit's Temporal counts months one at a time (seconds for thousands of years).
  test.prop([inner, inner], { numRuns: webkit ? 20 : 300 })(
    "should count the months between the year months",
    (a, b) => {
      const first = both(a, "UTC", calendar);
      const second = both(b, "UTC", calendar);
      const months = first.zoned
        .toPlainDate()
        .toPlainYearMonth()
        .until(second.zoned.toPlainDate().toPlainYearMonth(), { largestUnit: "month" }).months;
      // NOTE: The whole months of `diff`, from the first of a month to another.
      const from = first.date.startOf("month");
      const to = second.date.startOf("month");

      fc.pre(from.isValid() && to.isValid() && trusted(first.zoned) && trusted(second.zoned));
      expect(to.diff(from, "month")).toBe(months);
    }
  );
});

/**
 * The date of days since 1970-01-01 in a calendar.
 */
const dateIn = (day: number, calendar: base.Chronology) =>
  yuga
    .utc(day * 864e5)
    .chronology(calendar)
    .format("YYYY-MM-DD");

describe("islamic-umalqura", () => {
  it("should have civil years outside its table (1300 to 1600)", () => {
    const mismatches: [number, string, string][] = [];
    // NOTE: Every day of the years next to the table, and a day every 997 across the range.
    const days = [
      ...Array.from({ length: 1500 }, (_, i) => Date.UTC(1881, 0, 1) / 864e5 + i),
      ...Array.from({ length: 1500 }, (_, i) => Date.UTC(2174, 0, 1) / 864e5 + i),
    ];

    for (let day = -1e8; day <= 1e8; day += 997_331) days.push(day);

    for (const day of days) {
      const year = yuga
        .utc(day * 864e5)
        .chronology("islamic-civil")
        .year();

      if (year < 1300 || year > 1601) {
        const [umalqura, years] = [dateIn(day, "islamic-umalqura"), dateIn(day, "islamic-civil")];

        if (umalqura !== years) mismatches.push([day, umalqura, years]);
      }
    }

    expect(mismatches).toEqual([]);
  });
});

/**
 * An instant in UTC in the Hebrew calendar.
 */
const hebrew = (text: string) => yuga.utc(text).chronology("hebrew");

/**
 * The month of an instant as `Intl` writes it in its own formatter (the name of a month alone has
 * what follows it, Japanese's "5月", not what comes before it).
 */
const intl = (
  epoch: number,
  locale: string,
  calendar: base.Chronology,
  style: "long" | "short",
  day: boolean
) => {
  const parts = new Intl.DateTimeFormat(locale, {
    calendar,
    // NOTE: The instance's time zone, the system's.
    timeZone: Temporal.Now.timeZoneId(),
    month: style,
    day: day ? "numeric" : undefined,
  }).formatToParts(epoch);
  const from = parts.findIndex((part) => part.type === "month");

  return parts
    .filter((_, at) => at === from || (!day && at > from))
    .map((part) => part.value)
    .join("");
};

describe("Hebrew leap years", () => {
  it("should keep the month code adding years, Adar I is Adar in a common year", () => {
    // NOTE: 5784 is a leap year (Adar I is its 6th month), 5785 isn't, 5787 is.
    const adarI = hebrew("2024-02-20");
    const adarII = hebrew("2024-03-20");
    const nisan = hebrew("2024-04-20");

    expect([adarI.monthCode(), adarII.monthCode(), nisan.monthCode()]).toEqual([
      "M05L",
      "M06",
      "M07",
    ]);
    expect([adarI.month(), adarII.month(), nisan.month()]).toEqual([5, 6, 7]);
    expect(adarI.add(1, "year").monthCode()).toBe("M06");
    expect(adarII.add(1, "year").monthCode()).toBe("M06");
    expect(nisan.add(1, "year").monthCode()).toBe("M07");
    expect(adarI.add(3, "year").monthCode()).toBe("M05L");
    expect(hebrew("2025-03-20").add(2, "year").monthCode()).toBe("M06");
    expect(hebrew("2025-03-20").add(2, "year").month()).toBe(6);
  });

  it("should land a Shevat date in Adar of a leap year, not Adar I", () => {
    expect(yuga.utc("2023-02-01").chronology("hebrew").add(1, "year").monthCode()).toBe("M05");
  });

  it("should count 235 months in 19 years", () => {
    // NOTE: Tishrei 5784, adding years keeps the month (M01).
    const start = yuga.utc("2023-09-20").chronology("hebrew");

    for (let years = 0; years < 40; years++)
      expect(start.add(years, "year").diff(start, "month")).toBe(
        Math.floor((235 * (5784 + years) - 234) / 19) - Math.floor((235 * 5784 - 234) / 19)
      );
  });
});

describe("Persian years after 1501", () => {
  // NOTE: WebKit's 1502 follows the rule (see `webkit`), the extension asks its Temporal too.
  it.skipIf(webkit)("should be Temporal's, which corrects the 33-year rule", () => {
    // NOTE: 1502 has 365 days in Temporal, the rule gives it 366.
    const last = yuga.utc("2124-03-19").chronology("persian");

    expect([last.year(), last.month(), last.date(), last.daysInMonth()]).toEqual([
      1502, 11, 29, 29,
    ]);
    expect(last.add(1, "day").format("YYYY-MM-DD")).toBe("1503-01-01");
    expect(last.startOf("year").add(1, "year").format("YYYY-MM-DD")).toBe("1503-01-01");
    expect(+last.subtract(1, "year").endOf("year")).toBe(Date.UTC(2123, 2, 21) - 1);
  });

  it("should end the last month of 1501 where Temporal's 1502 starts", () => {
    // NOTE: The month's end is its first day and its length, the rules' last year included.
    const esfand = yuga.utc("2123-03-10").chronology("persian");
    const first = Temporal.PlainDate.from({ calendar: "persian", year: 1501, month: 12, day: 1 });

    expect([esfand.year(), esfand.month()]).toEqual([1501, 11]);
    expect(+esfand.startOf("month")).toBe(first.toZonedDateTime("UTC").epochMilliseconds);
    expect(+esfand.endOf("month")).toBe(Date.UTC(2123, 2, 21) - 1);
    expect(esfand.daysInMonth()).toBe(first.daysInMonth);
  });
});

describe("yuga.$", () => {
  it("should read the ISO wall clock of an instance in any calendar", () => {
    const iso = yuga.utc("2024-03-10T12:34:56.789");

    expect(yuga.$.isoWallOf(iso)).toEqual([2024, 2, 10, 12, 34, 56, 789]);
    expect(yuga.$.isoWallOf(iso.chronology("persian"))).toEqual([2024, 2, 10, 12, 34, 56, 789]);
    expect(yuga.$.isoWallOf(iso.chronology("hebrew"))).toEqual([2024, 2, 10, 12, 34, 56, 789]);
    expect(yuga.$.isoWallOf(yuga(null))).toEqual([NaN, NaN, NaN, NaN, NaN, NaN, NaN]);
  });

  it("should count the days of an overflowing ISO month", () => {
    expect(
      [
        [2024, 1],
        [2023, 13],
        [2023, 1],
        [1900, 1],
        [2000, 1],
        [0, 1],
        [-1, 1],
        [-4, 1],
        [2024, -1],
        [2024, 3],
      ].map(([year, month]) => yuga.$.daysInMonth(year!, month!))
    ).toEqual([29, 29, 28, 28, 29, 29, 28, 29, 31, 30]);
  });
});

describe("Month names", () => {
  test.prop(
    [
      fc.oneof(
        fc.integer({ min: Date.UTC(1583, 0, 1), max: Date.UTC(2500, 0, 1) }),
        fc.integer({ min: -8.64e15, max: 8.64e15 })
      ),
      fc.constantFrom(...calendars),
      fc.constantFrom("en", "fa", "he", "ar", "ja", "dz", "am", "hi", "zh", "th", "ru"),
    ],
    { numRuns: 400 }
  )("should be Intl's names of the instance's month", (epoch, calendar, locale) => {
    const date = yuga(epoch).locale(locale).chronology(calendar);

    // NOTE: The tokens of a date (`D MMMM`) have the name of a date, `D` is the calendar's date.
    for (const [token, style, day] of [
      ["MMMM", "long", false],
      ["MMM", "short", false],
      ["[|]MMMM", "long", true],
      ["[|]MMM", "short", true],
    ] as const)
      expect(date.format(day ? `D${token}` : token)).toBe(
        (day ? `${date.date()}|` : "") + intl(epoch, date.locale(), calendar, style, day)
      );
  });

  it("should name the 13th month of the Coptic and Ethiopic years", () => {
    for (const calendar of <const>["coptic", "ethiopic", "ethioaa"]) {
      const epoch = Date.UTC(2023, 8, 7);

      expect(yuga.utc(epoch).chronology(calendar).format("MMMM")).toBe(
        intl(epoch, "en", calendar, "long", false)
      );
    }
  });

  it("should name Adar I, Adar II and Adar", () => {
    expect(
      [hebrew("2024-02-20"), hebrew("2024-03-20"), hebrew("2025-03-20")].map((date) =>
        date.format("MMMM")
      )
    ).toEqual(["Adar I", "Adar II", "Adar"]);
  });

  // NOTE: In every engine, WebKit's too (see `webkit`): the middle of a month is the same month
  // where its calendar is a day off (its Hebrew years on Linux, 5805 has 354 days there).
  it("should name the middle of every Hebrew month of 5780 to 5810 as Intl does", () => {
    const mismatches: [string, number, number, string, string][] = [];
    let count = 0;

    for (const locale of ["en", "he"]) {
      const names = new Intl.DateTimeFormat(`${locale}-u-ca-hebrew`, {
        month: "long",
        timeZone: "UTC",
      });

      for (let year = 5780; year <= 5810; year++) {
        const first = yuga
          .utc(Date.UTC(2000, 0, 1))
          .locale(locale)
          .chronology("hebrew")
          .set("year", year);

        for (let month = 0; month < (first.isLeapYear() ? 13 : 12); month++) {
          const date = first.set("month", month).set("date", 15);

          count++;
          if (date.format("MMMM") !== names.format(+date))
            mismatches.push([locale, year, month, date.format("MMMM"), names.format(+date)]);
        }
      }
    }

    expect([count, mismatches]).toEqual([2 * (31 * 12 + 11), []]);
  });
});
