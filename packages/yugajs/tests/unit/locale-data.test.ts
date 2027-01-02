// cspell:ignore март hanidec saus birž liep rugp rugs spal lapkr gruod сентябрь
import { format } from "@/addons/format/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
// cspell:ignore Januar
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { locales as registry } from "@/addons/locales/registry.js";
import { defineAddon, yuga as base } from "@/index.js";
import { localeData } from "@/addons/locale-data/index.js";
import dayjs from "dayjs";
import "dayjs/locale/de.js";
import "dayjs/locale/fr.js";
import "dayjs/locale/ru.js";
import dayjsLocaleData from "dayjs/plugin/localeData.js";
import dayjsLocalizedFormat from "dayjs/plugin/localizedFormat.js";
import dayjsUpdateLocale from "dayjs/plugin/updateLocale.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { valid } from "../shared/valid.js";

// NOTE: `updateLocale` and the locales of an instance belong to the factory (a factory is cached by
// its addons): each test gets a factory of its own, an addon of its own makes it.
const make = () =>
  valid(
    base.with(
      localesAddon,
      format,
      customParseFormat,
      localizedFormat,
      localeData,
      bounds,
      defineAddon<undefined>({
        id: "make",
        install() {},
      })
    )
  );
let yuga = make();

dayjs.extend(dayjsLocalizedFormat);
dayjs.extend(dayjsLocaleData);
dayjs.extend(dayjsUpdateLocale);

const locales = ["en", "fr", "de", "ru"];
const names = ["months", "monthsShort", "weekdays", "weekdaysShort", "weekdaysMin"] as const;
const date = "2024-05-15T10:20:30";

/**
 * The registered locales of both libraries, set back after each test: `define` replaces yugajs's
 * (for every factory), and `updateLocale` changes Day.js's in place (yugajs's is the factory's). A
 * locale built out of `Intl` during a test is deleted, the next test builds it again. yugajs's are
 * the registry's own (what `yuga.locales` shows, read-only).
 */
let registered: { yuga: typeof registry; dayjs: typeof dayjs.Ls };

beforeEach(() => {
  yuga = make();
  registered = {
    yuga: { ...registry },
    dayjs: Object.fromEntries(Object.entries(dayjs.Ls).map(([name, data]) => [name, { ...data }])),
  };
});

afterEach(() => {
  for (const name of Object.keys(registry)) if (!(name in registered.yuga)) delete registry[name];
  Object.assign(registry, registered.yuga);

  for (const name of Object.keys(dayjs.Ls)) if (!(name in registered.dayjs)) delete dayjs.Ls[name];
  Object.assign(dayjs.Ls, registered.dayjs);

  dayjs.locale("en");
});

describe("global locale data in en against Day.js", () => {
  it.each(names)("should have the same %s", (name) => {
    expect(yuga[name]()).toEqual(dayjs[name]());
    expect(yuga.localeData()[name]()).toEqual(dayjs.localeData()[name]());
  });

  it.each(["weekdays", "weekdaysShort", "weekdaysMin"] as const)(
    "should have the same %s starting on the locale's first day",
    (name) => {
      expect(yuga[name](true)).toEqual(dayjs[name](true));
      expect(yuga[name](false)).toEqual(dayjs[name](false));
    }
  );

  it("should have the same first day of the week, formats and ordinal", () => {
    const data = yuga.localeData();
    const expected = dayjs.localeData();

    expect(data.firstDayOfWeek()).toBe(expected.firstDayOfWeek());
    for (const token of ["LT", "LTS", "L", "LL", "LLL", "LLLL", "l", "ll", "lll", "llll"]) {
      expect(data.longDateFormat(token)).toBe(expected.longDateFormat(token));
    }
    // NOTE: Day.js's `en` ordinal wraps the suffix in brackets (format text), yugajs's doesn't.
    expect(data.ordinal(22)).toBe(expected.ordinal(22).replace(/[[\]]/g, ""));
  });

  it("should ignore an instance given to the global names, like Day.js", () => {
    const data = yuga.localeData();

    expect(data.months(<never>yuga(date))).toEqual(dayjs.localeData().months());
    expect(data.weekdays(<never>yuga(date))).toEqual(dayjs.localeData().weekdays());
  });
});

