// NOTE: Extensions that meet: two of the same name, and the ones that read the date of an instance
// in another calendar (`yugajs/extension/calendar-systems`). Each extension is installed by calling
// its function (`yuga.extend` installs once), in every order: none depends on the order.
import { buddhistEra } from "@/extension/buddhist-era/index.js";
import { businessDays } from "@/extension/business-days/index.js";
import { calendarSystems } from "@/extension/calendar-systems/index.js";
import { calendar } from "@/extension/calendar/index.js";
import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { isToday } from "@/extension/is-today/index.js";
import { objectSupport } from "@/extension/object-support/index.js";
import { relativeTime } from "@/extension/relative-time/index.js";
import { weeks } from "@/extension/weeks/index.js";
import { Yuga, yuga } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Installs extensions in order, each by calling it.
 */
const install = (...extensions: yuga.Extension<undefined>[]): void => {
  for (const extension of extensions) extension(undefined, Yuga, yuga);
};

/**
 * Removes what `dayOfYear`, `isLeapYear` and their hooks added, so the next install starts over.
 */
const uninstall = (): void => {
  const prototype = <Partial<yuga.Yuga>>Yuga.prototype;

  delete prototype.dayOfYear;
  delete prototype.isLeapYear;
  delete yuga.$.calendar.dayOfYear;
  delete yuga.$.calendar.inLeapYear;
};

// NOTE: WebKit's Hebrew calendar isn't the oracle (see `calendar-arithmetic.test.ts`).
const webkit =
  typeof navigator !== "undefined" &&
  /AppleWebKit/.test(navigator.userAgent) &&
  !/Chrome/.test(navigator.userAgent);

/**
 * The arithmetic calendars of the extension, and two of Temporal's.
 */
const calendars = [
  "japanese",
  "buddhist",
  "roc",
  "coptic",
  "ethiopic",
  "ethioaa",
  "islamic-civil",
  "islamic-tbla",
  "persian",
  "indian",
  ...(webkit ? [] : ["hebrew"]),
  "chinese",
  "islamic-umalqura",
];

afterEach(() => {
  vi.useRealTimers();
  // NOTE: The calendar first: a locale without one keeps the global calendar. Only once the
  // calendar-systems extension is installed.
  yuga.calendar?.("iso8601");
  yuga.locale("en");
});

describe("calendar and calendar-systems", () => {
  for (const [name, order] of [
    ["calendar first", [calendar, calendarSystems]],
    ["calendar-systems first", [calendarSystems, calendar]],
  ] as const) {
    it(`should each keep its own methods, ${name}`, () => {
      install(...order);

      const date = yuga.utc("2024-05-15T10:20");
      const reference = yuga.utc("2024-05-14T08:00");

      expect(date.calendar(reference)).toBe("Tomorrow at 10:20 AM");
      expect(date.calendar(yuga.utc("2024-06-30"))).toBe("05/15/2024");
      expect(date.withCalendar("buddhist").year()).toBe(2567);
      expect(date.withCalendar("buddhist").calendarId()).toBe("buddhist");
      expect(date.calendarId()).toBe("iso8601");
      expect(yuga.calendar()).toBe("iso8601");
      // NOTE: The calendar words count the ISO days, whatever the calendar of either instance, and
      // `en` in another calendar keeps Day.js's English.
      expect(date.withCalendar("hebrew").calendar(reference)).toBe("Tomorrow at 10:20 AM");
      expect(date.calendar(reference.withCalendar("persian"))).toBe("Tomorrow at 10:20 AM");
    });
  }
});

describe("dayOfYear and isLeapYear in another calendar", () => {
  // NOTE: The days around every New Year of a few years, in every calendar.
  const instants: number[] = [];

  for (let day = Date.UTC(2019, 0, 1); day < Date.UTC(2031, 0, 1); day += 9 * 864e5) {
    instants.push(day + 12 * 36e5);
  }

  for (const [name, order] of [
    ["calendar-systems first", [calendarSystems, dayOfYear, isLeapYear]],
    ["calendar-systems last", [dayOfYear, isLeapYear, calendarSystems]],
    ["calendar-systems between", [dayOfYear, calendarSystems, isLeapYear]],
  ] as const) {
    it(`should be the calendar's, ${name}`, () => {
      uninstall();
      install(...order);

      for (const id of calendars) {
        for (const instant of instants) {
          const date = yuga.utc(instant).withCalendar(id);
          const plain = Temporal.Instant.fromEpochMilliseconds(instant)
            .toZonedDateTimeISO("UTC")
            .toPlainDate()
            .withCalendar(id);

          expect([id, instant, date.dayOfYear(), date.isLeapYear()]).toEqual([
            id,
            instant,
            plain.dayOfYear,
            plain.inLeapYear,
          ]);
        }
      }

      // NOTE: The ISO calendar is the extensions' own, and invalid stays invalid.
      expect(yuga.utc("2024-12-31").dayOfYear()).toBe(366);
      expect(yuga.utc("2024-12-31").isLeapYear()).toBe(true);
      expect(yuga(null).withCalendar("buddhist").dayOfYear()).toBeNaN();
      expect(yuga(null).withCalendar("buddhist").isLeapYear()).toBe(false);
      expect(yuga(null).withCalendar("chinese").isLeapYear()).toBe(false);
    });
  }

  it("should set the day of the year in the calendar, installed in any order", () => {
    uninstall();
    install(calendarSystems, dayOfYear, isLeapYear);

    // NOTE: The Buddhist year 2567 is the leap year 2024, the 1st of Farvardin 1403 is 2024-03-20.
    expect(yuga.utc("2024-05-15").withCalendar("buddhist").isLeapYear()).toBe(true);
    expect(yuga.utc("2024-03-20").withCalendar("persian").dayOfYear()).toBe(1);
    expect(yuga.utc("2024-03-20").withCalendar("persian").dayOfYear(40).format("YYYY-MM-DD")).toBe(
      "1403-02-09"
    );
  });
});

