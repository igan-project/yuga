import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { periods } from "@/addons/periods/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { yuga as base } from "@/index.js";
import { weekYear as weekYearOf } from "@/shared/week-year.js";
import dayjs from "dayjs";
import ar from "dayjs/locale/ar.js";
import de from "dayjs/locale/de.js";
import enGb from "dayjs/locale/en-gb.js";
import fr from "dayjs/locale/fr.js";
import he from "dayjs/locale/he.js";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import isLeapYear from "dayjs/plugin/isLeapYear.js";
import isoWeek from "dayjs/plugin/isoWeek.js";
import isoWeeksInYear from "dayjs/plugin/isoWeeksInYear.js";
import weekOfYear from "dayjs/plugin/weekOfYear.js";
import weekYear from "dayjs/plugin/weekYear.js";
import weekday from "dayjs/plugin/weekday.js";
import moment from "moment";
import "moment/locale/ar.js";
import "moment/locale/de.js";
import "moment/locale/en-gb.js";
import "moment/locale/fr.js";
import "moment/locale/he.js";
import "moment/locale/ja.js";
import { describe, expect, it } from "vitest";
import { isNode, useSystemZone } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");
dayjs.extend(customParseFormatPlugin);
dayjs.extend(isLeapYear);
dayjs.extend(isoWeek);
dayjs.extend(isoWeeksInYear);
dayjs.extend(weekOfYear);
dayjs.extend(weekYear);
dayjs.extend(weekday);
// NOTE: `weeks` first, `custom-parse-format` second (`custom-parse-format.test.ts` has the other order).
const yuga = valid(base.with(weeks, customParseFormat, chronology, bounds));

/**
 * Compares the week extension against Day.js's `weekday`, `isoWeek`, `weekYear` and
 * `isoWeeksInYear` addons, over every day around New Year. The locales cover every `weekStart`
 * (Sunday `en` and `he`, Monday `en-gb`, `de` and `fr`, Saturday `ar`) and both `yearStart`s. `TZ`
 * is pinned to "America/New_York" (see `vitest.config.ts`).
 */

// NOTE: Importing a Day.js locale registers it by its name.
void [ar, de, enGb, fr, he];

const locales = ["en", "en-gb", "de", "fr", "ar", "he"];
// NOTE: Years starting and ending on every day of the week (2026 has 53 ISO weeks, 2020 and 2015
// too), leap years among them, a century year and 2000.
const years = [1999, 2000, 2004, 2015, 2020, 2021, 2024, 2025, 2026, 2027, 2032, 2100];

const days: string[] = [];

for (const year of years) {
  for (let date = 1; date <= 31; date += 1) {
    const pad = String(date).padStart(2, "0");

    days.push(`${year - 1}-12-${pad}`, `${year}-01-${pad}`);
  }
}