describe("instance locale data in en against Day.js", () => {
  it.each(names)("should have the same %s list", (name) => {
    expect(yuga(date).localeData()[name]()).toEqual(dayjs(date).localeData()[name]());
  });

  it("should return the instance's names", () => {
    const data = yuga(date).localeData();
    const expected = dayjs(date).localeData();

    for (const name of names) {
      expect(data[name](yuga(date))).toBe(expected[name](dayjs(date)));
      expect(data[name](yuga("2024-12-29"))).toBe(expected[name](dayjs("2024-12-29")));
    }
  });

  it("should have the same first day, formats and ordinal", () => {
    const data = yuga(date).localeData();
    const expected = dayjs(date).localeData();

    expect(data.firstDayOfWeek()).toBe(expected.firstDayOfWeek());
    expect(data.longDateFormat("LLLL")).toBe(expected.longDateFormat("LLLL"));
    expect(data.longDateFormat("llll")).toBe(expected.longDateFormat("llll"));
    expect(data.ordinal(3)).toBe(expected.ordinal(3).replace(/[[\]]/g, ""));
  });

  it("should have a meridiem (Day.js's en has none)", () => {
    const data = yuga(date).localeData();

    expect([data.meridiem(9, 0, false), data.meridiem(13, 0, false)]).toEqual(["AM", "PM"]);
    expect([data.meridiem(9, 0, true), data.meridiem(13, 0, true)]).toEqual(["am", "pm"]);
  });

  it("should return copies of the names", () => {
    yuga.localeData().months().length = 0;
    yuga.months().reverse();
    expect(yuga.months()).toHaveLength(12);
    expect(yuga.months()[0]).toBe("January");
  });

  it("should have no template for other tokens", () => {
    expect(yuga().localeData().longDateFormat("YYYY")).toBeNull();
  });
});

describe.each(locales.slice(1))("locale data in %s", (name) => {
  it("should have names as Day.js and Intl for the locale of the factory", async () => {
    const factory = await yuga.locale(name);

    dayjs.locale(name);

    expect(factory.weekdays(true)).toEqual(dayjs.weekdays(true));
    expect(factory.localeData().firstDayOfWeek()).toBe(dayjs.localeData().firstDayOfWeek());
    expect(factory.weekdays()).toEqual(
      Array.from({ length: 7 }, (_, at) =>
        new Intl.DateTimeFormat(name, { weekday: "long" }).format(new Date(2000, 0, 2 + at))
      )
    );
  });

  it("should have names of Intl", async () => {
    const factory = await yuga.locale(name);
    const months = factory.months();
    const short = new Intl.DateTimeFormat(name, { month: "short" });
    const long = new Intl.DateTimeFormat(name, { month: "long" });

    expect(months).toEqual(Array.from({ length: 12 }, (_, at) => long.format(new Date(2000, at))));
    expect(factory.monthsShort()).toEqual(
      Array.from({ length: 12 }, (_, at) => short.format(new Date(2000, at)))
    );
  });

  it("should have an instance's names of its own locale", async () => {
    const data = yuga(date).locale(name).localeData();

    expect(data.months()).toEqual((await yuga.locale(name)).months());
    expect(data.months(yuga(date).locale(name))).toBe(
      new Intl.DateTimeFormat(name, { month: "long" }).format(new Date(2024, 4, 15))
    );
    expect(data.weekdaysShort(yuga(date).locale(name))).toBe(yuga(date).locale(name).format("ddd"));
    expect(data.longDateFormat("L")).toBe(yuga(date).locale(name).localeData().longDateFormat("L"));
  });

  it("should format its long date format the same as the instance", () => {
    const instance = yuga(date).locale(name);
    const template = instance.localeData().longDateFormat("LLL")!;

    expect(instance.format(template)).toBe(instance.format("LLL"));
  });
});

describe("meridiem and ordinal of an Intl locale", () => {
  it("should use the locale's", () => {
    const data = yuga(date).locale("es").localeData();

    expect(data.meridiem(9, 0, false)).toBe(yuga(date).locale("es").format("A"));
    expect(data.ordinal(1)).toBe("1");
    expect(yuga(date).locale("en-GB").localeData().firstDayOfWeek()).toBe(1);
  });
});

