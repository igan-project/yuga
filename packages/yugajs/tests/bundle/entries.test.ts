import { type Addon, yuga as base } from "yugajs";
import { describe, expect, it } from "vitest";
import { addons } from "./helpers.js";

// NOTE: Every addon, imported through its subpath the way an app does and installed in
// the built core. The minifier renames variables and properties and can break a string lookup (a
// token, a unit, a locale key) the `src` tests can't see, so each one checks a result its unit tests
// assert, in UTC or a fixed zone so the system's time zone doesn't matter.
//
// NOTE: They install on one factory, in this order (a test file has its own copy of the modules), none
// of them depends on another being installed first.

type Module = Record<string, Addon<undefined>>;

let yuga = base;

const tested = new Set<string>();

const load = async (name: string, install: string) => {
  const module = <Module>await import(/* @vite-ignore */ `yugajs/addons/${name}`);

  expect(module[install], `${name} exports ${install}`).toHaveProperty("install");
  tested.add(name);
  yuga = yuga.with(module[install]!);

  return module;
};

// NOTE: `yuga.utc("…")` and `yuga.tz` instead of the system's zone.
const utc = (input: string) => yuga.utc(input);

// NOTE: A calendar of 10 days a month and 10 months a year, from 2000-01-01 (the years are 100
// days, a leap one has no extra).
const day = (year: number, month: number, date: number) =>
  Date.UTC(2000, 0, 1) / 864e5 + (year - 1) * 100 + (month - 1) * 10 + date - 1;