describe("weeks addon", () => {
  it("should match Day.js's getters every day around New Year in every locale", () => {
    for (const name of locales) {
      for (const day of days) {
        // NOTE: Not 23:59:59.999, Day.js's `week()` is 0 in the last millisecond of the day before
        // the first week (`1999-01-03` in `en-gb`) and its `weekYear` reads the previous year as
        // the new one.
        for (const time of ["00:00", "12:00", "23:59:59"]) {
          const actual = yuga(`${day} ${time}`).locale(name);
          const expected = dayjs(`${day} ${time}`).locale(name);

          // NOTE: One comparison per instance, the failure shows which instance and getter.
          expect({
            name,
            day,
            time,
            values: [
              actual.localeDayOfWeek - 1,
              actual.dayOfWeek,
              actual.weekOfYear,
              actual.yearOfWeek,
              actual.localeWeekYear,
              actual.weeksInYear,
            ],
          }).toEqual({
            name,
            day,
            time,
            values: [
              expected.weekday(),
              expected.isoWeekday(),
              expected.isoWeek(),
              expected.isoWeekYear(),
              expected.weekYear(),
              // NOTE: Of the week's year (as `yearOfWeek`), Day.js counts the calendar year's.
              dayjs(`${expected.isoWeekYear()}-06-01`).isoWeeksInYear(),
            ],
          });
        }
      }
    }
  });

  it("should match Day.js's setters", () => {
    for (const name of locales) {
      for (const day of days.filter((_, index) => index % 3 === 0)) {
        const actual = yuga(`${day} 10:20`).locale(name);
        const expected = dayjs(`${day} 10:20`).locale(name);

        // NOTE: Within the week, a value past it is the last day (as Temporal's `with` clamps).
        for (const value of [1, 3, 6, 7]) {
          expect([+actual.set("localeDayOfWeek", value), +actual.set("dayOfWeek", value)]).toEqual([
            +expected.weekday(value - 1),
            +expected.isoWeekday(value),
          ]);
        }

        for (const value of [1, 9, 30, 52]) {
          expect(+actual.set("weekOfYear", value)).toBe(+expected.isoWeek(value));
        }
      }
    }
  });

  it("should keep the time and the locale, and not change the instance", () => {
    const instance = yuga("2024-12-30 10:20:30.040").locale("en-gb");
    const moved = instance.set("localeDayOfWeek", 7);

    expect(moved.format("YYYY-MM-DD HH:mm:ss.SSS")).toBe("2025-01-05 10:20:30.040");
    expect(moved.localeName).toBe("en-gb");
    expect(instance.format("YYYY-MM-DD")).toBe("2024-12-30");
  });

  it("should move by calendar days across DST", () => {
    // NOTE: DST in New York starts on 2024-03-10.
    expect(yuga("2024-03-09 12:00").set("dayOfWeek", 7).format("YYYY-MM-DD HH:mm")).toBe(
      "2024-03-10 12:00"
    );
    expect(+yuga("2024-03-09 12:00").set("dayOfWeek", 7)).toBe(
      Temporal.PlainDateTime.from("2024-03-09T12:00")
        .add({ days: 1 })
        .toZonedDateTime(Temporal.Now.timeZoneId()).epochMilliseconds
    );
  });

  it("should know the New Year edge cases", () => {
    expect(yuga("2024-12-30").yearOfWeek).toBe(2025);
    expect(yuga("2024-12-30").weekOfYear).toBe(1);
    expect(yuga("2021-01-03").yearOfWeek).toBe(2020);
    expect(yuga("2026-12-31").weeksInYear).toBe(53);
    expect(yuga("2025-06-01").weeksInYear).toBe(52);
  });

  it("should be invalid for an invalid instance", () => {
    const invalid = yuga("nope");

    expect(invalid.localeDayOfWeek).toBeNaN();
    expect(invalid.dayOfWeek).toBeNaN();
    expect(invalid.yearOfWeek).toBeNaN();
    expect(invalid.localeWeekYear).toBeNaN();
    expect(invalid.set("localeDayOfWeek", 1).isValid()).toBe(false);
    expect(invalid.set("weekOfYear", 1).isValid()).toBe(false);
  });

  it("should compute the week year from explicit week fields", () => {
    // NOTE: December 29th 2024 is a Sunday: the last week of 2024 for Monday weeks, and the first
    // week of 2025 for Sunday weeks that need 1 day (they contain January 1st).
    expect(weekYearOf(yuga("2024-12-29"), 1, 4)).toBe(2024);
    expect(weekYearOf(yuga("2024-12-29"), 0, 1)).toBe(2025);
  });
});

/**
 * The week format tokens and `w` / `ww` parsing, compared against Moment.js and Day.js's
 * `customParseFormat` and `weekOfYear` addons.
 */