describe("updateLocale against Day.js", () => {
  const custom = {
    months: [
      "Jan.",
      "Feb.",
      "Mar.",
      "Apr.",
      "May.",
      "Jun.",
      "Jul.",
      "Aug.",
      "Sep.",
      "Oct.",
      "Nov.",
      "Dec.",
    ],
    weekStart: 1,
    ordinal: (number: number) => `${number}!`,
  };

  it("should merge into en and return the locale", () => {
    const result = yuga.updateLocale("en", custom);

    dayjs.updateLocale("en", {
      months: custom.months,
      weekStart: 1,
      ordinal: (number: number) => `${number}!`,
    });
    expect(result).toBe(yuga.locales["en"]);
    expect(result).not.toBe(yuga.en);
    expect(yuga.locales["en"]!.months).toEqual(custom.months);
    expect(yuga(date).format("MMMM dddd")).toBe(dayjs(date).format("MMMM dddd"));
    expect(yuga.localeData().ordinal(5)).toBe("5!");
    expect(yuga(date).startOf("week").format("YYYY-MM-DD")).toBe(
      dayjs(date).startOf("week").format("YYYY-MM-DD")
    );
    expect(yuga.months()).toEqual(dayjs.months());
    expect(yuga.weekdays(true)).toEqual(dayjs.weekdays(true));
    expect(yuga.localeData().firstDayOfWeek()).toBe(dayjs.localeData().firstDayOfWeek());
  });

  it("should apply to new and existing instances", () => {
    const existing = yuga(date);
    const other = yuga(date).locale("en");

    expect(existing.format("MMMM")).toBe("May");
    yuga.updateLocale("en", { months: custom.months });
    expect(existing.format("MMMM")).toBe("May.");
    expect(other.format("MMMM")).toBe("May.");
    expect(yuga(date).format("MMMM")).toBe("May.");
    expect(yuga(date).locale("en").localeData().months(yuga(date))).toBe("May.");
    expect(yuga("2024-01-05").format("MMM")).toBe("Jan");
  });

  it("should keep the value of a required field set to undefined", () => {
    yuga.updateLocale("en", { months: undefined, weekdays: undefined, ordinal: undefined });
    expect(yuga(date).format("MMMM dddd Do")).toBe("May Wednesday 15th");
    expect(yuga(date).locale("en").localeData().months(yuga(date))).toBe("May");
  });

  it("should merge objects and replace anything else", () => {
    yuga.updateLocale("en", { formats: { LT: "HH:mm" } });
    yuga.updateLocale("en", { formats: { LTS: "HH:mm:ss" } });
    dayjs.updateLocale("en", { formats: { LT: "HH:mm" } });
    dayjs.updateLocale("en", { formats: { LTS: "HH:mm:ss" } });
    expect(yuga.locales["en"]!.formats).toEqual({ LT: "HH:mm", LTS: "HH:mm:ss" });
    expect(yuga(date).format("LT LTS")).toBe(dayjs(date).format("LT LTS"));
    expect(yuga.localeData().longDateFormat("LT")).toBe("HH:mm");
    // NOTE: `formats` of other tokens stay `en`'s.
    expect(yuga.localeData().longDateFormat("L")).toBe("MM/DD/YYYY");
    yuga.updateLocale("en", { formats: undefined });
    expect(yuga(date).format("LT")).toBe("10:20 AM");
  });

  it("should format and parse with a meridiem set after the locale was used", () => {
    expect(yuga("2024-05-15 3 PM", "YYYY-MM-DD h A").hour).toBe(15);
    expect(yuga(date).format("A")).toBe("AM");
    yuga.updateLocale("en", {
      meridiem: (hour) => (hour < 12 ? "morning" : "evening"),
    });
    expect(yuga(date).format("A")).toBe("morning");
    expect(yuga("2024-05-15 3 evening", "YYYY-MM-DD h A").hour).toBe(15);
    expect(yuga("2024-05-15 3 morning", "YYYY-MM-DD h A").hour).toBe(3);
  });

  it("should not create instances for the global names", () => {
    const list = yuga.localeData().months();

    expect(list).toEqual(yuga.months());
    expect(yuga.localeData().firstDayOfWeek()).toBe(0);
  });

  it("should do nothing for a locale that isn't loaded, like Day.js", () => {
    expect(yuga.updateLocale("xx-not-loaded", { months: custom.months })).toBeNull();
    expect(dayjs.updateLocale("xx-not-loaded", { months: custom.months })).toBeUndefined();
    expect(yuga.locales["xx-not-loaded"]).toBeUndefined();
    expect(yuga.updateLocale("it", { months: custom.months })).toBeNull();
    expect(yuga("2024-05-15").locale("it").format("MMMM")).toBe("maggio");
  });

  it("should replace the names of an Intl locale", () => {
    const french = yuga(date).locale("fr");
    const before = french.format("MMMM dddd");

    expect(before).toBe("mai mercredi");
    expect(
      yuga.updateLocale("FR", {
        months: custom.months,
        weekdays: ["1", "2", "3", "4", "5", "6", "7"],
      })
    ).toBe(yuga.locales["fr"]);
    expect(french.format("MMMM dddd")).toBe("May. 4");
    expect(yuga(date).locale("fr").format("D MMMM")).toBe("15 May.");
    expect(yuga.locales["fr"]!.months).toEqual(custom.months);
  });

  it("should replace the names of an Intl locale that weren't read yet, and its names in a date", () => {
    yuga("2024-05-15").locale("ru");
    expect(yuga(date).locale("ru").format("D MMMM")).toBe("15 мая");
    yuga.updateLocale("ru", { months: custom.months, monthsShort: custom.months });
    expect(yuga(date).locale("ru").format("D MMMM MMM")).toBe("15 May. May.");
    expect(yuga(date).locale("ru").format("MMMM")).toBe("May.");
  });

  it("should keep other keys of an Intl locale", () => {
    yuga("2024-05-15").locale("de");
    yuga.updateLocale("de", { weekStart: 0 });
    expect(yuga(date).locale("de").startOf("week").format("dddd")).toBe("Sonntag");
    yuga.updateLocale("de", { weekStart: 1 });
    expect(yuga(date).locale("de").startOf("week").format("dddd")).toBe("Montag");
    expect(yuga(date).locale("de").format("MMMM")).toBe("Mai");
  });

  it("should invalidate localized formats of an updated locale", () => {
    yuga("2024-05-15").locale("de");
    expect(yuga(date).locale("de").format("L")).toBe("15.05.2024");
    yuga.updateLocale("de", { formats: { L: "YYYY/MM/DD" } });
    expect(yuga(date).locale("de").format("L l")).toBe("2024/05/15 2024/5/15");
    expect(yuga(date).locale("de").localeData().longDateFormat("L")).toBe("YYYY/MM/DD");
  });
});