const iso = (days: number) => {
  const date = new Date(days * 864e5);

  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

describe("Addons", () => {
  // NOTE: Core's own, the other entries write their results with `toISOString` and `set`.
  it("core: toISOString, toJSON and toString", () => {
    expect(utc("2024-05-15T10:20:30.040").toISOString()).toBe("2024-05-15T10:20:30.040Z");
    expect(utc("2024-05-15T10:20:30").toISOString(true)).toBe(
      "2024-05-15T10:20:30.000Z".slice(0, -1) + "+00:00"
    );
    expect(JSON.stringify({ at: utc("2024-05-15") })).toBe(
      '{"at":"2024-05-15T00:00:00+00:00[UTC]"}'
    );
    expect(utc("garbage").toJSON()).toBeNull();
    expect(String(utc("2024-05-15T10:20:30"))).toBe("2024-05-15T10:20:30+00:00[UTC]");
  });

  it("setters: set and the setter forms of the units", async () => {
    expect("set" in utc("2024-05-15")).toBe(false);
    expect(() => ((<{ hour: number }>utc("2024-05-15")).hour = 5)).toThrow(TypeError);
    expect(utc("2024-05-15T10:20").hour).toBe(10);

    await load("setters", "setters");

    expect(utc("2024-05-15T10:20").set("hour", 5).toISOString()).toBe("2024-05-15T05:20:00.000Z");
    expect(utc("2024-01-31").set("month", 2).toISOString()).toBe("2024-02-29T00:00:00.000Z");
  });

  it("get: get by unit name", async () => {
    expect("get" in utc("2024-05-15")).toBe(false);

    await load("get", "get");

    expect(utc("2024-05-15T10:20").get("hour")).toBe(10);
    expect(utc("2024-05-15").get("Months")).toBe(5);
  });

  it("augment: changes core's class for every factory", async () => {
    expect("augment" in yuga).toBe(false);

    await load("augment", "augment");

    yuga.augment(
      {
        "fn-1": (Class) => {
          Object.assign(Class.prototype, { augmented: () => 42 });
        },
      },
      { quiet: true }
    );

    expect((<ReturnType<typeof utc> & { augmented(): number }>utc("2024-05-15")).augmented()).toBe(
      42
    );
    expect(
      (<ReturnType<typeof base> & { augmented(): number }>base("2024-05-15")).augmented()
    ).toBe(42);
  });

  it("bounds: startOf, endOf and the comparisons by unit", async () => {
    expect("startOf" in utc("2024-05-15")).toBe(false);

    await load("bounds", "bounds");

    expect(utc("2024-05-15T10:20:30").startOf("month").toISOString()).toBe(
      "2024-05-01T00:00:00.000Z"
    );
    expect(utc("2024-05-15T10:20:30").endOf("isoWeek").toISOString()).toBe(
      "2024-05-19T23:59:59.999999999Z"
    );
    expect(utc("2024-05-15").isSame("2024-05-31", "month")).toBe(true);
    expect(utc("2024-05-15").isBefore("2024-05-16", "day")).toBe(true);
  });

  it("rfc2822: RFC 2822 dates, a wrong weekday is invalid", async () => {
    expect(utc("Wed, 15 May 2024 10:20:30 +0200").isValid()).toBe(false);

    await load("rfc2822", "rfc2822");

    expect(utc("Wed, 15 May 2024 10:20:30 +0200").toISOString()).toBe("2024-05-15T08:20:30.000Z");
    expect(utc("Tue, 15 May 2024 10:20:30 +0200").isValid()).toBe(false);
  });

  it("lenient-parse: Day.js's loose strings", async () => {
    expect(utc("20240515").isValid()).toBe(false);
    expect(utc("2024/05/15").isValid()).toBe(false);

    await load("lenient-parse", "lenientParse");

    expect(utc("20240515").toISOString()).toBe("2024-05-15T00:00:00.000Z");
    expect(utc("2024/05/15 10:20").toISOString()).toBe("2024-05-15T10:20:00.000Z");
  });

  it("diff: Day.js's difference", async () => {
    await load("diff", "diff");

    expect(utc("2024-05-15").diff(utc("2024-01-31"), "month", true)).toBeCloseTo(3.48, 2);
    expect(utc("2024-05-15").diff(utc("2024-05-13"), "day")).toBe(2);
    // NOTE: The exact option is the precise-diff addon's, ignored here.
    expect(utc("2024-03-31").diff(utc("2024-02-29"), "month", { exact: true, float: true })).toBe(
      utc("2024-03-31").diff(utc("2024-02-29"), "month", true)
    );
  });

  it("locales: the registry and the locales Intl builds for any tag", async () => {
    expect("locale" in utc("2024-05-15")).toBe(false);
    expect("locales" in yuga).toBe(false);

    await load("locales", "locales");

    expect(utc("2024-05-15").locale("fr").localeName).toBe("fr");
    expect((await yuga.locale("de")).locale()).toBe("de");
    expect(yuga.locale()).toBe("en");
    expect((await yuga.locale("de"))("2024-05-15").localeName).toBe("de");
    expect(yuga.locales["de"]!.weekStart).toBe(1);
    expect(yuga.locales["fr"]!.months![4]).toBe("mai");
  });

  it("format: templates, tokens and the locale's names", async () => {
    expect("format" in utc("2024-05-15")).toBe(false);

    await load("format", "format");

    expect(utc("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(utc("2024-05-15T13:00").locale("ja").format("A h")).toBe("午後 1");
    expect(utc("2024-05-15T10:20:30").format("YYYY-MM-DD HH:mm:ss Z")).toBe(
      "2024-05-15 10:20:30 +00:00"
    );
    expect(yuga.$.formatToken("zz", () => "x")).toBe(null);
    expect(utc("2024-05-15").format("zz")).toBe("x");
  });

  it("zone-names: offsetName and toUTCString", async () => {
    expect("toUTCString" in yuga.tz("2024-05-15 12:00", "America/New_York")).toBe(false);

    await load("zone-names", "zoneNames");

    expect(utc("2024-05-15T10:00").toUTCString()).toBe("Wed, 15 May 2024 10:00:00 GMT");

    expect(yuga.tz("2024-05-15 12:00", "America/New_York").offsetName()).toBe("EDT");
  });

  it("advanced-format: week years, hours 1-24, Unix, zones and ordinals", async () => {
    await load("weeks", "weeks");
    await load("advanced-format", "advancedFormat");

    expect(utc("2024-12-30").format("gggg GGGG YYYY")).toBe("2025 2025 2024");
    expect(utc("2024-05-15T00:00").format("k")).toBe("24");
    expect(utc("2024-05-15T00:00").format("X x")).toBe("1715731200 1715731200000");
    expect(yuga.tz("2024-05-15 12:00", "America/New_York").format("z")).toBe("EDT");
    expect(utc("2024-05-15").format("Q Do wo")).toBe("2 15th 20th");
  });

  it("buddhist-era: BBBB and BB", async () => {
    await load("buddhist-era", "buddhistEra");

    expect(utc("2024-05-15").format("BBBB BB")).toBe("2567 67");
  });

  it("business-days: working days, the locale's weekend and holidays", async () => {
    await load("business-days", "businessDays");

    expect(utc("2024-05-17T10:00").businessAdd(1).toISOString()).toBe("2024-05-20T10:00:00.000Z");
    expect(utc("2024-05-17").locale("he-IL").businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-19"
    );
    expect(utc("2024-05-20").businessDiff("2024-05-13")).toBe(5);
    expect(utc("2024-05-18").isBusinessDay()).toBe(false);
    expect(utc("2024-05-15").monthBusinessDays()).toHaveLength(23);
  });

  it("calendar: relative days", async () => {
    await load("calendar", "calendar");

    const reference = utc("2024-05-15T12:00:00");

    expect(utc("2024-05-16T09:00:00").calendar(reference)).toBe("Tomorrow at 9:00 AM");
    expect(utc("2024-05-15T09:00:00").calendar(reference)).toBe("Today at 9:00 AM");
    expect(utc("2024-05-14T09:00:00").calendar(reference)).toBe("Yesterday at 9:00 AM");
    expect(utc("2024-05-10T09:00:00").calendar(reference)).toBe("Last Friday at 9:00 AM");
    expect(utc("2024-07-20T09:00:00").calendar(reference)).toBe("07/20/2024");
    expect(utc("2024-05-16T09:00:00").locale("fr").calendar(reference)).toBe("Demain 09:00");
  });

  it("chronology: Persian, Hebrew and Islamic fields, moves and names", async () => {
    await load("chronology", "chronology");

    const persian = utc("2024-03-20T10:20:30").chronology("persian");

    expect([persian.year, persian.month, persian.day, persian.daysInMonth]).toEqual([
      1403, 1, 1, 31,
    ]);
    expect(persian.format("D MMMM YYYY N")).toBe("1 Farvardin 1403 AP");
    expect(persian.add(1, "month").format("YYYY-MM-DD")).toBe("1403-02-01");
    expect(persian.endOf("year").format("YYYY-MM-DD HH:mm:ss")).toBe("1403-12-30 23:59:59");
    expect(persian.startOf("month").toISOString()).toBe("2024-03-20T00:00:00.000Z");
    expect(persian.set("day", 30).toISOString()).toBe("2024-04-18T10:20:30.000Z");
    expect([persian.localeName, persian.calendarId]).toEqual(["en", "persian"]);
    expect(persian.locale("he").calendarId).toBe("persian");
    expect(yuga.utc("2024-03-20").locale("fa-IR-u-ca-persian").calendarId).toBe("persian");
    expect(yuga.utc("2024-03-20").locale("fa-IR-u-ca-persian").localeName).toBe("fa-ir");
    expect(yuga("2024-03-20", { chronology: "hebrew", utc: true }).format("YYYY MMMM D")).toBe(
      "5784 Adar II 10"
    );
    expect(yuga.utc("2024-02-20").chronology("hebrew").monthCode).toBe("M05L");
    const islamic = yuga.chronology("islamic-umalqura");

    expect(islamic.chronology()).toBe("islamic-umalqura");
    expect(islamic.utc("2024-03-20").format("YYYY-MM-DD")).toBe("1445-09-10");
    expect(yuga.chronology()).toBe("iso8601");
    expect(islamic.chronology("iso8601").utc("2024-03-20").format("YYYY-MM-DD")).toBe("2024-03-20");
    expect(utc("2024-03-20").format("YYYY-MM-DD")).toBe("2024-03-20");
    expect(utc("2024-03-20").format("MMMM N yyyy")).toBe("March AD 2024");
  });

  it("custom-chronology: a registered calendar's fields, names and arithmetic", async () => {
    await load("chronology", "chronology");

    const module = <Module>await import(/* @vite-ignore */ "yugajs/addons/custom-chronology");

    expect(module["customChronology"]).toHaveProperty("install");
    tested.add("custom-chronology");

    const calendar = {
      fieldsOf: ({ year, month, day: date }: { year: number; month: number; day: number }) => {
        const days = Date.UTC(year, month - 1, date) / 864e5 - day(1, 1, 1);

        return {
          year: Math.floor(days / 100) + 1,
          month: Math.floor((days % 100) / 10) + 1,
          day: (days % 10) + 1,
        };
      },
      isoOf: ({ year, month, day: date }: { year: number; month: number; day: number }) =>
        iso(day(year + Math.floor((month - 1) / 10), ((((month - 1) % 10) + 10) % 10) + 1, date)),
      addMonths: (
        { year, month, day: date }: { year: number; month: number; day: number },
        months: number
      ) => {
        const index = year * 10 + month - 1 + months;

        return { year: Math.floor(index / 10), month: (index % 10) + 1, day: date };
      },
      daysInMonth: () => 10,
      monthsInYear: () => 10,
      names: () => ({ months: Array.from({ length: 10 }, (_, at) => `Decade ${at + 1}`) }),
    };

    yuga = yuga.with(module["customChronology"]!);
    yuga.define({ calendars: { decimal: calendar } });

    const date = yuga.utc("2000-01-25").chronology(<never>"decimal");

    expect(date.format("YYYY-MM-DD MMMM")).toBe("0001-03-05 Decade 3");
    expect(date.add(1, "month").format("YYYY-MM-DD")).toBe("0001-04-05");
    expect(date.endOf("month").format("YYYY-MM-DD")).toBe("0001-03-10");
    expect(date.daysInMonth).toBe(10);
    expect(yuga.utc("2000-01-25").chronology("hebrew").format("YYYY MMMM")).toBe("5760 Shevat");
  });

  it("custom-parse-format: formats, locales and strict parsing", async () => {
    await load("custom-parse-format", "customParseFormat");

    expect(+yuga("15 mai 2024", "D MMMM YYYY", "fr")).toBe(+yuga("2024-05-15"));
    expect(yuga.utc("2024-05-15 10:20 PM", "YYYY-MM-DD hh:mm A").toISOString()).toBe(
      "2024-05-15T22:20:00.000Z"
    );
    expect(yuga("31/02/2024", "DD/MM/YYYY", true).isValid()).toBe(false);
    expect(yuga("15/05/2024", "DD/MM/YYYY", true).isValid()).toBe(true);
  });

  it("day-of-year", async () => {
    await load("day-of-year", "dayOfYear");

    expect(utc("2024-12-31").dayOfYear).toBe(366);
    expect(utc("2024-05-15").set("dayOfYear", 100).format("YYYY-MM-DD")).toBe("2024-04-09");
  });

  it("is-between: units and inclusivity", async () => {
    await load("is-between", "isBetween");

    const date = utc("2024-05-15T00:00:00");

    expect(date.isBetween(utc("2024-05-01"), utc("2024-06-01"))).toBe(true);
    expect(date.isBetween(date, utc("2024-06-01"))).toBe(false);
    expect(date.isBetween(date, utc("2024-06-01"), undefined, "[]")).toBe(true);
    expect(date.isBetween(utc("2024-04-30"), utc("2024-09-01"), "quarter")).toBe(false);
    expect(date.isBetween(utc("2024-04-30"), utc("2024-09-01"), "quarter", "[]")).toBe(true);
  });

  it("is-dst: summer, winter and fixed offsets", async () => {
    await load("is-dst", "isDST");

    expect(yuga.tz("2024-07-01T12:00", "America/New_York").isDST()).toBe(true);
    expect(yuga.tz("2024-01-01T12:00", "America/New_York").isDST()).toBe(false);
    expect(yuga.tz("2024-01-15T12:00", "Australia/Sydney").isDST()).toBe(true);
    expect(yuga.tz("2024-07-01T12:00", "+05:00").isDST()).toBe(false);
  });

  it("is-leap-year", async () => {
    await load("is-leap-year", "isLeapYear");

    expect([2024, 2023, 1900, 2000].map((year) => utc(`${year}-05-15`).isLeapYear())).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it("is-today: today, tomorrow and yesterday", async () => {
    await load("is-today", "isToday");

    const now = yuga();

    expect(now.isToday()).toBe(true);
    expect(now.isTomorrow()).toBe(false);
    expect(now.add(1, "day").isTomorrow()).toBe(true);
    expect(now.subtract(1, "day").isYesterday()).toBe(true);
    expect(now.add(2, "day").isToday()).toBe(false);
  });

  it("iso: bracketed time zones", async () => {
    await load("iso", "iso");

    const parsed = yuga("2024-05-15T10:20:30+02:00[Europe/Paris]");

    expect(parsed.timeZoneId).toBe("Europe/Paris");
    expect(parsed.toISOString()).toBe("2024-05-15T08:20:30.000Z");
    expect(yuga("nope[x]").isValid()).toBe(false);
  });

  it("locale-data: the instance's locale data", async () => {
    await load("locale-data", "localeData");

    const data = yuga().localeData();

    expect(data.firstDayOfWeek()).toBe(0);
    expect(yuga().locale("fr").localeData().firstDayOfWeek()).toBe(1);
    expect(data.ordinal(22)).toBe("22nd");
    expect(data.longDateFormat("LL")).toBe("MMMM D, YYYY");
  });

  it("localized-format: L, LL, LLL and LLLL", async () => {
    await load("localized-format", "localizedFormat");

    expect(utc("2024-05-15T13:05").format("L | LL | LT | LTS")).toBe(
      "05/15/2024 | May 15, 2024 | 1:05 PM | 1:05:00 PM"
    );
    expect(utc("2024-05-15T13:05").format("LLLL")).toBe("Wednesday, May 15, 2024 1:05 PM");
    expect(utc("2024-05-15").locale("fr").format("LL")).toBe("15 mai 2024");
  });

  it("pre-parse-post-format: a locale's preparse and postformat", async () => {
    await load("pre-parse-post-format", "preParsePostFormat");

    const digits = "٠١٢٣٤٥٦٧٨٩";

    yuga.define({
      locales: {
        xx: {
          name: "xx",
          months: [..."ABCDEFGHIJKL"],
          weekdays: [..."abcdefg"],
          ordinal: (n) => `${n}`,
          preparse: (text: string) => text.replace(/[٠-٩]/g, (digit) => `${digits.indexOf(digit)}`),
          postformat: (text: string) => text.replace(/\d/g, (digit) => digits[+digit]!),
        },
      },
    });

    expect(utc("2024-05-15").locale("xx").format("YYYY-MM-DD")).toBe("٢٠٢٤-٠٥-١٥");
  });

  it("relative-time: from, to and locales", async () => {
    await load("relative-time", "relativeTime");

    expect(utc("2024-05-15").from(utc("2024-05-16"))).toBe("a day ago");
    expect(utc("2024-05-15").to(utc("2024-05-16"))).toBe("in a day");
    expect(utc("2024-05-15").from(utc("2024-05-18"), true)).toBe("3 days");
    expect(utc("2024-05-15").locale("fr").from(utc("2024-05-18"))).toBe("il y a 3 jours");
  });

  it("round: round, floor and ceil to increments of units", async () => {
    await load("round", "round");

    const date = utc("2024-05-15T10:07:30");

    expect(date.round(15, "minute").toISOString()).toBe("2024-05-15T10:15:00.000Z");
    expect(date.round(15, "minutes", "floor").toISOString()).toBe("2024-05-15T10:00:00.000Z");
    expect(date.round("hour").toISOString()).toBe("2024-05-15T10:00:00.000Z");
    expect(date.floor("month").toISOString()).toBe("2024-05-01T00:00:00.000Z");
    expect(date.ceil(6, "h").toISOString()).toBe("2024-05-15T12:00:00.000Z");
    expect(yuga.tz("2024-03-10 01:50", "America/New_York").round("hour").format()).toBe(
      "2024-03-10T03:00:00-04:00"
    );
    expect(date.round(7, "minute").isValid()).toBe(false);
  });

  it("precise-diff: calendar aware durations, an object and words", async () => {
    await load("precise-diff", "preciseDiff");

    expect(utc("2024-02-29").diff(utc("2024-01-31"), "month", { exact: true })).toBe(1);

    const date = utc("2025-03-01T10:00:00");

    expect(date.preciseDiff(utc("2024-01-31T08:30:15"), { smallest: "second" }).toISOString()).toBe(
      "P1Y1M1DT1H29M45S"
    );
    expect(
      utc("2024-01-31").preciseDiff(utc("2024-03-01"), { smallest: "day" }).toISOString()
    ).toBe("-P1M1D");
    expect(date.preciseDiff(utc("2024-01-31T08:30:15"), true)).toEqual({
      years: 1,
      months: 1,
      days: 1,
      hours: 1,
      minutes: 29,
      seconds: 45,
      firstDateWasLater: true,
    });
    expect(yuga.preciseDiff(utc("2024-01-31"), utc("2025-03-01"))).toBe("1 year 1 month 1 day");
    expect(
      date.preciseDiff("2024-01-31", { largest: <never>"quarter" }).asMilliseconds()
    ).toBeNaN();
  });

  it("conversions: Unix seconds, instants and plain dates", async () => {
    await load("conversions", "conversions");

    const instance = utc("2024-05-15T10:20:30.040");

    expect(instance.unix()).toBe(1715768430);
    expect(instance.toInstant()!.epochMilliseconds).toBe(1715768430040);
    expect(instance.toPlainDate()!.toString()).toBe("2024-05-15");
    expect(utc("garbage").toInstant()).toBeNull();
    expect(utc("garbage").toPlainDate()).toBeNull();
  });

  it("to-array", async () => {
    await load("to-array", "toArray");

    expect(utc("2024-05-15T10:20:30.040").toArray()).toEqual([2024, 5, 15, 10, 20, 30, 40]);
  });

  it("to-object", async () => {
    await load("to-object", "toObject");

    expect(utc("2024-05-15T10:20:30.040").toObject()).toEqual({
      year: 2024,
      month: 5,
      day: 15,
      hour: 10,
      minute: 20,
      second: 30,
      millisecond: 40,
      microsecond: 0,
      nanosecond: 0,
    });
  });

  it("weeks: week years and weeks", async () => {
    await load("weeks", "weeks");

    expect(utc("2024-12-30").localeWeekYear).toBe(2025);
    expect(utc("2024-05-15").weekOfYear).toBe(20);
  });
});

describe("Addons that read other addons", () => {
  it("duration: units, ISO strings and humanize", async () => {
    await load("relative-time", "relativeTime");
    await load("duration", "duration");

    expect(yuga.duration({ hours: 1, minutes: 30 }).asMinutes()).toBe(90);
    expect(yuga.duration("P1DT2H").hours).toBe(2);
    expect(yuga.duration(3661000).toISOString()).toBe("PT1H1M1S");
    expect(yuga.duration(90, "minutes").humanize()).toBe("2 hours");
  });

  it("duration-format: a duration in words with Intl.DurationFormat", async () => {
    await load("duration-format", "durationFormat");

    expect(
      yuga.duration({ hours: 1, minutes: 30 }).toLocaleString(undefined, { style: "long" })
    ).toBe("1 hour, 30 minutes");
    expect(yuga.duration(5_400_000).toLocaleString(undefined, { style: "digital" })).toBe(
      "1:30:00"
    );
    expect(yuga.duration({ days: 1.5 }).toLocaleString()).toBe("1 day, 12 hr");
    expect(yuga.duration("nonsense").toLocaleString()).toBe("Invalid Date");
  });

  it("inputs: arrays, bigints, objects and plain dates", async () => {
    const module = await load("inputs", "inputs");

    expect(yuga.utc(<never>[2024, 5, 15, 10, 20]).toISOString()).toBe("2024-05-15T10:20:00.000Z");
    expect(yuga(1715767200000n).valueOf()).toBe(1715767200000);
    expect(yuga.unix(1715767200n).valueOf()).toBe(1715767200000);
    expect(yuga(10n ** 30n).isValid()).toBe(false);
    expect(yuga(1715767200000n, { zone: "Asia/Tokyo" }).format("HH")).toBe("19");
    expect(yuga.utc(<never>{ year: 2024, month: 5, day: 15, hour: 10 }).toISOString()).toBe(
      "2024-05-15T10:00:00.000Z"
    );
    expect(yuga.utc(<never>{ y: 2024, M: 5, d: 15 }).toISOString()).toBe(
      "2024-05-15T00:00:00.000Z"
    );
    expect(yuga(Temporal.PlainDate.from("2024-05-15")).format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(yuga.utc(Temporal.PlainDateTime.from("2024-05-15T10:20")).toISOString()).toBe(
      "2024-05-15T10:20:00.000Z"
    );
    // NOTE: It exports the addon only, a wall clock is read with `yuga.$.fromWall`.
    expect(Object.keys(module)).toEqual(["inputs"]);
  });

  it("interval: ISO intervals, set operations and ranges", async () => {
    await load("interval", "interval");

    const value = yuga.interval("2024-05-15T10:00Z/PT2H");

    expect(value.toISOString()).toBe("2024-05-15T10:00:00.000Z/2024-05-15T12:00:00.000Z");
    expect(yuga.isInterval(value)).toBe(true);
    expect(value.contains(utc("2024-05-15T11:00"))).toBe(true);
    expect(yuga.interval("2024-01-31", "2024-02-01").count("month")).toBe(1);
    expect(
      yuga.interval
        .merge([value, yuga.interval("2024-05-15T12:00Z/PT1H")])
        .map((part) => part.toISOString())
    ).toEqual(["2024-05-15T10:00:00.000Z/2024-05-15T13:00:00.000Z"]);
    expect(value.splitBy({ hours: 1 })).toHaveLength(2);
    expect(value.utc().format("HH:mm", "-")).toBe("10:00-12:00");
    expect(value.utc().formatRange({ hour: "numeric", hourCycle: "h23" })).toMatch(/^10\D+12$/);
    expect(value.duration.asHours()).toBe(2);
  });

  it("locale-data: months, weekdays and meridiems", async () => {
    await load("locale-data", "localeData");

    expect(yuga.localeData().months().slice(0, 2)).toEqual(["January", "February"]);
    expect(yuga.localeData().weekdaysShort()).toHaveLength(7);
    expect(yuga.localeData().meridiem(13, 0, false)).toBe("PM");
  });

  it("min-max: the earliest and latest", async () => {
    await load("min-max", "minMax");

    expect(yuga.max(utc("2024-05-15"), utc("2024-05-16")).format("YYYY-MM-DD")).toBe("2024-05-16");
    expect(yuga.min(utc("2024-05-15"), utc("2024-05-16")).format("YYYY-MM-DD")).toBe("2024-05-15");
  });

  it("parse-zone: the offset of the string", async () => {
    await load("parse-zone", "parseZone");

    expect(yuga.parseZone("2024-05-15T10:20:00+05:30").format()).toBe("2024-05-15T10:20:00+05:30");
    expect(yuga.parseZone("2024-05-15T10:20:00").isUTC()).toBe(true);
    expect(yuga.parseZone("2024-05-15 10:20 -0330", "YYYY-MM-DD HH:mm ZZ").offset).toBe("-03:30");
    expect(yuga.parseZone("2024-05-15T10:20+05").offset).toBe("+05:00");
    expect(yuga.parseZone("2024-05-15T10:20:00-04:00[America/New_York]").timeZoneId).toBe(
      "America/New_York"
    );
  });

  it("disambiguation: a choice for the time that happens twice", async () => {
    await load("disambiguation", "disambiguation");

    const zone = "America/New_York";

    expect(yuga("2026-11-01 01:30", { zone, disambiguation: "later" }).format("Z")).toBe("-05:00");
    expect(yuga("2026-03-08 02:30", { zone, disambiguation: "reject" }).isValid()).toBe(false);
  });

  it("observable: clocks and recurrence rules as sources, and subscribers hear the instances made from an instance", async () => {
    await load("recurrence", "recurrence");
    await load("observable", "observable");

    const clock = yuga.every("minute", { zone: "UTC" });
    const rule = yuga.recurrence(
      { frequency: "daily", count: 1 },
      yuga.tz("2999-05-15 10:00", "UTC")
    );

    expect(clock.current.isValid()).toBe(true);
    expect(clock.subscribe(() => {})).toBeTypeOf("function");
    expect(rule.observe().current).toBeNull();

    const calls: string[] = [];
    const start = utc("2024-05-15");
    const stop = start.subscribe((next, previous) =>
      calls.push(`${previous.format()} ${next.format()}`)
    );

    start.add(1, "day");
    stop();
    start.add(1, "day");

    expect(calls).toHaveLength(1);
  });

  it("parse-format: the format of a string", async () => {
    await load("parse-format", "parseFormat");

    expect(yuga.parseFormat("Thursday, February 6th, 2014 9:20pm")).toBe(
      "dddd, MMMM Do, YYYY h:mma"
    );
    expect(yuga.parseFormat("04/03/2024", { preferredOrder: "DMY" })).toBe("DD/MM/YYYY");
    expect(yuga.parseFormat("2014-09-04T01:20:28+02:00")).toBe("YYYY-MM-DDTHH:mm:ssZ");
    expect(yuga.parseFormat("15 janvier 2024", { locale: "fr" })).toBe("D MMMM YYYY");
    expect(yuga.parseFormat("hello")).toBeNull();
  });

  it("periods: years, months, days and weeks that start elsewhere", async () => {
    await load("periods", "periods");

    const date = yuga.periods(
      "2024-08-12T03:00:00",
      { year: "08-01", month: 11, day: "06:00" },
      { zone: "UTC" }
    );

    expect([date.year, date.month, date.day, date.hour]).toEqual([2025, 1, 1, 21]);
    expect(date.format("MMMM")).toBe("August");
    expect(date.startOf("year").toISOString()).toBe(
      "2024-08-11T00:00:00.000Z".replace("00:00", "06:00")
    );
    expect(date.add(1, "month").toISOString()).toBe("2024-09-12T03:00:00.000Z");
    expect(date.withoutPeriods().hour).toBe(3);
  });

  it("plain: dates and date-times without a zone", async () => {
    await load("plain", "plain");

    const date = yuga.plainDate("2024-05-10");

    expect(date.add(1, "month").toString()).toBe("2024-06-10");
    expect(yuga.plainDateTime(date).in("Asia/Tokyo").toString()).toBe(
      "2024-05-10T00:00:00+09:00[Asia/Tokyo]"
    );
  });

  it("recurrence: RFC 5545 rules", async () => {
    await load("recurrence", "recurrence");

    const rule = yuga.recurrence(
      "DTSTART;TZID=America/New_York:19970902T090000\nRRULE:FREQ=MONTHLY;BYDAY=-2MO;COUNT=2"
    );

    expect(rule.all().map((date) => date.format("YYYY-MM-DD HH:mm Z"))).toEqual([
      "1997-09-22 09:00 -04:00",
      "1997-10-20 09:00 -04:00",
    ]);
    expect(rule.next("1997-09-22T13:00:00Z")!.format("YYYY-MM-DD")).toBe("1997-10-20");
    expect(yuga.recurrence(rule.toString()).count).toBe(2);
    expect(yuga.isRecurrence(rule)).toBe(true);
    expect(rule.constructor.name).toBe("Recurrence");
  });

  it("recurrence-conflicts: whether two rules share an instant, and the pairs of a list", async () => {
    await load("recurrence-conflicts", "recurrenceConflicts");

    const daily = yuga.recurrence("DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY");
    const weekly = yuga.recurrence("DTSTART:20240103T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=WE");
    const evening = yuga.recurrence("DTSTART:20240101T200000Z\nRRULE:FREQ=DAILY");
    const result = daily.conflicts(weekly);

    expect(result).toMatchObject({ conflict: true, decided: true, method: "calculated" });
    expect(result.at!.toISOString()).toBe("2024-01-03T09:00:00.000Z");
    expect(daily.conflicts(evening)).toMatchObject({ conflict: false, decided: true });
    const pairs = yuga.recurrence.conflicts([daily, weekly, evening]);

    expect(pairs).toHaveLength(1);
    expect(pairs[0]!.a).toBe(daily);
    expect(pairs[0]!.b).toBe(weekly);
  });
});

describe("Loading", () => {
  // NOTE: The bundle project externalizes `dist/` (see `vitest.config.ts`), so Node.js loads it as an
  // app's import would: a native module's exports are values, the module runner's are getters that
  // would add their cost to every call between the bundle's files in the benchmarks.
  it("should load every entry in Node.js, outside of Vitest's module runner", async () => {
    const entries = ["yugajs", "yugajs/addons", ...addons.map((name) => `yugajs/addons/${name}`)];

    const modules = await Promise.all(
      entries.map(async (entry) => <Module>await import(/* @vite-ignore */ entry))
    );

    for (const [index, module] of modules.entries()) {
      for (const name of Object.keys(module)) {
        expect(
          Object.getOwnPropertyDescriptor(module, name),
          `${entries[index]} ${name}`
        ).toHaveProperty("value");
      }
    }
  });
});

describe("Coverage", () => {
  it("should test every addon of the source", () => {
    // NOTE: A new directory of `src/addons` needs a test above (the tests of a file run in order, this
    // one last).
    expect([...tested].toSorted()).toEqual(addons);
  });
});