describe("business days and today in another calendar", () => {
  it("should read the ISO date of a Hebrew or Persian instance", () => {
    install(calendarSystems, isToday);
    yuga.extend(businessDays);

    // NOTE: Monday 2025-05-12 to Sunday 2025-05-18, a week of `en`'s Saturday and Sunday weekend.
    for (let day = 12; day <= 18; day += 1) {
      const date = yuga.utc(`2025-05-${day}T10:00`);

      for (const id of ["hebrew", "persian", "islamic-umalqura"]) {
        const other = date.withCalendar(id);

        expect([id, day, other.isBusinessDay()]).toEqual([id, day, date.isBusinessDay()]);
        expect([id, day, other.businessAdd(3).valueOf()]).toEqual([
          id,
          day,
          date.businessAdd(3).valueOf(),
        ]);
        expect([id, day, other.businessDiff(date.add(9, "day"))]).toEqual([
          id,
          day,
          date.businessDiff(date.add(9, "day")),
        ]);
      }
    }

    expect(yuga.utc("2025-05-12").withCalendar("hebrew").isBusinessDay()).toBe(true);
    expect(yuga.utc("2025-05-17").withCalendar("persian").isBusinessDay()).toBe(false);
  });

  it("should know today, tomorrow and yesterday of a Hebrew or Persian instance", () => {
    install(calendarSystems, isToday);
    vi.useFakeTimers({ now: new Date("2024-05-15T12:00:00Z") });

    for (const id of ["hebrew", "persian"]) {
      const today = yuga.utc().withCalendar(id);

      expect([id, today.isToday(), today.isTomorrow(), today.isYesterday()]).toEqual([
        id,
        true,
        false,
        false,
      ]);
      expect([
        id,
        today.add(1, "day").isTomorrow(),
        today.subtract(1, "day").isYesterday(),
      ]).toEqual([id, true, true]);
      expect(today.add(2, "day").isTomorrow()).toBe(false);
    }

    // NOTE: The global calendar is another one, "now" is built in it.
    yuga.calendar("persian");

    expect(yuga.utc().isToday()).toBe(true);
    expect(yuga.utc().add(1, "day").withCalendar("hebrew").isTomorrow()).toBe(true);
  });
});

describe("other extensions in another calendar", () => {
  it("should fill the missing parts of an object with today's ISO date", () => {
    install(calendarSystems, objectSupport);
    vi.useFakeTimers({ now: new Date("2024-05-15T12:00:00Z") });
    // NOTE: Now is 1403-02-26 in the Persian calendar, the object's values are ISO's.
    yuga.calendar("persian");

    expect(yuga.$.isoWallOf(yuga.utc({ month: 3, date: 1 })).slice(0, 3)).toEqual([2024, 3, 1]);
    expect(yuga.$.isoWallOf(yuga.utc({ hour: 10 })).slice(0, 4)).toEqual([2024, 4, 15, 10]);
    // NOTE: Day.js's quirk, a date without a month is in January.
    expect(yuga.$.isoWallOf(yuga.utc({ date: 20 })).slice(0, 3)).toEqual([2024, 0, 20]);
  });

  it("should write the Buddhist Era of the ISO year", () => {
    install(calendarSystems, buddhistEra);

    for (const id of ["iso8601", "buddhist", "persian", "hebrew"]) {
      expect([id, yuga.utc("2024-05-15").withCalendar(id).format("BBBB BB")]).toEqual([
        id,
        "2567 67",
      ]);
    }
  });

  it("should parse a week of a year in the calendar's year", () => {
    install(customParseFormat, weeks, calendarSystems);

    // NOTE: The week is the locale's week of the ISO date, the year the calendar's: week 10 from the
    // 1st of Farvardin 1403 (2024-03-20, a Wednesday) is the Wednesday of week 10 of 2024.
    for (const [text, iso] of [
      ["1403 10", "2024-03-06"],
      ["1403 1", "2024-01-03"],
      ["1403 52", "2024-12-25"],
      ["1402 30", "2023-07-25"],
    ]) {
      const date = yuga(text!, { format: "YYYY w", calendar: "persian", zone: "UTC" });

      expect([text, date.format("w"), date.toISOString().slice(0, 10)]).toEqual([
        text,
        text!.split(" ")[1],
        iso,
      ]);
    }
  });

  it("should keep Day.js's English for en in another calendar", () => {
    install(calendarSystems, relativeTime);

    const date = yuga.utc("2024-05-15T10:20");
    const other = yuga.utc("2024-05-15T10:20:30");

    for (const id of ["hebrew", "persian", "islamic-civil"]) {
      expect([id, date.withCalendar(id).locale(), date.withCalendar(id).from(other)]).toEqual([
        id,
        `en-u-ca-${id}`,
        "a few seconds ago",
      ]);
    }
  });
});