describe("Bad input", () => {
  it("should change nothing for a locale that isn't loaded", () => {
    const months = yuga.months();

    expect(yuga.updateLocale("xx-not-loaded", { months: [] })).toBeNull();
    expect(yuga.updateLocale("", {})).toBeNull();
    expect(yuga.months()).toEqual(months);
  });

  it("should update a locale after a partial object was merged into it", () => {
    yuga.define({ locales: { en: <never>{ custom: 1 } } });
    expect(yuga.updateLocale("en", { weekStart: 1 })?.weekStart).toBe(1);
    expect((<(typeof yuga.locales)[string] & { custom?: number }>yuga.locales["en"]).custom).toBe(
      1
    );
    expect(yuga.locales["en"]!.months[0]).toBe("January");
    yuga.updateLocale("en", { weekStart: 0 });
  });

  it("should update a frozen locale, or one with a fixed property", () => {
    const months = yuga.en.months.toReversed();

    yuga.define({ locales: { "xx-frozen": <never>Object.freeze({ ...yuga.en }) } });
    expect(yuga.updateLocale("xx-frozen", { months })?.months).toEqual(months);
    expect(yuga.updateLocale("xx-frozen", { weekStart: 3 })?.weekStart).toBe(3);

    const fixed = { ...yuga.en };
    Object.defineProperty(fixed, "weekStart", { value: 2, writable: false, configurable: false });
    yuga.define({ locales: { "xx-fixed": <never>fixed } });
    expect(yuga.updateLocale("xx-fixed", { months })?.weekStart).toBe(2);
    expect(yuga.updateLocale("xx-fixed", { weekStart: 4 })?.weekStart).toBe(4);
  });

  it("should merge only objects into objects, and replace anything else", () => {
    yuga.define({
      locales: { "xx-merge": <never>{ ...yuga.en, own: { a: 1 }, fn: () => "x", nul: null } },
    });
    const value = { b: 2 };
    type Merged = (typeof yuga.locales)[string] &
      Record<"own" | "fn" | "nul" | "fresh", string | typeof value>;
    const updated = <Merged>(
      yuga.updateLocale("xx-merge", <never>{ own: "text", fn: value, nul: value, fresh: value })
    );

    expect(updated.own).toBe("text");
    expect(updated.fn).toBe(value);
    expect(updated.nul).toBe(value);
    expect(updated.fresh).toBe(value);
  });

  it("should define updated properties as plain, writable ones", () => {
    yuga.define({ locales: { "xx-merge": <never>{ ...yuga.en } } });

    expect(
      Object.getOwnPropertyDescriptor(yuga.updateLocale("xx-merge", { weekStart: 1 }), "weekStart")
    ).toEqual({ value: 1, writable: true, enumerable: true, configurable: true });
  });

  it("should not define $months on a locale that had none", () => {
    yuga.define({ locales: { "xx-merge": <never>{ ...yuga.en } } });
    const upper = yuga.en.months.map((name) => name.toUpperCase());

    yuga.updateLocale("xx-merge", { months: [...yuga.en.months] });
    expect(yuga.updateLocale("xx-merge", { $months: upper })?.$months).toEqual(upper);
  });

  it("should leave $months of a locale that has it writable", () => {
    yuga("2024-05-15").locale("ru");
    const updated = yuga.updateLocale("ru", { months: [...yuga.en.months] })!;

    expect(Object.getOwnPropertyDescriptor(updated, "$months")).toMatchObject({
      value: undefined,
      writable: true,
    });
  });
});