describe("weeks addon tokens", () => {
  // NOTE: `w` is the locale week (Moment.js's `w`), `W` the ISO week (the same as `week()`).
  it("should format the locale week and the ISO week of 2021-01-03 the same as Moment.js", () => {
    expect(yuga("2021-01-03").format("w ww W WW")).toBe("2 02 53 53");
    expect(moment("2021-01-03").format("w ww W WW")).toBe("2 02 53 53");
  });

  /**
   * Every day from December 20th to January 10th of 2015 to 2030, and the middle of each month.
   */
  const weekDates: string[] = [];

  for (let year = 2015; year <= 2030; year += 1) {
    for (let day = -12; day <= 10; day += 1) {
      weekDates.push(
        Temporal.PlainDate.from({ year, month: 1, day: 1 }).add({ days: day }).toString()
      );
    }
    for (let month = 1; month <= 12; month += 1) {
      weekDates.push(`${year}-${String(month).padStart(2, "0")}-15`);
    }
  }

  it("should format w, ww, W and WW the same as Moment.js around every new year", () => {
    for (const date of weekDates) {
      expect(yuga(date).format("w ww W WW")).toBe(moment(date).format("w ww W WW"));
      expect(yuga(date).weekOfYear).toBe(moment(date).isoWeek());
    }
  });

  it.each(["en-gb", "fr", "de", "ar", "he", "ja"])(
    "should format the locale week of %s the same as Moment.js",
    (name) => {
      for (const date of weekDates) {
        expect(yuga(date).locale(name).format("w")).toBe(String(moment(date).locale(name).week()));
      }
    }
  );

  it("should format the week of the years 0-99 the same as Moment.js", () => {
    for (const date of ["0050-01-01", "0004-12-31", "0001-01-01", "0099-12-28"]) {
      expect(yuga(date).format("w W")).toBe(moment(date).format("w W"));
    }
  });

  it("should keep the tokens in brackets as literal text", () => {
    expect(yuga("2021-01-03").format("[w ww W WW] w")).toBe("w ww W WW 2");
  });

  it("should parse the week of the year (w, ww) the same as Day.js", () => {
    for (const [value, format] of [
      ["2024 20", "YYYY w"],
      ["2024 05", "YYYY ww"],
      ["2024 1", "YYYY w"],
      ["2024 52", "YYYY ww"],
      ["2023 30", "YYYY ww"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(true);
      expect(+yuga(value, format)).toBe(+dayjs(value, format));
    }
  });

  it("should parse the week strictly, in the locale's weeks, with the other tokens", () => {
    // NOTE: From January 1st, the first week of 2024 in both locales.
    expect(yuga("2024 05", "YYYY ww", true).format("YYYY-MM-DD ww")).toBe("2024-01-29 05");
    expect(yuga("2024 5", "YYYY ww", true).isValid()).toBe(false);
    expect(yuga("2024 20", "YYYY w", "en-gb").format("YYYY-MM-DD w")).toBe("2024-05-13 20");
    expect(yuga("2024 20 3:30 pm", "YYYY w h:mm a").format("YYYY-MM-DD HH:mm")).toBe(
      "2024-05-13 15:30"
    );
    expect(+yuga("2024 20 3:30 pm", "YYYY w h:mm a")).toBe(
      +dayjs("2024 20 3:30 pm", "YYYY w h:mm a")
    );
  });

  it("should move to the week in years 0-99, which stay as written", () => {
    const value = yuga("0050 10", "YYYY ww");

    expect(value.year).toBe(50);
    // NOTE: Week 10 of the year 50, Monday weeks (en's weeks start on Sunday).
    expect(value.format("ww")).toBe("10");
    expect(yuga("0050 01", "YYYY ww").format("ww")).toBe("01");
  });
});

/**
 * The locale week and week year of January 3rd 2021 in a locale with these values.
 */
const weekOf = (weekStart: number, yearStart: number): string => {
  const name = `xx-ok-${weekStart}-${yearStart}`;

  yuga.define({ locales: { [name]: { ...yuga.en, name, weekStart, yearStart } } });

  const date = yuga("2021-01-03", { locale: name });

  return `${date.format("w")} ${date.localeWeekYear}`;
};

// NOTE: `%j` prints `NaN`, `Infinity` and `null` the same.
const named = <Value>(values: Value[]) =>
  values.map((value) => [typeof value === "number" ? String(value) : JSON.stringify(value), value]);

describe("out-of-range weekStart and yearStart", () => {
  // NOTE: A week that starts on day 9, or needs 9 days of the year, doesn't exist: the default is
  // Sunday weeks that need 1 day (`en`'s), the same as no value.
  const invalid = [9, -1, 7, 1.5, Number.NaN, "1", null, Infinity, [1]];

  it.each(named(invalid))(
    "should read the weeks of weekStart %s as Sunday's",
    (title, weekStart) => {
      const name = `xx-bad-start-${title}`;

      yuga.define({ locales: { [name]: { ...yuga.en, name, weekStart: <number>weekStart } } });

      const bad = yuga("2024-05-15", { locale: name });
      const expected = yuga("2024-05-15");

      expect(bad.startOf("week").format("YYYY-MM-DD")).toBe("2024-05-12");
      expect(bad.endOf("week").format("YYYY-MM-DD")).toBe("2024-05-18");
      expect(bad.localeDayOfWeek).toBe(expected.localeDayOfWeek);
      expect(bad.format("w ww")).toBe(expected.format("w ww"));
      expect(bad.localeWeekYear).toBe(expected.localeWeekYear);
    }
  );

  it.each(named(invalid.filter((value) => value !== 7)))(
    "should read the weeks of yearStart %s as the ones that need 1 day",
    (title, yearStart) => {
      const name = `xx-bad-year-${title}`;

      yuga.define({ locales: { [name]: { ...yuga.en, name, yearStart: <number>yearStart } } });

      const bad = yuga("2021-01-03", { locale: name });

      expect(bad.format("w")).toBe("2");
      expect(bad.localeWeekYear).toBe(2021);
    }
  );

  it("should keep an integer in range", () => {
    // NOTE: Monday weeks that need 4 days are ISO's, the last week of 2020 (53).
    expect(weekOf(1, 4)).toBe("53 2020");
    expect(weekOf(0, 1)).toBe("2 2021");

    yuga.define({ locales: { "xx-ok-6": { ...yuga.en, name: "xx-ok-6", weekStart: 6 } } });
    expect(yuga("2024-05-15", { locale: "xx-ok-6" }).startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-11"
    );
  });
});

/**
 * Parses in the Persian calendar.
 */
const read = (text: string, format: string) => yuga(text, { format, chronology: "persian" });

describe("week and date in one format", () => {
  it("should be invalid when the date isn't in the week, and the date when it is", () => {
    // NOTE: Sunday January 7th 2024 is in week 2 in `en` (weeks start on Sunday), 5 is the 28th.
    expect(yuga("2024-01-07 05", "YYYY-MM-DD ww").isValid()).toBe(false);
    expect(yuga("2024-01-07 5", "YYYY-MM-DD w").isValid()).toBe(false);
    expect(yuga("2024-01-07 02", "YYYY-MM-DD ww").format("YYYY-MM-DD")).toBe("2024-01-07");
    expect(yuga("2024-01-07 02", "YYYY-MM-DD ww", true).format("YYYY-MM-DD")).toBe("2024-01-07");
    // NOTE: Sunday starts the next week in `en`, Monday in `en-gb`.
    expect(yuga("2024-01-07 02", "YYYY-MM-DD ww", "en-gb").isValid()).toBe(false);
    expect(yuga("2024-01-07 01", "YYYY-MM-DD ww", "en-gb").format("YYYY-MM-DD")).toBe("2024-01-07");
    // NOTE: January 1st 2021 is in the last week of 2020 in `en-gb`.
    expect(yuga("2021-01-01 53", "YYYY-MM-DD ww", "en-gb").format("YYYY-MM-DD")).toBe("2021-01-01");
    expect(yuga("2021-01-01 01", "YYYY-MM-DD ww", "en-gb").isValid()).toBe(false);
  });

  it("should check a date with no year or month, and keep the time", () => {
    const today = yuga();
    const week = today.format("ww");
    const other = String((+week % 52) + 1).padStart(2, "0");

    expect(yuga(`${today.format("D")} ${week}`, "D ww").isValid()).toBe(true);
    expect(yuga(`${today.format("D")} ${other}`, "D ww").isValid()).toBe(false);
    expect(yuga("2024-01-07 02 3:30 pm", "YYYY-MM-DD ww h:mm a").format("YYYY-MM-DD HH:mm")).toBe(
      "2024-01-07 15:30"
    );
  });

  it("should still pick the date from a week with no month or day", () => {
    expect(yuga("2024 05", "YYYY ww").format("YYYY-MM-DD")).toBe("2024-01-29");
  });

  it("should read the first day of the month in the week when there is a month and no day", () => {
    expect(yuga("2024-01 01", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("2024-01-01");
    expect(yuga("2024-01 02", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("2024-01-07");
    expect(yuga("2024-01 05", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("2024-01-28");
    // NOTE: January 1st 2021 is in week 1 in `en` and in week 53 of 2020 in `en-gb`.
    expect(yuga("2021-01 01", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("2021-01-01");
    expect(yuga("2021-01 53", "YYYY-MM ww", "en-gb").format("YYYY-MM-DD")).toBe("2021-01-01");
    expect(yuga("2024-01 06", "YYYY-MM ww").isValid()).toBe(false);
    expect(yuga("2024-01 00", "YYYY-MM ww").isValid()).toBe(false);
    expect(yuga("2024-01 20", "YYYY-MM ww").isValid()).toBe(false);
    // NOTE: February 4th 2024 starts week 6, the month ends in week 9.
    expect(yuga("2024-02 05", "YYYY-MM ww").isValid()).toBe(true);
    expect(yuga("2024-02 10", "YYYY-MM ww").isValid()).toBe(false);
    expect(yuga("2024-Feb 06", "YYYY-MMM ww").format("YYYY-MM-DD")).toBe("2024-02-04");
  });

  it("should check the date and the week in another calendar's dates", () => {
    // NOTE: 17 Dey 1398 is Tuesday January 7th 2020, in week 2.
    expect(read("1398-10-17 02", "YYYY-MM-DD ww").format("YYYY-MM-DD")).toBe("1398-10-17");
    expect(read("1398-10-17 05", "YYYY-MM-DD ww").isValid()).toBe(false);
    // NOTE: Dey 1398 starts on Sunday December 22nd 2019, week 52 of 2019.
    expect(read("1398-10 52", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("1398-10-01");
    expect(read("1398-10 01", "YYYY-MM ww").format("YYYY-MM-DD")).toBe("1398-10-08");
    expect(read("1398-10 08", "YYYY-MM ww").isValid()).toBe(false);
    // NOTE: The last month of the Persian year.
    expect(read("1398-12 12", "YYYY-MM ww").isValid()).toBe(true);
    expect(read("1398-12 40", "YYYY-MM ww").isValid()).toBe(false);
  });
});

// NOTE: Node.js only: the system zone can't be changed in a browser.
describe.runIf(isNode)("The week parsed in a system time zone ahead of UTC", () => {
  it("should be the week of the date as written, whatever the zone's offset", () => {
    // NOTE: A Sunday and a Monday, en's weeks start on Sunday: 2024-01-07 is in week 2.
    for (const zone of ["UTC", "Asia/Tokyo", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      useSystemZone(zone);

      expect(yuga("2024-01-07 02", "YYYY-MM-DD ww").format("YYYY-MM-DD ww")).toBe("2024-01-07 02");
      expect(yuga("2024-01-08 02", "YYYY-MM-DD ww").format("YYYY-MM-DD ww")).toBe("2024-01-08 02");
      expect(yuga("2024-01-14 03", "YYYY-MM-DD ww").format("YYYY-MM-DD ww")).toBe("2024-01-14 03");
    }
  });

  it("should be the same in another calendar", () => {
    // NOTE: 1402-10-17 in the Persian calendar is 2024-01-07.
    for (const zone of ["UTC", "Asia/Tokyo"]) {
      useSystemZone(zone);

      for (const [text, expected] of [
        ["1402-10-17 02", "2024-01-07 02"],
        ["1402-10-18 02", "2024-01-08 02"],
        ["1402-10-24 03", "2024-01-14 03"],
      ] as const) {
        const parsed = yuga(text, { format: "YYYY-MM-DD ww", chronology: "persian" });

        expect(parsed.chronology("iso8601").format("YYYY-MM-DD ww")).toBe(expected);
      }
    }
  });
});

describe("week() of the weeks addon", () => {
  // NOTE: 2024-05-15 is a Wednesday in ISO week 20.
  const wednesday = yuga(new Date(2024, 4, 15, 10, 20, 30, 40));

  it("should set the week while keeping the weekday", () => {
    const next = wednesday.set("weekOfYear", 22);

    expect(next.weekOfYear).toBe(22);
    expect(next.dayOfWeek).toBe(3);
    expect(next.day).toBe(29);
  });

  it("should read the week of each instance on its own", () => {
    const sunday = yuga(new Date(2024, 4, 19));

    expect(sunday.weekOfYear).toBe(20);
    expect(sunday.weekOfYear).toBe(20);
    expect(sunday.clone().add(1, "day").weekOfYear).toBe(21);
    expect(sunday.set("day", 26).weekOfYear).toBe(21);
    expect(sunday.set("weekOfYear", 30).weekOfYear).toBe(30);
    expect(sunday.locale("en-gb").weekOfYear).toBe(20);
    expect(sunday.utc().startOf("year").weekOfYear).toBe(1);
    expect(sunday.weekOfYear).toBe(20);
    const invalid = yuga(null);

    expect(invalid.weekOfYear).toBeNaN();
    expect(invalid.weekOfYear).toBeNaN();
  });

  it("should use ISO weeks", () => {
    // NOTE: Sunday belongs to the week starting on the previous Monday.
    expect(yuga(new Date(2024, 4, 19)).weekOfYear).toBe(20);
    expect(yuga(new Date(2024, 4, 20)).weekOfYear).toBe(21);
    // NOTE: 2021-01-03 (Sunday) belongs to the last week of 2020.
    expect(yuga(new Date(2021, 0, 3)).weekOfYear).toBe(53);
    expect(yuga(new Date(2021, 0, 4)).weekOfYear).toBe(1);
  });
});

describe("week(n) and isoWeek(n)", () => {
  const factories = {
    "weeks only": base.with(weeks),
    "shift only": base.with(periods),
    "shift then weeks": base.with(periods, weeks),
    "weeks then shift": base.with(weeks, periods),
  };

  it.each(Object.keys(factories))("should be the same ISO week with %s", (name) => {
    const lib = factories[<keyof typeof factories>name];
    const reference = valid(base.with(weeks));

    for (const date of ["2024-05-15", "2021-01-03", "2024-12-30", "2020-12-31"]) {
      for (const n of [53, 0, 1, 20, -1]) {
        const expected = reference.utc(date).set("weekOfYear", n);
        const actual = checked(lib.utc(date)).set("weekOfYear", n);

        expect([name, date, n, actual.valueOf()]).toEqual([name, date, n, expected.valueOf()]);
        expect(checked(lib.utc(date)).weekOfYear).toBe(reference.utc(date).weekOfYear);
      }
    }
  });
});

// NOTE: Reading `w` is code of the weeks addon that customParseFormat reads, whatever the order the
// two come in.
const weekRead = (factory: { (text: string, format: string): object }) =>
  (<{ toISOString(): string | null }>factory("2024 20", "YYYY w")).toISOString()?.slice(0, 10);

describe("parsing w with the customParseFormat addon", () => {
  it("should work in every order and way of installing the two", () => {
    for (const factory of [
      base.with(weeks, customParseFormat),
      base.with(customParseFormat, weeks),
      base.with(weeks).with(customParseFormat),
      base.with(customParseFormat).with(weeks),
    ]) {
      expect(weekRead(factory.tz.default("UTC"))).toBe("2024-05-13");
      expect(weekRead(factory.tz.default("America/New_York"))).toBe("2024-05-13");
    }
  });

  it("should leave the factory before without it", () => {
    const parser = base.tz.default("UTC").with(customParseFormat);
    const before = weekRead(parser);

    expect(weekRead(parser.with(weeks))).toBe("2024-05-13");
    expect(weekRead(parser)).toBe(before);
    expect(before).not.toBe("2024-05-13");
  });
});