describe("Mutation gaps of longDateFormat and meridiem", () => {
  it("should anchor the long date format key", () => {
    expect(yuga().localeData().longDateFormat("LTX")).toBeNull();
    expect(yuga().localeData().longDateFormat("xLT")).toBeNull();
  });

  it("should give PM at noon on a locale without a meridiem", () => {
    const locale: base.Locale = { name: "no-meridiem", months: [], weekdays: [], ordinal: String };

    yuga.define({ locales: { "no-meridiem": locale } });
    expect(yuga().locale("no-meridiem").localeData().meridiem(12, 0, false)).toBe("PM");
  });
});

describe("Factories", () => {
  it("should read the locale of the factory the data was made by", async () => {
    const root = valid(base.with(localesAddon, localeData));
    const first = await root.locale("fr");
    const second = await root.locale("de");

    expect(first.months()[0]).toBe("janvier");
    expect(second.months()[0]).toBe("Januar");
    expect(root.months()[0]).toBe("January");
    expect(first("2024-05-15").localeData().months()[0]).toBe("janvier");
    expect(second("2024-05-15").localeData().months()[0]).toBe("Januar");
    expect(first("2024-05-15").locale("de").localeData().months()[0]).toBe("Januar");
  });
});

describe("a short month Intl writes as a number", () => {
  it("should be the abbreviated name of a full date in Lithuanian", () => {
    const lithuanian = make()("2024-03-05").locale("lt");

    expect(lithuanian.format("MMM")).toBe("kov.");
    expect(lithuanian.format("D MMM")).toBe("5 kov.");
    expect(lithuanian.localeData().monthsShort()).toEqual([
      "saus.",
      "vas.",
      "kov.",
      "bal.",
      "geg.",
      "birž.",
      "liep.",
      "rugp.",
      "rugs.",
      "spal.",
      "lapkr.",
      "gruod.",
    ]);
  });

  it.each(["lt-u-nu-arab", "lt-u-nu-hanidec"])("should be a name in %s", (tag) => {
    expect(make()("2024-03-05").locale(tag).format("MMM")).toBe("kov.");
  });

  it("should be the abbreviated name of a full date in Bulgarian", () => {
    const bulgarian = make()("2024-03-05").locale("bg");

    expect(bulgarian.format("D MMM YYYY")).toBe("5 март 2024");
    expect(bulgarian.localeData().monthsShort()[0]).toBe("яну");
  });
});

describe("updateLocale with the month names used in a date", () => {
  const short = Array.from({ length: 12 }, (_, month) => `Sh${month + 1}`);
  const inDate = Array.from({ length: 12 }, (_, month) => `Of${month + 1}`);

  it.each([
    { $monthsShort: inDate, monthsShort: short },
    { monthsShort: short, $monthsShort: inDate },
  ])("should keep both, whatever the order of the keys (%#)", (update) => {
    const factory = make();

    factory("2026-09-01").locale("ru");
    factory.updateLocale("ru", update);

    expect(factory("2026-09-01").locale("ru").format("D MMM")).toBe("1 Of9");
  });
});

// NOTE: Chromium has no Intl data for some languages.
describe.runIf(Intl.DateTimeFormat.supportedLocalesOf(["ru", "uk"]).length === 2)(
  "updateLocale with a locale built out of Intl",
  () => {
    it("should use its month names next to a day too", () => {
      const factory = make();
      const printed = (name: string, template: string) =>
        factory("2026-09-15").locale(name).format(template);

      // NOTE: Each is built (and has read its names in a date) before it is updated. The names an
      // `Intl` locale writes in a date are not copied, the standalone ones are used there.
      factory.define({ locales: { uk: { weekStart: 1 } } });
      printed("ru", "D MMMM");
      factory.define({ locales: { ru: { weekStart: 1 } } });
      printed("uk", "D MMMM");

      factory.updateLocale("uk", factory.locales["ru"]!);

      expect(printed("uk", "MMMM YYYY")).toBe("сентябрь 2026");
      expect(printed("uk", "D MMMM")).toBe("15 сентябрь");
    });
  }
);
