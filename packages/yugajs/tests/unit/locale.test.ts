import { bounds } from "@/addons/bounds/index.js";
import localeTags from "../../src/shared/locale-tags.js";
import { chronology } from "@/addons/chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { interval } from "@/addons/interval/index.js";
import { localeData } from "@/addons/locale-data/index.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
// cspell:disable -- Month, weekday and meridiem names in other languages.
import { defineAddon, type yuga as Types, yuga as base } from "@/index.js";
import { en, locales } from "@/addons/locales/registry.js";
import { locale as resolve } from "@/addons/locales/resolve.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import afPack from "@/locale/af.js";
import enAuPack from "@/locale/en-AU.js";
import enPack from "@/locale/en.js";
import esClPack from "@/locale/es-CL.js";
import esMxPack from "@/locale/es-MX.js";
import esPack from "@/locale/es.js";
import fiPack from "@/locale/fi.js";
import frDuration from "@/locale/duration/fr.js";
import elPack from "@/locale/el.js";
import frPack from "@/locale/fr.js";
import huPack from "@/locale/hu.js";
import frRange from "@/locale/date/fr.js";
import frRecurrence from "@/locale/recurrence/fr.js";
import mrPack from "@/locale/mr.js";
import ptAoPack from "@/locale/pt-AO.js";
import ptPtPack from "@/locale/pt-PT.js";
import ruPack from "@/locale/ru.js";
import rwPack from "@/locale/rw.js";
import thPack from "@/locale/th.js";
import zhHkPack from "@/locale/zh-HK.js";
import yueHansWords from "@/locale/words/yue-Hans.js";
import zhHantCnWords from "@/locale/words/zh-Hant-CN.js";
import dayjs from "dayjs";
import ar from "dayjs/locale/ar.js";
import cs from "dayjs/locale/cs.js";
import de from "dayjs/locale/de.js";
import enGb from "dayjs/locale/en-gb.js";
import fr from "dayjs/locale/fr.js";
import he from "dayjs/locale/he.js";
import pl from "dayjs/locale/pl.js";
import ru from "dayjs/locale/ru.js";
import uk from "dayjs/locale/uk.js";
import advancedFormat from "dayjs/plugin/advancedFormat.js";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import moment from "moment";
import "moment/locale/ar.js";
import "moment/locale/cs.js";
import "moment/locale/de.js";
import "moment/locale/en-gb.js";
import "moment/locale/fr.js";
import "moment/locale/he.js";
import "moment/locale/ja.js";
import "moment/locale/pl.js";
import "moment/locale/ru.js";
import "moment/locale/uk.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkRatio, isNode, packed } from "./helpers.js";
import { dateOptions } from "../../scripts/date-packs/date-option-sets.js";
import { read as checked, valid } from "../shared/valid.js";

const yuga = valid(base.with(localesAddon, formatAddon, customParseFormat, bounds));

// NOTE: The module's `locale` with the resolver of the `locales` addon, the one `yuga.locale` passes.
const locale = (preset?: string, object?: Types.Locale) =>
  resolve(yuga.$.resolveLocale, preset, object);

// NOTE: `Do` is a token of Day.js's `advancedFormat` plugin, parsing formats its `customParseFormat`.
dayjs.extend(advancedFormat);
dayjs.extend(customParseFormatPlugin);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

afterEach(() => {
  // NOTE: Some tests merge into English, and the nightly run shuffles them: each finds it as it was.
  locale("en", en);
});

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The first week of each month at midnight, noon and 1 PM, plus dates with irregular ordinals.
 */
const dates: string[] = [];

for (let month = 1; month <= 12; month += 1) {
  for (const date of [1, 2, 3, 4, 5, 6, 7, 11, 22]) {
    for (const hour of [0, 12, 13]) {
      dates.push(`2024-${pad(month)}-${pad(date)} ${pad(hour)}:00`);
    }
  }
}

// NOTE: Templates without escaped text (Day.js's and Moment.js's `pl` don't read past it).
const noEscapes = (template: string) => !template.includes("[");

// NOTE: Templates with a day before the month use the month names in a date (Russian's genitive).
const templates = [
  "MMMM",
  "D MMMM",
  "D MMMM YYYY",
  "Do MMMM",
  "MMMM D",
  "MMM",
  "D MMM",
  "dddd",
  "ddd",
  "dd",
  "Do",
  "A",
  "a",
];

describe("en", () => {
  it("should have Day.js's names", () => {
    expect(en.months).toEqual(dayjs.Ls["en"]?.months);
    expect(en.weekdays).toEqual(dayjs.Ls["en"]?.weekdays);
    expect(en.weekStart ?? 0).toBe(dayjs.Ls["en"]?.weekStart ?? 0);
  });

  it("should have Day.js's ordinals (without the brackets)", () => {
    for (let number = 0; number <= 250; number += 1) {
      expect(`[${en.ordinal(number)}]`).toBe(dayjs.Ls["en"]?.ordinal?.(number));
    }

    expect(
      [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((number) => en.ordinal(number))
    ).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
      "111th",
    ]);
  });

  it("should be registered", () => {
    expect(locales["en"]).toBe(en);
  });
});

describe("locale", () => {
  it("should be English for an instance whose locale is no longer registered", () => {
    yuga.define({ locales: { "zz-gone": <never>{ ...en, name: "zz-gone", weekStart: 1 } } });

    const instance = yuga("2024-05-15T10:00:00Z").utc().locale("zz-gone");

    expect(instance.startOf("week").day).toBe(13);

    delete locales["zz-gone"];

    expect(instance.startOf("week").day).toBe(12);
    expect(yuga.$.localeOf(instance)).toBe(en);
  });

  it("should get the locale of a factory", () => {
    expect(yuga.locale()).toBe("en");
  });

  it("should make a new factory for another locale, the factory it is called on stays as it is", async () => {
    const other = valid(base.with(localesAddon, formatAddon, customParseFormat));
    const french = await yuga.locale("fr");

    expect(french).not.toBe(yuga);
    expect(french.locale()).toBe("fr");
    expect(french("2024-05-15").localeName).toBe("fr");
    expect(french("2024-05-15").format("dddd")).toBe("mercredi");
    expect(yuga.locale()).toBe("en");
    expect(yuga("2024-05-15").localeName).toBe("en");
    expect(other.locale()).toBe("en");
    expect(base.with(localesAddon).locale()).toBe("en");
  });

  it("should keep the addons of the factory, and give the same factory for the same locale", async () => {
    const french = await yuga.locale("fr");
    const german = await french.locale("de");

    expect(await french.locale("fr")).toBe(french);
    expect(await french.locale("FR")).toBe(french);
    expect(german).not.toBe(french);
    expect(german.locale()).toBe("de");
    // NOTE: The factory keeps the packs of both, the locale is the last asked.
    expect((await german.locale("fr")).locale()).toBe("fr");
    expect((await german.locale("fr")).locales["de"]).toBe(german.locales["de"]);
    expect((await french.locale("en")).locale()).toBe("en");
    expect((await french.locale("en"))("2024-05-15").format("dddd")).toBe("Wednesday");
    expect(german("2024-05-15").format("dddd")).toBe("Mittwoch");
    expect(french.with(bounds)).toBe(french.with(bounds));
  });

  it("should give the same factory for the same locale and a factory for an empty name", async () => {
    expect(await yuga.locale("fr")).toBe(await yuga.locale("fr"));
    expect(await yuga.locale("fr")).toBe(await yuga.locale("FR"));
    expect(await yuga.locale("fr")).not.toBe(await yuga.locale("de"));
    expect((await (await yuga.locale("fr")).locale("en")).locale()).toBe("en");
    expect((await yuga.locale("fr")).tz.default("UTC").locale()).toBe("fr");
    expect(typeof (await yuga.locale(""))).toBe("function");
    expect(await yuga.locale("")).toBe(yuga);
    expect(yuga.tz.default("Asia/Tokyo")).toBe(yuga.tz.default("Asia/Tokyo"));
  });

  it("should return the same factory for an unknown locale, and for the one it has", async () => {
    expect(yuga.locale("en")).toBe(yuga.locale("EN"));
    expect(yuga.locale("en").locale()).toBe("en");
    expect(yuga.locale("xx-unknown-tag-!").locale()).toBe("en");
    expect(() => yuga.locale(<never>5)).not.toThrow();
    expect(() => yuga.locale(<never>{ name: "fr" })).not.toThrow();
    expect(() => yuga.locale(<never>["fr"])).not.toThrow();

    const french = await yuga.locale("fr");

    expect(await french.locale("xx-unknown-tag-!")).toBe(french);
    expect(french.locale()).toBe("fr");
  });

  it("should ignore every argument but the tag and the options, nothing registers or merges with them", async () => {
    const factory = <(name: string, ...rest: never[]) => ReturnType<typeof yuga.locale>>yuga.locale;

    expect(
      (await factory("fr-x-ignored-arg", <never>{ ...en, weekStart: 3 }, <never>true)).locale()
    ).toBe("fr-x-ignored-arg");
    expect(await factory("only-a-name", <never>{ ...en, name: "only-a-name" })).toBe(yuga);
    expect(locales["only-a-name"]).toBeUndefined();
    expect((await yuga.locale("fr"))("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-13"
    );
  });

  it("should only resolve with the module's locale", () => {
    expect(locale("FR")).toBe("fr");
    expect(yuga.locale()).toBe("en");
    expect(locales["fr"]?.name).toBe("fr");
  });

  it("should lowercase names", () => {
    expect(locale("en-GB")).toBe("en-gb");
    expect(locales["en-gb"]?.name).toBe("en-gb");
  });

  // NOTE: The calendar of a tag is the chronology of `yugajs/addons/chronology`, apart from
  // the language. Without it the calendar is ignored (only ISO exists), the name has none.
  it.each([
    ["he-u-ca-hebrew", "he"],
    ["de-u-nu-arab-ca-hebrew", "de-u-nu-arab"],
    ["de-u-ca-hebrew-nu-latn", "de-u-nu-latn"],
    ["de-u-ca-islamic-umalqura", "de"],
    ["SV-U-CA-HEBREW", "sv"],
    // NOTE: Every `ca` key, with or without a value, and the `-u` left without keys.
    ["tr-u-ca-hebrew-ca-buddhist", "tr"],
    ["uk-u-ca", "uk"],
    ["ro-u-ca-nu-latn", "ro-u-nu-latn"],
    ["en-u-cabc-ca-roc", "en-u-cabc"],
    ["de-u-ca-hebrew-t-en", "de-t-en"],
    // NOTE: Not in the private use part (`-x-`), and `-ca` out of `-u` is a region (Canada).
    ["de-u-ca-hebrew-x-foo", "de-x-foo"],
    ["de-x-u-ca-hebrew", "de-x-u-ca-hebrew"],
    ["de-ch-u-nu-latn-ca-hebrew-x-ca-foo", "de-ch-u-nu-latn-x-ca-foo"],
    ["fr-ca", "fr-ca"],
    ["fr-ca-u-ca-roc", "fr-ca"],
    ["en-x-u", "en-x-u"],
  ])("should take the calendar out of %j, the language %j", async (tag, name) => {
    expect(locale(tag)).toBe(name);
    // NOTE: Only the name without the calendar is registered.
    expect(locales[tag.toLowerCase()]).toBe(name === tag.toLowerCase() ? locales[name] : undefined);
    expect(new Intl.Locale(name).calendar).toBeUndefined();
    expect(yuga().locale(tag).localeName).toBe(name);
    expect(yuga("2024-05-15", { locale: tag }).localeName).toBe(name);
    expect((await yuga.locale(tag)).locale()).toBe(name);
    // NOTE: The ISO calendar, Gregorian names.
    expect(yuga.utc("2024-05-15").locale(tag).format("YYYY-MM-DD")).toBe("2024-05-15");
  });

  // NOTE: A locale object is registered under its name as given: `"en-u-ca-hebrew"` was `"en"`,
  // replacing English for every instance.
  it("should register a locale object under a tag with a calendar as given", () => {
    const english = locales["en"];
    const custom = { ...en, name: "custom", weekdays: [..."ABCDEFG"] };

    expect(locale("en-u-ca-hebrew", custom)).toBe("en-u-ca-hebrew");
    expect(locales["en"]).toBe(english);
    expect(locales["en-u-ca-hebrew"]).toBe(custom);
    expect(yuga.utc("2024-05-15").format("dddd")).toBe("Wednesday");
    expect(yuga.utc("2024-05-15").locale("en-u-ca-hebrew").format("dddd")).toBe("D");
    delete locales["en-u-ca-hebrew"];
  });

  it("should take the calendar out of a tag in linear time", () => {
    // NOTE: Each `-u` (or `-ca`) used to scan the whole name, quadratic: seconds here, and 8 times
    // the subtags took 64 times as long. A new tag each time (resolved ones are cached), and one
    // `Intl` rejects (it builds at most 512).
    for (const tag of <((count: number) => string)[]>[
      (count) => `en${"-u".repeat(count)}`,
      (count) => `en-x${"-u".repeat(count)}`,
      (count) => `en-u${"-ca".repeat(count)}`,
      (count) => `en-u${"-ab".repeat(count)}-ca-hebrew`,
    ]) {
      checkRatio(
        (index) => locale(`${tag(1e3)}_${index}`),
        (index) => locale(`${tag(125)}_${index}`),
        24
      );
      locale(tag(1e5));
    }
  });

  it("should cache resolved locales", () => {
    locale("de");
    const resolved = locales["de"];

    locale("de");
    expect(locales["de"]).toBe(resolved);
  });

  it.each(["xx", "zz-ZZ", "en_US", "not a tag", "constructor", "__proto__"])(
    "should ignore the unknown locale %j",
    async (name) => {
      expect(await yuga.locale(name)).toBe(yuga);
      expect(locale(name)).toBeNull();
      expect(yuga.locale()).toBe("en");
      expect(Object.keys(locales)).not.toContain(name.toLowerCase());
    }
  );

  it("should merge a partial object over the locale of the name", () => {
    expect(yuga.define({ locales: { fr: <never>{ weekStart: 3 } } })).toBeNull();

    const merged = locales["fr"]!;

    // NOTE: The lazy names of the `Intl` locale still work, and the merged keys win.
    expect(merged.weekStart).toBe(3);
    expect(merged.months[4]).toBe("mai");
    expect(yuga("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(yuga("2024-05-15").locale("fr").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-15");

    // NOTE: Over a registered locale, with the calendar of the name dropped.
    yuga.define({ locales: { "fr-fr": <never>{ weekStart: 2 } } });
    expect(locales["fr-fr"]!.weekStart).toBe(2);
    expect(locales["fr-fr"]!.months[4]).toBe("mai");
    yuga.define({ locales: { fr: <never>{ weekStart: 1 } } });
    expect(locales["fr"]!.weekStart).toBe(1);
    expect(locales["fr"]!.months[4]).toBe("mai");
    expect(yuga.locale()).toBe("en");
  });

  it("should keep the name of the locale, whatever the partial's", () => {
    expect(locale("de", <never>{ name: "fr", custom: 2 })).toBe("de");
    expect(locales["de"]!.name).toBe("de");
    expect(yuga("2024-05-15").locale("de").format("dddd")).toBe("Mittwoch");
  });

  it("should merge into a full locale, to be updated or copied after", () => {
    locale("en", <never>{ custom: { a: 1 } });

    const merged = locales["en"]!;

    expect(Object.getPrototypeOf(merged)).toBe(Object.getPrototypeOf(yuga.en));
    expect((<typeof merged & { custom?: { a: number } }>merged).custom).toEqual({ a: 1 });
    expect(merged.months[0]).toBe("January");
    expect(Object.keys({ ...merged })).toContain("months");
    expect(locale("x-alias", { ...merged, name: "x-alias" })).toBe("x-alias");
  });

  it.each([
    ["Map", new Map()],
    ["Date", new Date()],
    ["class instance", Object.create(new Map())],
  ])("should register nothing for a %s, not a plain object", (_, object) => {
    const before = locales["de"];

    expect(locale("de", <never>object)).toBeNull();
    expect(locales["de"]).toBe(before);
  });

  it("should ignore an array over a name", () => {
    const before = locales["de"];

    expect(locale("de", <never>[])).toBeNull();
    expect(locales["de"]).toBe(before);
  });

  it("should merge over a locale whose name is inherited", () => {
    expect(locale("en", <never>{ weekStart: 3 })).toBe("en");
    expect(locales["en"]!.name).toBe("en");
    expect(locales["en"]!.weekStart).toBe(3);
    locale("en", <never>{ weekStart: 0 });
  });

  // NOTE: A name `Intl` has no data for is one of the app's own, the partial goes over English.
  it("should register a partial object over a name Intl doesn't know", () => {
    expect(locale("purser", { weekStart: 1 } as never)).toBe("purser");
    expect(locales["purser"]?.weekStart).toBe(1);
    expect(locales["purser"]?.months).toEqual(en.months);
  });

  it("should register locale objects by their name with define, for every factory", async () => {
    const pirate = {
      months: en.months.map((month) => `${month}, arr`),
      weekdays: en.weekdays,
      ordinal: en.ordinal,
    };
    const other = valid(base.with(localesAddon, formatAddon));

    expect(yuga.define({ locales: { pirate } })).toBeNull();
    expect(locales["pirate"]?.months).toEqual(pirate.months);
    // NOTE: Registering doesn't set it: a factory made for it does.
    expect(yuga.locale()).toBe("en");
    expect(yuga("2024-05-15").localeName).toBe("en");
    expect(yuga("2024-05-15").locale("pirate").format("MMMM")).toBe("May, arr");
    expect((await yuga.locale("pirate"))("2024-05-15").format("MMMM")).toBe("May, arr");
    expect((await other.locale("pirate"))("2024-05-15").format("MMMM")).toBe("May, arr");
    expect(yuga.locales["pirate"]).toBe(other.locales["pirate"]);
  });

  it("should replace a registered locale when define gets its name again", async () => {
    const first = { months: en.months, weekdays: en.weekdays, ordinal: en.ordinal, weekStart: 1 };
    const second = { ...first, weekStart: 3 };

    yuga.define({ locales: { "replaced-locale": <never>first } });

    const french = await yuga.locale("replaced-locale");

    expect(french("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-13");

    yuga.define({ locales: { "replaced-locale": <never>second } });

    // NOTE: The instances look the locale up by name, the new data is read from then on.
    expect(french("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-15");
  });

  it("should merge a partial locale of define over the locale of its name", async () => {
    expect(yuga.define({ locales: { "de-at": <never>{ weekStart: 2 } } })).toBeNull();

    const austrian = await yuga.locale("de-at");

    expect(austrian.locale()).toBe("de-at");
    expect(austrian("2024-05-15").format("dddd")).toBe("Mittwoch");
    expect(austrian("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-14");
  });

  it("should ignore the garbage define gets, and never throw", async () => {
    const before = Object.keys(locales);

    for (const garbage of [<never>null, <never>5, <never>"fr", <never>[], <never>new Map()])
      expect(() => yuga.define({ locales: { "garbage-locale": garbage } })).not.toThrow();

    expect(() => yuga.define({ locales: <never>null })).not.toThrow();
    expect(() => yuga.define({ locales: <never>5 })).not.toThrow();
    expect(() => yuga.define({ locales: <never>"fr" })).not.toThrow();
    expect(() => yuga.define(<never>null)).not.toThrow();
    expect(() => yuga.define(<never>undefined)).not.toThrow();
    expect(() => yuga.define({})).not.toThrow();
    expect(yuga.define({ unknown: { a: 1 } } as never)).toBeNull();
    expect(Object.keys(locales)).toEqual(before);
    expect(await yuga.locale("garbage-locale")).toBe(yuga);
  });

  it("should make the view of the locales read-only", () => {
    const view = <Record<string, Partial<(typeof yuga.locales)[string]>>>yuga.locales;
    const english = yuga.locales["en"];

    expect(() => {
      view["en"] = {};
    }).toThrow(TypeError);
    expect(() => {
      delete view["en"];
    }).toThrow(TypeError);
    expect(() => {
      (<typeof view>yuga.Ls)["en"] = {};
    }).toThrow(TypeError);
    expect(() => Object.defineProperty(view, "xx-view", { value: {} })).toThrow(TypeError);
    expect(() => Object.setPrototypeOf(view, null)).toThrow(TypeError);
    expect(yuga.locales["en"]).toBe(english);
    expect(yuga.locales["xx-view"]).toBeUndefined();
    expect(yuga.Ls).toBe(yuga.locales);
  });

  it("should register a locale object by its name in lowercase", () => {
    const custom = { ...en, name: "en-GB", weekStart: 3 };

    expect(locale("en-GB", custom)).toBe("en-gb");
    expect(locales["en-gb"]).toBe(custom);
    expect(yuga("2024-05-15").locale("en-GB").startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-15"
    );
    delete locales["en-gb"];
  });

  it("should read the names of define in any casing", async () => {
    const custom = { months: en.months, weekdays: en.weekdays, ordinal: en.ordinal };

    yuga.define({ locales: { Custom: custom } });

    expect(locales["custom"]?.months).toEqual(en.months);
    expect((await yuga.locale("CUSTOM")).locale()).toBe("custom");
    expect(yuga.locale()).toBe("en");
  });

  it("should register locale objects by name, overriding Intl", () => {
    const custom = { ...en, name: "fr-ca", weekStart: 3 };

    expect(locale("fr-CA", custom)).toBe("fr-ca");
    expect(locales["fr-ca"]).toBe(custom);
    expect(yuga.locale()).toBe("en");
  });

  it.each([
    ["en", 0],
    ["en-US", 0],
    ["en-GB", 1],
    ["fr", 1],
    ["de", 1],
    ["he", 0],
    ["ar", 6],
    ["ar-EG", 6],
  ])("should read the week start of %s from Intl", (name, weekStart) => {
    expect(locales[locale(name) ?? ""]?.weekStart ?? 0).toBe(weekStart);
  });

  it.each([
    ["en-US", 1],
    ["en-GB", 4],
    ["fr", 4],
    ["de", 4],
    ["he", 1],
    ["ar", 1],
    ["ja", 1],
  ])("should read the year start of %s the same as Moment.js's", (name, yearStart) => {
    const resolved = locales[locale(name) ?? ""];
    const data = moment.localeData(name.toLowerCase());
    const [dow, doy] = [data.firstDayOfWeek(), data.firstDayOfYear()];

    expect(resolved?.yearStart).toBe(yearStart);
    // NOTE: Moment.js's first week contains January `7 + dow - doy`.
    expect(7 + dow - doy).toBe(yearStart);
  });

  it("should use narrow weekday names only when they are distinct", () => {
    locale("ja");
    locale("en-US");

    expect(locales["ja"]?.weekdaysMin).toEqual(["日", "月", "火", "水", "木", "金", "土"]);
    expect(locales["en-us"]?.weekdaysMin).toEqual(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]);
  });

  it("should read the meridiem from Intl, uppercase for A and lowercase for a", () => {
    locale("en-GB");
    locale("ar");

    expect(yuga("2024-05-15 09:00").locale("en-gb").format("A a")).toBe("AM am");
    expect(yuga("2024-05-15 12:00").locale("en-gb").format("A a")).toBe("PM pm");
    expect(yuga("2024-05-15 09:00").locale("ar").format("A")).toBe("ص");
    expect(yuga("2024-05-15 23:00").locale("ar").format("a")).toBe("م");
  });

  it.each([
    ["es-US", "P.M."],
    ["es-419", "P.M."],
    ["es-BR", "P.M."],
    ["pt-MO", "P.M."],
    ["pt-MZ", "P.M."],
    ["nl-NL", "P.M."],
    ["th-TH", "PM"],
    ["ta-IN", "PM"],
    ["hi-IN", "PM"],
    ["hi-Latn", "PM"],
    ["ps-PK", "غ.و."],
    ["hi-Latn-IN", "PM"],
    ["sd-Arab-IN", "شام"],
  ])("should write the day period of the variant %s as CLDR does", async (name, text) => {
    // NOTE: The text is CLDR's with the word packs loaded, an engine's own data differs (Apple's).
    expect((await packed(yuga, name))("2027-12-31 13:05").locale(name).format("A")).toBe(text);
  });

  it("should leave a script's day period to the engine, not the language's text", () => {
    expect(yuga("2027-12-31 13:05").locale("zh-Hant").format("A")).toBe("下午");
  });

  it("should read AM and PM where an engine names the day periods at midnight and noon", () => {
    // NOTE: Apple's ICU (Safari) gives Chinese (and Hindi) a named period at 0:00 ("night") and at
    // 12:00 ("noon"), and the 12-hour marks at other hours.
    const original = Intl.DateTimeFormat.prototype.formatToParts;
    const spy = vi
      .spyOn(Intl.DateTimeFormat.prototype, "formatToParts")
      .mockImplementation(function (this: Intl.DateTimeFormat, date) {
        const hour = new Date(date!).getHours();
        const parts = original.call(this, date);

        for (const part of parts)
          if (part.type === "dayPeriod" && (hour === 0 || hour === 12))
            part.value = hour === 0 ? "night" : "noon";

        return parts;
      });

    try {
      locale("zh-CN");
      const at = (time: string) => yuga(`2024-05-15 ${time}`).locale("zh-cn");

      expect(at("09:00").format("A")).toBe("上午");
      expect(at("00:00").format("A")).toBe("上午");
      expect(at("12:00").format("A")).toBe("下午");
      expect(at("15:00").format("a")).toBe("下午");
    } finally {
      spy.mockRestore();
    }
  });

  it("should only have ordinal suffixes in English", () => {
    locale("en-AU");
    locale("fr");

    expect(locales["en-au"]?.ordinal(22)).toBe("22nd");
    expect(locales["fr"]?.ordinal(1)).toBe("1");
  });

  it("should read the names out of Intl", () => {
    locale("fr");

    expect(locales["fr"]).toMatchObject({
      name: "fr",
      months: [
        "janvier",
        "février",
        "mars",
        "avril",
        "mai",
        "juin",
        "juillet",
        "août",
        "septembre",
        "octobre",
        "novembre",
        "décembre",
      ],
      monthsShort: [
        "janv.",
        "févr.",
        "mars",
        "avr.",
        "mai",
        "juin",
        "juil.",
        "août",
        "sept.",
        "oct.",
        "nov.",
        "déc.",
      ],
      weekdays: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
      weekdaysShort: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."],
      weekdaysMin: ["di", "lu", "ma", "me", "je", "ve", "sa"],
      weekStart: 1,
    });
  });

  it("should format with Intl locales", () => {
    locale("en-US");

    expect(yuga("2024-05-15 13:00").locale("en-us").format("dddd, MMMM Do YYYY h A")).toBe(
      "Wednesday, May 15th 2024 1 PM"
    );
  });
});

/**
 * The month names used in a date (Russian's genitive "15 мая" next to the standalone "май"),
 * Day.js's `months.f` and `months.s`.
 */
describe("month names in a date", () => {
  const dayjsLocales = { ru, pl, cs, uk };

  it.each([
    ["ru", "января", "январь", "янв.", "янв."],
    ["pl", "stycznia", "styczeń", undefined, "sty"],
    ["cs", "ledna", "leden", undefined, "led"],
    ["uk", "січня", "січень", undefined, "січ."],
  ])("should read the names of %s out of Intl", (name, inDate, standalone, shortInDate, short) => {
    const resolved = locales[locale(name) ?? ""]!;

    expect(resolved.$months?.[0]).toBe(inDate);
    expect(resolved.months[0]).toBe(standalone);
    expect(resolved.$monthsShort?.[0]).toBe(shortInDate);
    expect(resolved.monthsShort?.[0]).toBe(short);
  });

  it.each(["en-us", "fr", "de", "ja", "he"])(
    "should only keep the names in a date of %s when they differ (and aren't numbers)",
    (name) => {
      const resolved = locales[locale(name) ?? ""]!;

      expect(resolved.$months).toBeUndefined();
      // NOTE: German's short months in a date have a period (`15. Jan.`), Japanese's are numbers.
      expect(resolved.$monthsShort).toEqual(
        name === "de"
          ? [
              "Jan.",
              "Feb.",
              "März",
              "Apr.",
              "Mai",
              "Juni",
              "Juli",
              "Aug.",
              "Sept.",
              "Okt.",
              "Nov.",
              "Dez.",
            ]
          : undefined
      );
    }
  );

  it("should not spread the names in a date into custom locales", () => {
    locale("ru");

    const custom = { ...locales["ru"]!, name: "custom-ru" };

    yuga.define({ locales: { "custom-ru": custom } });

    expect(Object.keys(custom)).not.toContain("$months");
    expect(yuga("2024-05-15").locale("custom-ru").format("D MMMM")).toBe("15 май");
  });

  it("should use the names in a date a custom locale supplies", () => {
    const months = Array.from({ length: 12 }, (_, index) => `month${index + 1}`);
    const custom: Types.Locale = {
      name: "custom-in-date",
      months,
      monthsShort: months.map((name) => name.replace("month", "m")),
      $months: months.map((name) => `of ${name}`),
      $monthsShort: months.map((name) => name.replace("month", "of m")),
      weekdays: yuga.en.weekdays,
      ordinal: String,
    };

    yuga.define({ locales: { [custom.name]: <never>custom } });

    const day = yuga("2024-05-15").locale("custom-in-date");

    expect(day.format("D MMMM")).toBe("15 of month5");
    expect(day.format("D MMM")).toBe("15 of m5");
    // NOTE: The standalone names without a day before the month.
    expect(day.format("MMMM YYYY")).toBe("month5 2024");
    expect(day.format("MMM")).toBe("m5");
    // NOTE: A custom locale's are its own properties, a spread keeps them.
    expect(Object.keys({ ...custom })).toContain("$months");
  });

  it("should use the own names of a locale that inherits from another, in any depth", () => {
    locale("ru");

    const russian = locales["ru"]!;
    const months = [..."ABCDEFGHIJKL"];
    const names = { value: months, enumerable: true };
    const child = <Types.Locale>Object.create(russian, { months: names, monthsShort: names });
    const grandchild = <Types.Locale>Object.create(Object.create(child) as object);

    class Own {
      readonly #months = months;

      get months(): string[] {
        return this.#months;
      }

      get monthsShort(): string[] {
        return this.#months;
      }
    }

    Object.setPrototypeOf(Own.prototype, russian);

    for (const [name, object] of [
      ["inherits-child", child],
      ["inherits-grandchild", grandchild],
      ["inherits-class", <Types.Locale>(<object>new Own())],
    ] as const) {
      yuga.define({ locales: { [name]: object } });

      const day = yuga("2024-09-15").locale(name);

      expect([day.format("D MMMM"), day.format("D MMM")]).toEqual(["15 I", "15 I"]);
      expect(yuga("15 I 2024", "D MMMM YYYY", name).month).toBe(9);
    }

    // NOTE: A list it doesn't give stays as inherited, both forms.
    const short = <Types.Locale>Object.create(russian, { monthsShort: names });

    yuga.define({ locales: { "inherits-short": short } });

    const day = yuga("2024-09-15").locale("inherits-short");

    expect([day.format("D MMM"), day.format("D MMMM")]).toEqual(["15 I", "15 сентября"]);

    const plain = <Types.Locale>Object.create(russian);

    yuga.define({ locales: { "inherits-nothing": plain } });

    expect(yuga("2024-09-15").locale("inherits-nothing").format("D MMMM")).toBe("15 сентября");
    expect(yuga("2024-09-15").locale("ru").format("D MMMM")).toBe("15 сентября");
  });

  it("should keep the names in a date that are given with or over the months", () => {
    const months = Array.from({ length: 12 }, (_, at) => `m${at + 1}`);
    const names = { value: months, enumerable: true };
    const inDateNames = { value: months.map((name) => `of ${name}`), enumerable: true };
    const root = <Types.Locale>(<object>{ name: "x", weekdays: yuga.en.weekdays, ordinal: String });
    const both = <Types.Locale>Object.create(root, { months: names, $months: inDateNames });
    const over = <Types.Locale>(
      Object.create(Object.create(root, { months: names }), { $months: inDateNames })
    );
    const frozen = <Types.Locale>Object.freeze(Object.create(over, { months: names }));

    yuga.define({ locales: { "dates-both": both, "dates-over": over, "dates-frozen": frozen } });

    for (const name of ["dates-both", "dates-over", "dates-frozen"]) {
      expect(yuga("2024-09-15").locale(name).format("D MMMM")).toBe("15 of m9");
    }
  });

  it("should write nothing to a locale that inherits, frozen or not", () => {
    locale("ru");

    const russian = locales["ru"]!;
    const months = [..."ABCDEFGHIJKL"];
    const names = { value: months, enumerable: true };
    const nothing = <Types.Locale>Object.create(russian);
    const frozen = <Types.Locale>Object.freeze(Object.create(russian, { months: names }));
    const frozenNothing = <Types.Locale>Object.freeze(Object.create(russian));

    yuga.define({
      locales: { "w-nothing": nothing, "w-frozen": frozen, "w-frozen-nothing": frozenNothing },
    });

    const day = yuga("2024-09-15");

    expect(day.locale("w-nothing").format("D MMMM")).toBe("15 сентября");
    expect(day.locale("w-frozen-nothing").format("D MMMM")).toBe("15 сентября");
    expect(day.locale("w-frozen").format("D MMMM")).toBe("15 I");
    expect(Object.getOwnPropertyNames(nothing)).toEqual([]);
  });

  it("should let the names in a date be assigned, and keep a getter of them", () => {
    locale("ru");

    const russian = locales["ru"]!;
    const months = [..."ABCDEFGHIJKL"];
    const child = <Types.Locale>(
      Object.create(russian, { months: { value: months, enumerable: true } })
    );

    class Genitive {
      months = months;

      get $months(): string[] {
        return this.months.map((name) => `of ${name}`);
      }
    }

    Object.setPrototypeOf(Genitive.prototype, russian);
    yuga.define({
      locales: { "w-child": child, "w-class": <Types.Locale>(<object>new Genitive()) },
    });

    expect(yuga("2024-09-15").locale("w-class").format("D MMMM")).toBe("15 of I");

    Object.assign(child, { $months: months.map((name) => `x${name}`) });

    expect(yuga("2024-09-15").locale("w-child").format("D MMMM")).toBe("15 xI");

    const grandchild = <Types.Locale>Object.create(child);

    Object.assign(grandchild, { $months: months });
    yuga.define({ locales: { "w-grandchild": grandchild } });

    expect(yuga("2024-09-15").locale("w-grandchild").format("D MMMM")).toBe("15 I");
  });

  it("should use the names assigned to a locale that inherits from another", () => {
    locale("uk");
    locale("te");

    const own = Array.from({ length: 12 }, (_, month) => `Own ${month + 1}`);
    // NOTE: No other test reads it: its names aren't built when they are assigned over.
    const before = <Types.Locale>Object.create(yuga.locales["te"]!);

    before.months = own;
    yuga.define({ locales: { "w-assigned": before } });
    expect(yuga("2024-09-15").locale("w-assigned").format("D MMMM")).toBe("15 Own 9");

    // NOTE: Assigned after the names were read, and a frozen parent.
    const after = <Types.Locale>Object.create(Object.freeze(Object.create(locales["uk"]!)));

    expect(after.months).toEqual(locales["uk"]!.months);
    after.months = own;
    expect(after.months).toEqual(own);
    expect(locales["uk"]!.months).not.toEqual(own);
    yuga.define({ locales: { "w-assigned-after": after } });
    expect(yuga("2024-09-15").locale("w-assigned-after").format("D MMMM")).toBe("15 Own 9");
  });

  it("should use the names in a date assigned to a locale", () => {
    locale("pl");

    const child = <Types.Locale & { $months?: string[] }>Object.create(locales["pl"]!);
    const inherited = child.$months;

    child.$months = Array.from({ length: 12 }, (_, month) => `Date ${month + 1}`);
    yuga.define({ locales: { "w-in-date": child } });

    expect(yuga("2024-09-15").locale("w-in-date").format("D MMMM")).toBe("15 Date 9");
    expect(yuga("2024-09-15").locale("pl").format("D MMMM")).toBe(`15 ${inherited![8]!}`);
  });

  const inDate = ["D MMMM YYYY", "DD MMMM", "D [г.] MMMM", "MMMM", "MMMM D", "MMMM YYYY"];
  const withWeekday = [...inDate, "dddd, D MMMM YYYY, HH:mm"];

  it.each([
    ["ru", withWeekday, withWeekday],
    // NOTE: Day.js's and Moment.js's `pl` only use the genitive after `D` and a space (see below).
    ["pl", withWeekday.filter(noEscapes), inDate.filter(noEscapes)],
    // NOTE: Day.js's `uk` weekdays differ (`п’ятниця`, see the table below).
    ["uk", withWeekday, inDate],
  ] as const)(
    "should use them after a day, the same as Day.js's and Moment.js's %s",
    (name, momentTemplates, dayjsTemplates) => {
      for (let month = 1; month <= 12; month += 1) {
        const date = `2024-${pad(month)}-15`;

        for (const template of momentTemplates) {
          expect(yuga(date).locale(name).format(template)).toBe(
            moment(date).locale(name).format(template)
          );
        }
        for (const template of dayjsTemplates) {
          expect(yuga(date).locale(name).format(template)).toBe(
            dayjs(date).locale(dayjsLocales[name]).format(template)
          );
        }
      }
    }
  );

  // NOTE: Intl's pl has no period after the day ("15 stycznia 2024").
  it.each([
    ["cs", "D. MMMM YYYY"],
    ["sk", "D. MMMM YYYY"],
    ["de", "D. MMMM YYYY"],
    ["pl", "D MMMM YYYY"],
  ])("should use them after a day and a period, the same as Intl in %s", (name, template) => {
    const options = <const>{ day: "numeric", month: "long", year: "numeric" };

    for (let month = 1; month <= 12; month += 1) {
      const date = new Date(2024, month - 1, 15);
      const intl = new Intl.DateTimeFormat(name, options)
        .formatToParts(date)
        .map(({ type, value }) => (type === "literal" ? value.replace(/\s/g, " ") : value))
        .join("");

      expect(yuga(date).locale(name).format(template)).toBe(intl);
    }
  });

  it.each([
    ["ru", "DD.MMM", "15.май"],
    ["ru", "DD.MM", "15.05"],
    ["ru", "D MMMM", "15 мая"],
    // NOTE: Intl's short months of uk end with a period (see the table below), so no `DD.MMM`.
    ["uk", "DD.MM", "15.05"],
    ["uk", "D MMMM", "15 травня"],
  ] as const)("should keep Day.js's %s result for %s", (name, template, expected) => {
    const dayjsLocale = dayjsLocales[name];

    expect(yuga("2024-05-15").locale(name).format(template)).toBe(
      dayjs("2024-05-15").locale(dayjsLocale).format(template)
    );
    expect(yuga("2024-05-15").locale(name).format(template)).toBe(expected);
  });

  it.each(["ru", "uk"] as const)("should differ from Day.js's %s only after `D.`", (name) => {
    expect(yuga("2024-05-15").locale(name).format("D. MMMM")).toBe(
      name === "ru" ? "15. мая" : "15. травня"
    );
    expect(dayjs("2024-05-15").locale(dayjsLocales[name]).format("D. MMMM")).toBe(
      name === "ru" ? "15. май" : "15. травень"
    );
  });

  // NOTE: Moment.js's sk has no names used in a date, its cs and pl only match `D.` and a space.
  it.each(["cs", "pl"] as const)(
    "should use them after a day and a period, the same as Moment.js's %s",
    (name) => {
      for (let month = 1; month <= 12; month += 1) {
        const date = `2024-${pad(month)}-15`;

        for (const template of ["D. MMMM YYYY", "dddd, D. MMMM YYYY"]) {
          expect(yuga(date).locale(name).format(template)).toBe(
            moment(date).locale(name).format(template)
          );
        }
      }
    }
  );

  it("should use them after a day and escaped text, unlike Day.js's and Moment.js's pl", () => {
    expect(yuga("2024-05-15").locale("pl").format("D [r.] MMMM")).toBe("15 r. maja");
    expect(moment("2024-05-15").locale("pl").format("D [r.] MMMM")).toBe("15 r. maj");
    expect(dayjs("2024-05-15").locale(pl).format("D [r.] MMMM")).toBe("15 r. maj");
  });

  it("should use them for every month of the template, the same as Day.js", () => {
    // NOTE: Day.js tests its regex against the whole template.
    expect(yuga("2024-05-15").locale("ru").format("MMMM, D MMMM")).toBe(
      dayjs("2024-05-15").locale(ru).format("MMMM, D MMMM")
    );
    expect(yuga("2024-05-15").locale("ru").format("MMMM, D MMMM")).toBe("мая, 15 мая");
  });

  it("should use them for short months after a day, the same as Day.js's ru", async () => {
    // NOTE: The word pack has CLDR's short months of a date where an engine's data differs.
    const loaded = await packed(yuga, "ru");

    expect(loaded("2024-05-15").locale("ru").format("D MMM")).toBe("15 мая");
    expect(loaded("2024-05-15").locale("ru").format("MMM")).toBe("май");
    expect(dayjs("2024-05-15").locale(ru).format("D MMM")).toBe("15 мая");
    expect(dayjs("2024-05-15").locale(ru).format("MMM")).toBe("май");
    // NOTE: Intl abbreviates June in a date (CLDR's "июн.", every engine), Day.js doesn't.
    expect(loaded("2024-06-15").locale("ru").format("D MMM")).toBe("15 июн.");
    expect(dayjs("2024-06-15").locale(ru).format("D MMM")).toBe("15 июня");
  });

  it("should use them after an ordinal (Moment.js), Day.js's `advancedFormat` doesn't", () => {
    expect(yuga("2024-05-15").locale("ru").format("Do MMMM")).toBe("15 мая");
    expect(moment("2024-05-15").locale("ru").format("Do MMMM")).toBe("15-го мая");
    expect(dayjs("2024-05-15").locale(ru).format("Do MMMM")).toBe("15 май");
  });

  it("should use them in Czech, the same as Moment.js (Day.js's cs has no genitive)", () => {
    expect(yuga("2024-05-15").locale("cs").format("D MMMM YYYY")).toBe("15 května 2024");
    expect(moment("2024-05-15").locale("cs").format("D MMMM YYYY")).toBe("15 května 2024");
    expect(dayjs("2024-05-15").locale(cs).format("D MMMM YYYY")).toBe("15 květen 2024");
  });

  it("should keep English as is", () => {
    expect(yuga("2024-05-15").format("D MMMM YYYY, MMM")).toBe("15 May 2024, May");
  });

  it.each(["ru", "pl", "uk"] as const)(
    "should parse both forms, the same as Day.js's and Moment.js's %s",
    (name) => {
      for (let month = 0; month < 12; month += 1) {
        const date = moment([2024, month, 15]).locale(name);

        for (const [value, format] of [
          [date.format("D MMMM YYYY"), "D MMMM YYYY"],
          [`15 ${date.format("MMMM")} 2024`, "D MMMM YYYY"],
        ]) {
          const expected = `2024-${pad(month + 1)}-15`;

          expect(yuga(value, format!, name).format("YYYY-MM-DD")).toBe(expected);
          expect(moment(value, format, name).format("YYYY-MM-DD")).toBe(expected);
          // NOTE: Day.js's `customParseFormat` reads December in a date (the 24th name of
          // `months.s.concat(months.f)`) as month 24, December of the next year.
          expect(dayjs(value, format, dayjsLocales[name].name).format("YYYY-MM-DD")).toBe(
            month === 11 && value !== `15 ${date.format("MMMM")} 2024` ? "2025-12-15" : expected
          );
        }
      }
    }
  );

  it("should parse both forms of short months, the same as Day.js's and Moment.js's ru", () => {
    for (const value of ["15 мая 2024", "15 май 2024"]) {
      expect(yuga(value, "D MMM YYYY", "ru").format("YYYY-MM-DD")).toBe("2024-05-15");
      expect(dayjs(value, "D MMM YYYY", "ru").format("YYYY-MM-DD")).toBe("2024-05-15");
      expect(moment(value, "D MMM YYYY", "ru").format("YYYY-MM-DD")).toBe("2024-05-15");
    }
  });

  it("should parse Czech's genitive, the same as Moment.js (Day.js's cs has none)", () => {
    expect(yuga("15 května 2024", "D MMMM YYYY", "cs").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(moment("15 května 2024", "D MMMM YYYY", "cs").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(dayjs("15 května 2024", "D MMMM YYYY", "cs").isValid()).toBe(false);
  });
});

/**
 * Intl versus Day.js's own locale files, the templates whose output differs for any of these dates.
 * Differences are expected (and documented here) rather than forced to match.
 */
describe("Intl versus Day.js's locale files", () => {
  it.each([
    // NOTE: Intl's short months have a geresh (`ינו׳`), its weekdays are prefixed with "day" (`יום
    // ראשון`) and Day.js's `weekdaysMin` has a typo (`ו` rather than `ו׳`).
    ["he", he, ["MMM", "D MMM", "dddd", "ddd", "dd"]],
    // NOTE: Day.js's ordinal is "1er".
    ["fr", fr, ["Do MMMM", "Do"]],
    // NOTE: Day.js's short names end with a period (`Jan.`, `So.`), its ordinal is "1.". Intl's short
    // months in a date have the period too (`15. Jan.`).
    ["de", de, ["Do MMMM", "MMM", "ddd", "Do"]],
    // NOTE: Intl's Monday is `الاثنين` (Day.js `الإثنين`), its short weekdays are the long ones, and
    // Day.js's meridiem reads 12:00 as `ص` (AM).
    ["ar", ar, ["dddd", "ddd", "A", "a"]],
    // NOTE: Both use the genitive after a date (`15 мая`). Day.js's `advancedFormat` replaces `Do`
    // before its locale reads the template, so `Do MMMM` is nominative (`1 январь`). Intl abbreviates
    // June and July in a date (`1 июн.`, Day.js `1 июня`), its short weekdays are 2 letters (`вс`,
    // Day.js `вск`), and Day.js's meridiem is a time of day.
    ["ru", ru, ["Do MMMM", "D MMM", "ddd", "A", "a"]],
    // NOTE: Intl abbreviates September as "Sept".
    ["en-gb", enGb, ["MMM", "D MMM"]],
    // NOTE: Both use the genitive after a date (`1 stycznia`), Day.js only after `D` and a space
    // (`Do MMMM` is `1. styczeń`). Its ordinal is "1.", its short weekdays have no period (`pon`,
    // Intl `pon.`) and its minimal ones are capitalized (`Pn`, Intl `po`).
    ["pl", pl, ["Do MMMM", "ddd", "dd", "Do"]],
    // NOTE: Day.js's `cs` has no genitive (`1 leden`, Intl `1 ledna`), its ordinal is "1." and its
    // meridiem is English (`AM`, Intl `DOP.`).
    ["cs", cs, ["D MMMM", "D MMMM YYYY", "Do MMMM", "Do", "A", "a"]],
    // NOTE: Both use the genitive after a date (`1 січня`), `Do MMMM` is nominative in Day.js (see
    // `ru`). Intl's short months end with a period (`січ.`), its apostrophe is `ʼ` (`пʼятниця`, Day.js
    // `п’ятниця`), its short weekdays are 2 letters (`пн`, Day.js `пнд`) and its meridiem is `ДП`
    // (Day.js `AM`).
    ["uk", uk, ["Do MMMM", "MMM", "D MMM", "dddd", "ddd", "A", "a"]],
  ])("should document the differences of %s", async (_, dayjsLocale, expected) => {
    const name = locale(dayjsLocale.name) ?? "";
    const intl = locales[name];
    // NOTE: The word pack has CLDR's day periods where an engine's data differs (Safari's Hebrew).
    const loaded = await packed(yuga, name);

    const differences = templates.filter((template) =>
      dates.some(
        (date) =>
          loaded(date).locale(name).format(template) !==
          dayjs(date).locale(dayjsLocale).format(template)
      )
    );

    expect(differences).toEqual(expected);
    expect(intl?.weekStart ?? 0).toBe(dayjsLocale.weekStart ?? 0);
  });
});

/**
 * Intl versus Moment.js's locale files, the templates whose output differs for any of the dates.
 */
describe("Intl versus Moment.js's locale files", () => {
  it.each([
    // NOTE: Intl's weekdays are prefixed with "day" (`יום שני`, Moment.js `שני`), its narrow names have
    // a geresh (`ב׳`, Moment.js `ב`) and Moment.js's meridiem is a time of day (`לפנות בוקר`).
    ["he", ["dddd", "ddd", "dd", "A", "a"]],
    // NOTE: Moment.js's ordinal is "1er".
    ["fr", ["Do MMMM", "Do"]],
    // NOTE: Moment.js's short names end with a period (`Jan.`, `Mo.`), its ordinal is "1.". In a date
    // Intl abbreviates September as "Sept." (Moment.js `Sep.`).
    ["de", ["Do MMMM", "MMM", "D MMM", "ddd", "Do"]],
    // NOTE: Moment.js writes Arabic-Indic digits (`١`), its Monday is `الإثنين` (Intl `الاثنين`) and its
    // short weekdays are shorter (`إثنين`).
    ["ar", ["D MMMM", "D MMMM YYYY", "Do MMMM", "MMMM D", "D MMM", "dddd", "ddd", "Do"]],
    // NOTE: Both use the genitive after a date (`1 января`). Intl abbreviates June and July in a date
    // (`1 июн.`, Moment.js `1 июня`), Moment.js's ordinal is "1-го" and its meridiem is a time of day
    // (`ночи`).
    ["ru", ["Do MMMM", "D MMM", "Do", "A", "a"]],
    // NOTE: Intl abbreviates September as "Sept".
    ["en-gb", ["MMM", "D MMM"]],
    // NOTE: Both use the genitive after a date (`1 stycznia`), Moment.js only after `D` and a space
    // (see Day.js's `pl`), its ordinal is "1.", its short weekdays have no period and its minimal ones
    // are capitalized.
    ["pl", ["Do MMMM", "ddd", "dd", "Do"]],
    // NOTE: Both use the genitive after a date (`1 ledna`), Moment.js's ordinal is "1." and its
    // meridiem is English (`AM`, Intl `DOP.`).
    ["cs", ["Do MMMM", "Do", "A", "a"]],
    // NOTE: Both use the genitive after a date (`1 січня`). Intl's short months end with a period
    // (`січ.`), Moment.js's ordinal is "1-го" and its meridiem is a time of day (`ночі`).
    ["uk", ["Do MMMM", "MMM", "D MMM", "Do", "A", "a"]],
  ])("should document the differences of %s", async (name, expected) => {
    const intl = locales[locale(name) ?? ""];
    // NOTE: The word pack has CLDR's text where an engine's data differs (Safari's Russian).
    const loaded = await packed(yuga, name);

    const differences = templates.filter((template) =>
      dates.some(
        (date) =>
          loaded(date).locale(name).format(template) !== moment(date).locale(name).format(template)
      )
    );

    expect(differences).toEqual(expected);
    expect(intl?.weekStart).toBe(moment.localeData(name).firstDayOfWeek());
  });
});

describe("meridiems in parsing", () => {
  const times = ["00:00", "11:59", "12:00", "23:59"];

  it.each(["en", "en-gb", "fr", "de", "es", "uk", "ru", "ja", "ko", "zh", "ar", "he", "hi", "el"])(
    "should read %s meridiems back",
    (name) => {
      // NOTE: With the date: a time alone is read on today's date, which may skip midnight (the
      // day Santiago springs forward).
      for (const template of ["YYYY-MM-DD hh:mm A", "YYYY-MM-DD h:mm a", "YYYY-MM-DD A h:mm"]) {
        for (const time of times) {
          const instance = yuga(`2024-05-15T${time}`).locale(name);
          const parsed = yuga(instance.format(template), template, name);

          expect(parsed.isValid()).toBe(true);
          expect(parsed.format("HH:mm")).toBe(time);
        }
      }
    }
  );

  it("should read Day.js's en meridiems the same as Day.js", () => {
    for (const value of ["10:30 AM", "10:30 PM", "12:00 AM", "12:00 PM"]) {
      expect(+yuga(`2024-05-15 ${value}`, "YYYY-MM-DD hh:mm A")).toBe(
        +dayjs(`2024-05-15 ${value}`, "YYYY-MM-DD hh:mm A")
      );
    }
  });

  it("should read meridiems case-insensitively, the same as Moment.js", () => {
    expect(yuga("10:30 pm", "hh:mm A").format("HH:mm")).toBe("22:30");
    expect(yuga("10:30 Pm", "hh:mm a").format("HH:mm")).toBe(
      moment("10:30 Pm", "hh:mm a").format("HH:mm")
    );
    expect(yuga("10:30 дп", "hh:mm A", "uk").format("HH:mm")).toBe("10:30");
  });

  it("should not read words that aren't the locale's meridiems", () => {
    expect(yuga("10:30 xx", "hh:mm A").isValid()).toBe(false);
    expect(yuga("10:30 PM", "hh:mm A", "uk").isValid()).toBe(false);
  });

  it("should read a custom locale's meridiem, the first hour with a word deciding it", () => {
    const custom = {
      ...en,
      name: "en-periods",
      meridiem: (hour: number) => (hour < 6 ? "night" : hour < 12 ? "morning" : "evening"),
    };

    locale("en-periods", custom);
    expect(yuga("05:00 night", "hh:mm A", "en-periods").format("HH:mm")).toBe("05:00");
    expect(yuga("07:00 evening", "hh:mm A", "en-periods").format("HH:mm")).toBe("19:00");
    delete locales["en-periods"];
  });
});

describe("Intl month names", () => {
  it("should name the Gregorian months in locales whose default calendar is another", () => {
    // NOTE: `fa` defaults to the Persian calendar, where January is "Dey".
    expect(yuga("2024-01-15").locale("fa").format("MMMM")).toBe("ژانویه");
    expect(yuga("2024-12-15").locale("fa").format("MMMM")).toBe("دسامبر");
  });

  it("should keep the literal that is part of a month name", () => {
    expect(yuga("2024-05-15").locale("ja").format("MMMM")).toBe("5月");
    expect(yuga("2024-05-15").locale("ja").format("MMM")).toBe("5月");
    expect(yuga("2024-05-15").locale("zh").format("MMMM")).toBe("五月");
    expect(yuga("2024-05-15").locale("ko").format("MMMM")).toBe("5월");
  });
});

describe("core without the locales addon", () => {
  // NOTE: The registry of locales is shared by every factory of the file, each test here reads a tag
  // no other one builds (a rare language) so what an earlier test built doesn't answer for it.

  it("should have no locale members", () => {
    expect((<Types.Factory<"locales">>base).locale).toBeUndefined();
    expect((<Types.Factory<"locales">>base).locales).toBeUndefined();
    expect((<Types.Factory<"locales">>base).en).toBeUndefined();
  });

  it("should read an instance with a locale option, without a locale method", () => {
    // @ts-expect-error core has no locale option
    const instance = base("2024-05-15", { locale: "fr" });

    expect(instance.isValid()).toBe(true);
    expect((<Types.Yuga<"locales">>instance).locale).toBeUndefined();
    expect((<Types.Yuga<"locales">>base("2024-05-15")).locale).toBeUndefined();
  });

  it("should never throw for what an instance can't resolve", () => {
    for (const value of ["", " ", "x-y-z-", "en_US", "\u0000", <never>null, <never>1, <never>{}]) {
      // @ts-expect-error core has no locale option
      expect(() => base("2024-05-15", { locale: value })).not.toThrow();
      // @ts-expect-error core has no locale option
      expect(base("2024-05-15", { locale: value }).isValid()).toBe(true);
    }
  });

  it("should make the locale of an instance with the addon", () => {
    const intl = valid(base.with(localesAddon));

    expect(intl("2024-05-15", { locale: "fr" }).localeName).toBe("fr");
  });

  it("should resolve English and registered locale objects with the addon", async () => {
    const custom = { ...en, name: "without-addon", weekStart: 1 };
    const intl = valid(base.with(localesAddon, formatAddon, bounds));

    try {
      // NOTE: A chosen `"en"` is another factory than one whose locale was never chosen.
      const english = await intl.locale("en");

      expect(english.locale()).toBe("en");
      expect(await english.locale("EN")).toBe(english);
      intl.define({ locales: { "without-addon": <never>custom } });
      expect((await intl.locale("without-addon")).locale()).toBe("without-addon");
      expect(intl.locale()).toBe("en");
      expect(intl("2024-05-15").locale("without-addon").localeName).toBe("without-addon");
      expect(intl("2024-05-15", { locale: "without-addon" }).startOf("week").format("D")).toBe(
        "13"
      );
    } finally {
      delete locales["without-addon"];
    }
  });

  it("should never throw for what it can't resolve with the addon", async () => {
    const intl = valid(base.with(localesAddon, formatAddon));

    for (const value of ["", " ", "x-y-z-", "en_US", "\u0000", <never>null, <never>1, <never>{}]) {
      expect(() => intl.locale(value)).not.toThrow();
      expect(() => intl("2024-05-15").locale(value)).not.toThrow();
      expect(() => intl("2024-05-15", { locale: value }).format("MMMM")).not.toThrow();
    }
  });

  // NOTE: Locales every engine has data for: Chromium's ICU has no Welsh, Basque, Galician or Interlingua, so
  // `Intl` falls back to English for them there.
  it("should build the same tags with the addon", async () => {
    const intl = valid(base.with(localesAddon));

    expect((await intl.locale("pt")).locale()).toBe("pt");
    expect(intl.locale()).toBe("en");
    expect(intl("2024-05-15").locale("ja").localeName).toBe("ja");
    expect(intl("2024-05-15", { locale: "uk" }).localeName).toBe("uk");
    // NOTE: Registered locales are shared by every factory, so this one is deleted again for the tests that read it.
    intl.define({ locales: { nl: <never>{ weekStart: 3 } } });
    expect((await intl.locale("nl")).locale()).toBe("nl");
    expect(locales["nl"]?.weekStart).toBe(3);
    // NOTE: The day periods of nl are read from Intl later (CLDR's, with the word pack).
    delete locales["nl"];
    expect((await intl.locale("en")).locale()).toBe("en");
  });
});

// NOTE: Safari on macOS has Apple's data, these are CLDR's text, the same in every engine (#444).
const at = (iso: string, name: string, template: string) =>
  yuga.utc(iso).locale(name).format(template);

// NOTE: CLDR's day periods are in the word packs (an engine's data differs, Apple's).
const withPack = async (iso: string, name: string, template: string) =>
  (await packed(yuga, name)).utc(iso).locale(name).format(template);

describe("the same text in every engine (#444)", () => {
  it.each([
    ["he", "AM", "PM"],
    ["hi", "AM", "PM"],
    ["nl", "A.M.", "P.M."],
    ["nb", "A.M.", "P.M."],
    ["el", "Π.Μ.", "Μ.Μ."],
    ["zh", "上午", "下午"],
  ])("should read the day period of %s as %s and %s", async (name, morning, afternoon) => {
    expect(await withPack("2024-06-15T09:00:00", name, "A")).toBe(morning);
    expect(await withPack("2024-06-15T15:00:00", name, "A")).toBe(afternoon);
    expect(await withPack("2024-06-15T00:30:00", name, "A")).toBe(morning);
    expect(await withPack("2024-06-15T12:30:00", name, "A")).toBe(afternoon);
  });

  it.each([
    ["en-CA", "a.m.", "p.m."],
    ["en-IE", "am", "pm"],
    ["es-MX", "a.m.", "p.m."],
    ["es-CL", "a. m.", "p. m."],
    // NOTE: CLDR's regions of `es-419` write `a.m.` (`es-MX`) and others write the language's.
    ["es-GT", "a. m.", "p. m."],
    ["es-AR", "a. m.", "p. m."],
    ["es-419", "a.m.", "p.m."],
    ["fr-MA", "am", "pm"],
    ["pt-PT", "a.m.", "p.m."],
    ["pt-AO", "a.m.", "p.m."],
    ["bs", "a. m.", "p. m."],
    ["kk-Arab", "ت د", "ت ك"],
    ["ta", "am", "pm"],
    ["bg", "am", "pm"],
    ["lv", "priekšp.", "pēcp."],
  ])(
    "should read the lowercase day periods of %s as %s and %s",
    async (name, morning, afternoon) => {
      expect((await withPack("2024-03-05T00:00:00", name, "a")).replace(/\u00a0/g, " ")).toBe(
        morning
      );
      expect((await withPack("2024-07-04T12:30:45", name, "a")).replace(/\u00a0/g, " ")).toBe(
        afternoon
      );
    }
  );
  // cspell:enable

  it("should write the lowercase day period of nl, nb and el with their periods", async () => {
    expect(await withPack("2024-06-15T09:00:00", "nl", "a")).toBe("a.m.");
    expect(await withPack("2024-06-15T15:00:00", "nb", "a")).toBe("p.m.");
    expect(await withPack("2024-06-15T15:00:00", "el", "a")).toBe("μ.μ.");
  });

  // NOTE: Node.js writes none for the 12-hour pattern of `fr-CM`, Safari's data a flexible one.
  it("should not throw for a locale whose 12-hour pattern has no day period, fr-CM", () => {
    expect(at("2024-06-15T15:00:00", "fr-CM", "a A")).not.toMatch(/\bpm\b/i);
  });

  it("should write the day periods of en-IE as am and pm, without Chromium's dots", async () => {
    expect(await withPack("2024-06-15T09:00:00", "en-IE", "a A")).toBe("am AM");
    expect(await withPack("2024-06-15T15:00:00", "en-IE", "a A")).toBe("pm PM");
  });

  // cspell:disable
  it.each([
    ["es-CL", "D MMM", "31 dic"],
    ["es-CL", "MMM", "dic."],
    ["ca", "D MMM", "31 de des."],
    ["ca", "ddd", "dv."],
    // NOTE: Regions and variants have a pack of their own, the same words.
    ["ca-AD", "ddd", "dv."],
    ["ca-ES-valencia", "D MMM", "31 de des."],
    ["ru-BY", "dd", "пт"],
    ["ru-KZ", "ddd", "пт"],
    ["el-CY", "MMMM", "Δεκεμβρίου"],
    ["el-polyton", "MMMM", "Δεκεμβρίου"],
    ["gu", "MMM", "ડિસે"],
    ["gu", "MMMM", "ડિસેમ્બર"],
    ["bn", "MMMM", "ডিসেম্বর"],
  ])("should write %s's %s in CLDR's words", async (name, template, text) => {
    expect(await withPack("2027-12-31T13:05:09", name, template)).toBe(text);
  });

  it("should write the short weekdays of ru in lowercase and ar's as its long ones", async () => {
    expect(await withPack("2027-12-31T13:05:09", "ru", "dddd ddd dd")).toBe("пятница пт пт");
    expect(await withPack("2027-12-31T13:05:09", "ar", "dddd ddd")).toBe("الجمعة الجمعة");
  });

  it("should write the months of el in the genitive, standalone too", async () => {
    expect(await withPack("2027-12-31T13:05:09", "el", "MMMM")).toBe("Δεκεμβρίου");
    expect(await withPack("2027-12-31T13:05:09", "el", "D MMMM")).toBe("31 Δεκεμβρίου");
  });

  it("should abbreviate March, June and July of ru in a date", async () => {
    expect(await withPack("2024-03-15", "ru", "D MMM")).toBe("15 мар.");
    expect(await withPack("2024-06-15", "ru", "D MMM")).toBe("15 июн.");
    expect(await withPack("2024-07-15", "ru", "D MMM")).toBe("15 июл.");
    expect(await withPack("2024-05-15", "ru", "D MMM")).toBe("15 мая");
  });

  it("should write September of en-gb as Sept", async () => {
    expect(await withPack("2024-09-15", "en-gb", "MMM D MMM")).toBe("Sept 15 Sept");
  });
});

// NOTE: A module is evaluated once: the loader returns the same pack every time.
// NOTE: The warnings about a tag: probes of other tests may still be running, they are not this one's.
const about = (warn: { mock: { calls: string[][] } }, tag: string) =>
  warn.mock.calls.map(([message]) => String(message)).filter((text) => text.includes(`"${tag}"`));

// NOTE: Each test makes the factory it needs (a factory is cached by its addons, so a test that
// registers or reads the shared registry cleans up after itself).
const make = () =>
  valid(
    base.with(
      localesAddon,
      bounds,
      formatAddon,
      localizedFormat,
      defineAddon<undefined>({
        id: "make",
        install() {},
      })
    )
  );

// NOTE: A pack the engine's text doesn't have, so what a factory prints shows whether it has it.
const marked = <Types.WordsPack>{
  kind: "words",
  tag: "th",
  weekdaysShort: ["A", "B", "C", "D", "E", "F", "G"],
};
const markedPack = <Types.LocalePack>{ tag: "th", packs: [marked] };

describe("a pack over names a factory without it read first", () => {
  const date = "2027-12-31T13:05:09";
  // NOTE: Marked names no engine has, `weekdaysMin` is read from the short ones.
  const names = <Types.WordsPack>{
    kind: "words",
    tag: "ru",
    weekdaysShort: ["Aa", "Bb", "Cc", "Dd", "Ee", "Ff", "Gg"],
  };

  it("should write the narrow weekdays of the pack, not the engine's read before", () => {
    const plain = make();

    expect(plain.utc(date).locale("ru").format("dd")).not.toBe("Ff");

    const loaded = plain.locale("ru", [names]);

    expect(checked(loaded.utc(date)).locale("ru").format("ddd dd")).toBe("Ff Ff");
    expect(plain.utc(date).locale("ru").format("dd")).not.toBe("Ff");
  });

  it("should write the months of el in a date as the pack's, not the engine's read before", async () => {
    const plain = make();

    expect(plain.utc(date).locale("el").format("MMMM D MMMM")).toMatch(/Δεκ/);
    expect((await packed(plain, "el")).utc(date).locale("el").format("MMMM D MMMM")).toBe(
      "Δεκεμβρίου 31 Δεκεμβρίου"
    );
  });
});

describe("yuga.locale, a tag, a pack or packs", () => {
  it("should choose a locale by tag synchronously, with the engine's text", () => {
    const intl = make();
    const french = intl.locale("fr");

    expect(french).not.toBeInstanceOf(Promise);
    expect(french.locale()).toBe("fr");
    expect(french("2024-05-15").localeName).toBe("fr");
    expect(intl.locale()).toBe("en");
  });

  it("should give a factory the packs of a locale in one call, with the default export of its module", () => {
    const intl = make();
    const app = intl.locale(markedPack);

    expect(app.locale()).toBe("th");
    expect(checked(app("2027-12-31")).format("ddd")).toBe("F");
  });

  it("should give each language the packs it was given, whatever factories were made before", () => {
    const intl = make();
    const ex = { kind: "words", tag: "fr", months: Array<string>(12).fill("ex") };
    const why = { kind: "words", tag: "fr", months: Array<string>(12).fill("why") };
    const monthsOf = (factory: typeof intl): string[] =>
      ["fr-SN", "fr-ML"].map((tag) => factory("2024-01-05").locale(tag).format("MMMM"));
    const first = intl.locale("fr-SN", [ex]).locale("fr-ML", [why]);
    const swapped = intl.locale("fr-SN", [why]).locale("fr-ML", [ex]);

    expect(monthsOf(first)).toEqual(["ex", "why"]);
    expect(monthsOf(swapped)).toEqual(["why", "ex"]);
    expect(intl.locale("fr-SN", [ex]).locale("fr-ML", [why])).toBe(first);
  });

  it("should use the packs of a tag in the order they were given", () => {
    const intl = make();
    const un = { kind: "words", tag: "fr", months: Array<string>(12).fill("un") };
    const deux = { kind: "words", tag: "fr", months: Array<string>(12).fill("deux") };
    const monthOf = (factory: typeof intl): string => factory("2024-01-05").format("MMMM");
    const first = intl.locale("fr", [un]).locale("fr", [deux]);
    const swapped = intl.locale("fr", [deux]).locale("fr", [un]);

    expect([first, swapped].map(monthOf)).toEqual(["deux", "un"]);
    expect(intl.locale("fr", [un]).locale("fr", [deux])).toBe(first);
  });

  it("should be the same factory when given a pack that is already its tag's last", () => {
    const intl = make();
    const un = { kind: "words", tag: "fr", months: Array<string>(12).fill("un") };
    const zwei = { kind: "words", tag: "de", months: Array<string>(12).fill("zwei") };
    const french = intl.locale("fr", [un]);
    const both = french.locale("de", [zwei]).locale("fr", [un]);

    expect(french.locale("fr", [un])).toBe(french);
    expect(both.locale("fr", [un])).toBe(both);
    expect(both.locale("de", [zwei]).locale("fr", [un])).toBe(both);
  });

  it("should return to the same factory when switching back and forth between languages", () => {
    const intl = make();
    const french = [{ kind: "words", tag: "fr", months: Array<string>(12).fill("un") }];
    const german = [{ kind: "words", tag: "de", months: Array<string>(12).fill("zwei") }];
    const spanish = [{ kind: "words", tag: "es", months: Array<string>(12).fill("tres") }];
    const all = intl.locale("fr", french).locale("de", german).locale("es", spanish);

    expect(all.locale("fr", french).locale("es", spanish)).toBe(all);
    expect(all.locale("de", german).locale("fr", french).locale("es", spanish)).toBe(all);
    expect(intl.locale("de", german).locale("fr", french).locale("es", spanish)).toBe(all);
  });

  it("should apply an earlier pack of a tag again when it is given again", () => {
    const intl = make();
    const un = { kind: "words", tag: "fr", months: Array<string>(12).fill("un") };
    const deux = { kind: "words", tag: "fr", months: Array<string>(12).fill("deux") };
    const again = intl.locale("fr", [un]).locale("fr", [deux]).locale("fr", [un]);

    expect(checked(again("2024-01-05")).format("MMMM")).toBe("un");
  });

  it("should use a ready-made pack and a hand-picked one in the order they were given", () => {
    const intl = make();
    const mine = { kind: "words", tag: "el", months: Array<string>(12).fill("mien") };
    const monthOf = (factory: typeof intl): string => factory("2024-01-05").format("MMMM");
    const last = valid(intl.locale(elPack).locale("el", [mine]));
    const first = valid(intl.locale("el", [mine]).locale(elPack));

    expect([last, first].map(monthOf)).toEqual(["mien", monthOf(valid(intl.locale(elPack)))]);
  });

  it("should take the module namespace of a locale as well, what an import() returns", () => {
    const intl = make();
    const app = intl.locale({ default: markedPack });

    expect(app.locale()).toBe("th");
    expect(checked(app("2027-12-31")).format("ddd")).toBe("F");
  });

  it("should give a factory the packs of some kinds in an array", () => {
    const intl = make();
    const app = intl.locale("th", [marked]);

    expect(app.locale()).toBe("th");
    expect(checked(app("2027-12-31")).format("ddd")).toBe("F");
    expect(checked(make().locale("th", [])("2027-12-31")).format("ddd")).not.toBe("F");
  });

  it("should ignore a pack of a kind the factory has no addon for, and never throw", () => {
    const intl = valid(base.with(localesAddon, bounds));
    const app = intl.locale("fr", [frRange, frDuration, frRecurrence]);

    expect(app.locale()).toBe("fr");
    expect(app.locales["fr"]).not.toHaveProperty("duration");
    expect(app.locales["fr"]).not.toHaveProperty("recurrence");
    expect(intl.locale(frPack).locale()).toBe("fr");
  });

  it("should give the packs to the factories made from the one that has them, and not to a plain one", () => {
    const intl = valid(make().with(customParseFormat));
    const thai = intl.locale(markedPack);
    const text = (factory: typeof thai) =>
      checked(factory("2027-12-31")).locale("th").format("ddd");

    expect(text(thai)).toBe("F");
    expect(text(thai.tz.default("UTC"))).toBe("F");
    expect(text(thai.with(chronology))).toBe("F");
    expect(text(thai.locale("fr").locale("th"))).toBe("F");
    expect(thai.tz.default("UTC").locale()).toBe("th");
    expect(text(intl)).not.toBe("F");
  });

  it("should let an instance read the packs of its factory with locale(), in another locale too", () => {
    const app = make().locale(markedPack);

    expect(checked(app("2027-12-31")).locale("en").locale("th").format("ddd")).toBe("F");
    expect(checked(app("2027-12-31")).locale("th").localeName).toBe("th");
  });

  it("should leave the factory it is called on as it is, and not put a pack in the shared registry", () => {
    const intl = make();
    const app = intl.locale(markedPack);
    const before = intl("2027-12-31").locale("th").format("ddd");

    expect(checked(app("2027-12-31")).locale("th").format("ddd")).toBe("F");
    expect(intl("2027-12-31").locale("th").format("ddd")).toBe(before);
    expect(intl.locale()).toBe("en");
    expect(intl.locales["th"]).not.toBe(app.locales["th"]);
    expect(app.locales["th"]).toMatchObject({ weekdaysShort: marked.weekdaysShort });
    expect(make().locales["th"]).not.toMatchObject({ weekdaysShort: marked.weekdaysShort });
  });

  it("should keep the packs of a factory for the locales chosen from it", () => {
    const intl = make();
    const app = intl.locale(markedPack);

    expect(app.locale("th").locale()).toBe("th");
    expect(checked(app.locale("th")("2027-12-31")).format("ddd")).toBe("F");
    expect(app.locale(frPack).locales["th"]).toMatchObject({ weekdaysShort: marked.weekdaysShort });
    expect(app.locale(frPack).locales["fr"]).toBeDefined();
    expect(app.locale(markedPack).locale()).toBe("th");
    expect(intl.locale(markedPack)).toBe(intl.locale(markedPack));
  });

  it("should leave a locale that has the whole pack as it is, the same pack again or its language after its tag", () => {
    const app = make().locale(esMxPack);
    const again = app.locale(esMxPack);
    const language = again.locale(esPack);

    expect(again.locales["es-mx"]).toBe(app.locales["es-mx"]);
    expect(checked(language("2024-06-15T15:00:00")).locale("es").format("a")).toBe("p. m.");
    expect(checked(language("2024-06-15T15:00:00")).locale("es-MX").format("a")).toBe("p.m.");
  });

  it("should fill in a locale registered with an object and never replace what it has", () => {
    const own = ["a", "b", "c", "d", "e", "f", "g"];
    const intl = make();

    try {
      intl.define({ locales: { th: { weekdaysShort: own } as never } });

      const relativeWords = { day: { past: "{0} d", future: "{0} d" } };
      const app = intl.locale("th", [<Types.WordsPack>{ ...marked, relativeWords }]);

      expect(checked(app("2027-12-31")).locale("th").format("ddd")).toBe("f");
      expect(app.locales["th"]).toMatchObject({ relativeWords });
    } finally {
      delete locales["th"];
    }
  });

  it("should tell factories made with different packs of one tag apart", () => {
    const intl = make();
    const first = <Types.WordsPack>{
      kind: "words",
      tag: "th",
      weekdaysShort: "a|b|c|d|e|f|g".split("|"),
    };
    const second = <Types.WordsPack>{ ...first, weekdaysShort: "h|i|j|k|l|m|n".split("|") };
    const day = (app: typeof intl) => app("2027-12-31").locale("th").format("ddd");

    expect(day(intl.locale("th", [first]))).not.toBe(day(intl.locale("th", [second])));
    expect(intl.locale("th", [first])).toBe(intl.locale("th", [first]));
    expect(intl.locale("th", [first])).not.toBe(intl.locale("th", [second]));
  });

  it("should keep only the packs of the tag's language, and take any pack tag", () => {
    const intl = make();
    const frWords = <Types.WordsPack>{
      kind: "words",
      tag: "fr",
      weekdaysShort: "a|b|c|d|e|f|g".split("|"),
    };

    expect(
      checked(intl.locale("de", [frWords])("2024-01-15"))
        .locale("de")
        .format("ddd")
    ).toBe(intl("2024-01-15").locale("de").format("ddd"));
    expect(
      checked(intl.locale("fr-CA", [frWords])("2024-01-15"))
        .locale("fr-CA")
        .format("ddd")
    ).toBe("b");

    expect(intl.locale("not a tag!", [{ kind: "words", tag: "not a tag!" }]).locale()).toBe("en");

    for (const tag of ["__proto__", "constructor", "toString"]) {
      expect(typeof intl.locale("fr", [{ kind: "words", tag }])).toBe("function");
      expect(typeof intl.locale(tag, [frWords])).toBe("function");
      expect(typeof intl.locale({ tag, packs: [frWords] })).toBe("function");
    }
  });

  it("should never throw for what isn't a tag or a pack, and return a factory", () => {
    const intl = make();
    const junk = <never[]>[null, 1, "x", [], {}, { kind: 1, tag: "fr" }, { kind: "words" }];

    for (const input of <never[]>[null, 7, true, [], [1], {}, { tag: 3 }, { default: null }])
      expect(() => intl.locale(input)).not.toThrow();

    expect(typeof intl.locale(<never>{ tag: "not a tag!" })).toBe("function");
    expect(intl.locale(<never>null).locale()).toBe("en");
    expect(
      intl
        .locale(<never>5)("2024-05-15")
        .format("YYYY")
    ).toBe("2024");
    expect(intl.locale("fr", <never>null).locale()).toBe("fr");
    expect(intl.locale("fr", <never>5).locale()).toBe("fr");
    expect(intl.locale("fr", junk).locale()).toBe("fr");
    expect(intl.locale("not a tag!", [marked]).locale()).toBe("en");
    expect(intl.locale({ tag: "not a tag!", packs: [marked] }).locale()).toBe("en");
    expect(intl.locale({ tag: "fr", packs: <never>null }).locale()).toBe("fr");
    expect(intl.locale({ tag: "th", packs: junk }).locale()).toBe("th");
    expect(intl("2024-05-15").locale(<never>null).localeName).toBe("en");
  });

  it("should keep a locale an instance asks for after it asked for 512 other tags", () => {
    const intl = make();

    for (let n = 0; n < 520; n++) intl("2024-05-15").locale(`zz-x-t${n}`);

    expect(intl("2024-05-15").locale("fr").localeName).toBe("fr");
    expect(intl("2024-05-15").locale("zz-x-t519").localeName).toBe("en");
  });

  it("should choose a tag after 512 others were chosen", () => {
    const intl = make();

    for (let n = 0; n < 515; n++) intl.locale(`zz-x-t${n}`);

    expect(intl.locale("fr").locale()).toBe("fr");
    expect(intl.locale("fr").locale()).toBe("fr");
    expect(intl.locale(markedPack).locale()).toBe("th");
  });

  it("should read no key a factory doesn't have through its locales view", () => {
    const intl = make();

    expect(Object.getOwnPropertyDescriptor(intl.locales, "no-such-locale")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(intl.locales, "en")?.value).toBe(intl.en);
  });

  it("should make the lists of a built-in and a defined locale read-only", () => {
    const months = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];

    try {
      yuga.define({ locales: { "frozen-test": { ...yuga.en, name: "frozen-test", months } } });

      expect(() => {
        (<string[]>yuga.locales["en"]!.months)[0] = "X";
      }).toThrow(TypeError);
      expect(() => {
        (<string[]>yuga.locales["frozen-test"]!.months)[0] = "X";
      }).toThrow(TypeError);
      expect(yuga.locales["en"]!.months[0]).toBe("January");
    } finally {
      delete locales["frozen-test"];
    }
  });
});

// NOTE: Chromium builds ship without the data of some locales (Kinyarwanda's), their text is English's.
const has = (tag: string) => Intl.DateTimeFormat.supportedLocalesOf(tag).length > 0;

describe("date.locale, the warning of a factory without packs", () => {
  it.skipIf(!has("ky"))(
    "should warn once per tag in development when an instance asks for a locale that has packs",
    () => {
      const intl = make();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      try {
        intl("2024-05-15").locale("ky");
        intl("2024-05-16").locale("ky");
        intl("2024-05-16").locale("KY");

        expect(about(warn, "ky")).toHaveLength(1);
        expect(String(about(warn, "ky")[0])).toContain("has no packs");
        expect(String(about(warn, "ky")[0])).toContain("yugajs/locale/ky and pass them");
      } finally {
        warn.mockRestore();
      }
    }
  );

  it.skipIf(!has("fy"))("should not warn for a language that has no packs to import", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("fy");
      intl("2024-05-15").locale("fy-NL");

      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("should name the entry the app can import, by the canonical tag", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("en-gb");
      intl("2024-05-15").locale("pl-u-ca-hebrew");

      expect(String(about(warn, "en-gb")[0])).toContain("yugajs/locale/en-GB and pass them");
      expect(String(about(warn, "pl-u-ca-hebrew")[0])).toContain("yugajs/locale/pl and pass them");
    } finally {
      warn.mockRestore();
    }
  });

  it("should not name the pack of a language for a region that has none of its own", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("de-LI");

      expect(about(warn, "de-LI")).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  it.skipIf(!has("ky"))("should name a pack that changes the text of the tag", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const before = intl("2024-05-15").locale("ky").format("ddd");

      expect(about(warn, "ky")).toHaveLength(1);
      expect(
        checked(intl.locale("ky", [{ ...marked, tag: "ky" }])("2024-05-15"))
          .locale("ky")
          .format("ddd")
      ).not.toBe(before);
    } finally {
      warn.mockRestore();
    }
  });

  it("should not warn when the factory was given the packs of the tag or of its language", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      checked(intl.locale("fy", [{ ...marked, tag: "fy" }])("2024-05-15")).locale("fy");
      const french = intl.locale("fr", [{ ...marked, tag: "fr" }]);

      checked(french("2024-05-15")).locale("fr");
      checked(french("2024-05-15")).locale("fr-CA");
      intl("2024-05-15").locale("en");

      for (const tag of ["fy", "fr", "fr-CA", "en"]) expect(about(warn, tag)).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  it("should not warn for a locale registered with an object, or for a name that isn't a locale", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl.define({ locales: { "warn-own": { ...yuga.en, name: "warn-own" } } });
      intl("2024-05-15").locale("warn-own");
      intl("2024-05-15").locale("not a tag!");
      intl("2024-05-15").locale("");
      intl("2024-05-15").locale("e");

      expect(warn).not.toHaveBeenCalled();
    } finally {
      delete locales["warn-own"];
      warn.mockRestore();
    }
  });

  // NOTE: Node.js only: a browser's bundler replaces `process.env.NODE_ENV`, a stub doesn't reach it.
  it.runIf(isNode)("should not warn in production", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.stubEnv("NODE_ENV", "production");

    try {
      intl("2024-05-15").locale("ky");

      expect(about(warn, "ky")).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      warn.mockRestore();
    }
  });
});

const aliasWord = (tag: string) => ({ ...marked, tag });
const aliasText = (factory: ReturnType<typeof make>, tag: string) =>
  factory("2027-12-31").locale(tag).format("ddd");

/**
 * Whether the engine writes a full date and a time the same for two tags, as for one locale.
 */
// NOTE: The registry is shared, each case takes a language of its own and puts it back.
const defining = (name: string, run: () => void) => {
  const saved = locales[name];

  delete locales[name];

  try {
    run();
  } finally {
    delete locales[name];

    if (saved) locales[name] = saved;
  }
};
const named = (letter: string) => ({
  months: <never>Array.from({ length: 12 }, (_, month) => `${letter}${month}`),
  weekdays: <never>Array.from({ length: 7 }, (_, day) => `${letter}${day}`),
});

const read = (given: ReturnType<typeof make>, tag: string) =>
  given("2027-12-31").locale(tag).format("MMMM dddd");
const words = (tag: string) =>
  <never>{ kind: "words", tag, ...named("p"), weekdaysShort: marked.weekdaysShort };

describe("packs of another tag of the same locale (#598)", () => {
  // NOTE: The old code of a language, and a default script written out.
  for (const [pack, other] of <const>[
    ["he", "iw"],
    ["az", "az-Latn"],
    ["zh", "zh-Hans"],
    ["sr", "sr-Cyrl"],
    ["he", "iw-IL"],
    ["id", "in-ID"],
  ])
    it.skipIf(!has(pack) || !has(other))(
      `should print the packs of ${pack} for a date in ${other}, and for a factory chosen with ${other}`,
      () => {
        const intl = make();
        const given = intl.locale(pack, [aliasWord(pack)]);

        expect(aliasText(given, other)).toBe("F");
        expect(checked(given("2027-12-31")).locale(other).localeName).toBe(other.toLowerCase());

        const chosen = intl.locale(other, [aliasWord(pack)]);

        expect(aliasText(chosen, pack)).toBe("F");
        expect(aliasText(chosen, other)).toBe("F");
        expect(aliasText(intl, other)).not.toBe("F");
      }
    );

  it("should share the packs of a pack given with one tag with the factory's own locales", () => {
    const intl = make();
    const given = intl.locale("he", [aliasWord("he")]);

    checked(given("2027-12-31")).locale("iw");

    expect(given.locales["iw"]).toMatchObject({
      weekdaysShort: given.locales["he"]!.weekdaysShort,
    });
    expect(intl.locales["he"]).not.toBe(given.locales["he"]);
  });

  it("should give an alias with a digit system the words of its locale's pack", () => {
    const intl = make();
    const given = intl.locale("he", [aliasWord("he")]);

    expect(aliasText(given, "iw-u-nu-arab")).toBe("F");
    expect(checked(given("2027-12-31")).locale("iw-u-nu-arab").localeName).toBe("iw-u-nu-arab");
  });

  for (const [kind, key, pack] of <const>[
    ["duration", "duration", frDuration],
    ["date", "range", frRange],
    ["recurrence", "recurrence", frRecurrence],
  ])
    it.skipIf(!has("he") || !has("iw"))(`should give a ${kind} pack of a tag to its alias`, () => {
      const intl = valid(make().with(durationFormat, interval, recurrence));
      const given = intl.locale("he", [{ ...pack, tag: "he" }]);

      const plain = intl.locale("iw");

      expect(checked(given("2027-12-31")).locale("iw").localeName).toBe("iw");
      plain("2027-12-31").locale("iw");

      expect(given.locales["iw"]).toHaveProperty(key);
      expect(plain.locales["iw"]).not.toHaveProperty(key);
    });

  // NOTE: A tag with a script and a region is its own locale, even where the script is the default one
  // of the language and region.
  for (const [given, asked] of <const>[
    ["zh-HK", "zh-Hans-HK"],
    ["sr-ME", "sr-Latn-ME"],
    ["sr-ME", "sr-Cyrl-ME"],
    ["pa-PK", "pa-Guru-PK"],
    ["es-MX", "es-Latn-MX"],
    ["ru", "ru-Cyrl-RU"],
  ])
    it.skipIf(!has(given) || !has(asked))(
      `should not print the packs of ${given} for a date in ${asked}`,
      () => {
        const factory = make().locale(given, [aliasWord(given)]);

        expect(aliasText(factory, asked)).not.toBe("F");
      }
    );

  it.skipIf(!has("iw"))(
    "should use the packs of a locale for an alias built before they were given",
    () => {
      const intl = make();

      aliasText(intl, "iw");
      aliasText(make(), "iw");

      expect(aliasText(intl.locale("he", [aliasWord("he")]), "iw")).toBe("F");
      expect(aliasText(make(), "iw")).not.toBe("F");
    }
  );

  it.skipIf(!has("ji"))(
    "should prefer a locale registered with an object to the packs of its alias",
    () => {
      const intl = make();
      const own = ["Z", "Y", "X", "W", "V", "U", "T"];

      intl.define({ locales: { ji: { ...yuga.en, name: "ji", weekdaysShort: own } } });

      try {
        expect(aliasText(intl.locale("yi", [aliasWord("yi")]), "ji")).toBe("U");
      } finally {
        delete locales["ji"];
      }
    }
  );

  // NOTE: A region written out is the same locale when it is the language's likely one.
  for (const [given, asked, isShared] of <const>[
    ["ru", "ru-RU", true],
    ["ja", "ja-JP", true],
    ["el", "el-GR", true],
    ["tr", "tr-TR", true],
    ["ru", "ru-BY", false],
  ])
    it.skipIf(!has(given) || !has(asked))(
      `should ${isShared ? "" : "not "}print the packs of ${given} for a date in ${asked}, and the other way round`,
      () => {
        const intl = make();
        const factory = intl.locale(given, [aliasWord(given)]);

        expect(aliasText(factory, asked) === "F").toBe(isShared);
        expect(aliasText(intl.locale(asked, [aliasWord(given)]), given)).toBe("F");
      }
    );

  it.skipIf(!has("es-ES"))(
    "should print the packs of its own tag for a language and its default region, in any order",
    () => {
      const intl = make();
      const language = { ...marked, tag: "es", weekdaysShort: ["a", "b", "c", "d", "e", "f", "g"] };
      const region = {
        ...marked,
        tag: "es-ES",
        weekdaysShort: ["h", "i", "j", "k", "l", "m", "n"],
      };
      const regionLast = intl.locale("es-ES", [language, region]);
      const languageLast = make().locale("es-ES", [region, language]);

      for (const given of [regionLast, languageLast]) {
        expect(aliasText(given, "es")).toBe("f");
        expect(aliasText(given, "es-ES")).toBe("m");
      }
    }
  );

  // NOTE: `ar` writes Latin digits, `ar-EG` Arabic-Indic ones: two locales, in both directions. An
  // older ICU (WebKit's on Linux) writes Arabic-Indic ones for both, there they are one locale.
  // NOTE: CLDR writes a language's default region differently here.
  for (const [language, region] of <const>[
    ["ar", "ar-EG"],
    ["kok", "kok-IN"],
  ])
    it.skipIf(!has(region))(`should keep the packs of ${language} and ${region} apart`, () => {
      const intl = make();

      expect(aliasText(intl.locale("fr", [aliasWord("fr")]), region)).not.toBe("F");
      expect(aliasText(intl.locale(language, [aliasWord(language)]), region)).not.toBe("F");
      expect(aliasText(intl.locale(region, [aliasWord(region)]), language)).not.toBe("F");
    });

  // NOTE: `keyOf` keeps these apart by a fixed list: a new CLDR that writes another language's
  // default region or script differently fails here.
  const hasCurrentCLDR = Number(globalThis.process?.versions?.["cldr"]) >= 48;

  it.skipIf(!hasCurrentCLDR)(
    "should list every language CLDR writes differently with its default region or script",
    () => {
      const instants = [Date.UTC(2027, 0, 2, 3, 5), Date.UTC(2024, 4, 15, 15, 30)];
      const sample = (tag: string) => {
        const parsed = <Intl.Locale & { getWeekInfo(): { firstDay: number } }>new Intl.Locale(tag);
        const texts: (number | string)[] = [parsed.getWeekInfo().firstDay];

        for (const style of <const>["full", "long", "medium", "short"])
          for (const options of [{ dateStyle: style }, { timeStyle: style }]) {
            const format = new Intl.DateTimeFormat(tag, { ...options, timeZone: "UTC" });

            texts.push(...instants.map((instant) => format.format(instant)));
          }

        const number = new Intl.NumberFormat(tag);
        const relative = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });

        texts.push(...[1234567.89, -5, 0.5].map((value) => number.format(value)));

        for (const unit of <const>["year", "month", "day", "hour", "second"])
          texts.push(...[-5, -1, 1, 2, 21].map((value) => relative.format(value, unit)));

        for (const unit of ["year", "day", "minute"]) {
          const format = new Intl.NumberFormat(tag, { style: "unit", unit, unitDisplay: "long" });

          texts.push(...[1, 2, 5].map((value) => format.format(value)));
        }

        return JSON.stringify(texts);
      };
      const languages = new Set(
        [...localeTags.matchAll(/([a-z]{2,3})(?:-\w+)*:/g)].map((match) => match[1]!)
      );
      const different = [...languages].flatMap((language) => {
        const { region, script } = new Intl.Locale(language).maximize();
        const text = sample(language);

        return [`${language}-${region}`, `${language}-${script}`].filter(
          (tag) => `${new Intl.Locale(tag).minimize()}` === language && sample(tag) !== text
        );
      });

      expect(different).toEqual(["ar-EG", "kok-IN"]);
    },
    30_000
  );

  it.skipIf(!has("kok-IN"))("should print the engine's time for kok-IN without a pack", () => {
    const date = Date.UTC(2027, 0, 2, 3, 5);

    expect(make().utc(date).locale("kok-IN").format("LT")).toBe(
      new Intl.DateTimeFormat("kok-IN", { timeStyle: "short", timeZone: "UTC" }).format(date)
    );
  });

  it.skipIf(!has("ru-RU"))(
    "should not give a locale defined as ru to ru-RU, read before it or after",
    () => {
      const saved = { ru: locales["ru"], "ru-ru": locales["ru-ru"] };

      delete locales["ru"];
      delete locales["ru-ru"];

      try {
        const intl = make();
        const before = aliasText(intl, "ru-RU");

        intl.define({ locales: { ru: { weekdaysShort: aliasWord("ru").weekdaysShort } } });

        expect(aliasText(intl, "ru")).toBe("F");
        expect(aliasText(intl, "ru-RU")).toBe(before);
        expect(aliasText(make(), "ru-RU")).toBe(before);

        intl.define({ locales: { "ru-RU": { weekdaysShort: aliasWord("ru-RU").weekdaysShort } } });

        expect(aliasText(intl, "ru-RU")).toBe("F");
      } finally {
        delete locales["ru"];
        delete locales["ru-ru"];
        if (saved.ru) locales["ru"] = saved.ru;
        if (saved["ru-ru"]) locales["ru-ru"] = saved["ru-ru"];
      }
    }
  );

  for (const [pack, asked] of <const>[
    ["pl", "pl"],
    ["pl", "pl-PL"],
    ["he", "iw"],
    ["az", "az-Latn"],
    ["es", "es-ES"],
  ])
    it.skipIf(!has(asked))(
      `should print the names defined for ${asked} with the pack of ${pack}, before a use or after`,
      () =>
        defining(asked.toLowerCase(), () => {
          const intl = make();
          const given = intl.locale(pack, [words(pack)]);
          const plain = intl.locale(asked);
          const instance = checked(given("2027-12-31")).locale(asked);

          expect(read(given, asked)).toBe("p11 p5");

          intl.define({ locales: { [asked]: named("a") } });

          expect(read(given, asked)).toBe("a11 a5");
          expect(instance.format("MMMM dddd")).toBe("a11 a5");
          expect(read(intl.locale(pack, [words(pack)]), asked)).toBe("a11 a5");
          expect(given.locales[asked.toLowerCase()]).toMatchObject(named("a"));
          expect(read(plain, asked)).toBe("a11 a5");

          intl.define({ locales: { [asked]: named("b") } });

          expect(read(given, asked)).toBe("b11 b5");
          expect(instance.format("MMMM dddd")).toBe("b11 b5");
        })
    );

  it("should describe a name of a factory with packs with its packs", () =>
    defining("az", () => {
      const intl = make();
      const given = intl.locale("az", [words("az")]);

      intl.define({ locales: { az: named("a") } });

      expect(Object.getOwnPropertyDescriptor(given.locales, "az")?.value).toMatchObject(named("a"));
    }));

  it("should print the names defined before a factory with the pack is used", () =>
    defining("pl", () => {
      const intl = make();
      const given = intl.locale("pl", [words("pl")]);

      intl.define({ locales: { pl: named("a") } });

      expect(read(given, "pl")).toBe("a11 a5");
      expect(read(intl.locale("pl", [words("pl")]), "pl")).toBe("a11 a5");
    }));

  it("should keep a locale the app defined under an alias over the packs of its locale", () => {
    const saved = locales["iw"];

    delete locales["iw"];

    try {
      const intl = make();

      intl.define({ locales: { iw: { weekdaysShort: ["1", "2", "3", "4", "5", "6", "7"] } } });

      const given = intl.locale("he", [aliasWord("he")]);

      expect(aliasText(given, "iw")).not.toBe("F");
      expect(aliasText(given, "he")).toBe("F");
    } finally {
      delete locales["iw"];

      if (saved) locales["iw"] = saved;
    }
  });

  it("should print each tag's own pack, and the pack of the key's tag for another tag", () => {
    const short = { kind: "words", tag: "he", weekdaysShort: marked.weekdaysShort } as const;
    const other = {
      kind: "words",
      tag: "iw",
      weekdaysShort: ["a", "b", "c", "d", "e", "f", "g"],
    } as const;

    for (const given of [
      make().locale("he", [short]).locale("iw", [other]),
      make().locale("iw", [other]).locale("he", [short]),
    ]) {
      expect(aliasText(given, "he")).toBe("F");
      expect(aliasText(given, "iw")).toBe("f");
      expect(aliasText(given, "he-IL")).toBe("F");
    }
  });

  // NOTE: Its likely script is Hant, the engine may have no data for it and print `zh`'s Simplified.
  it.skipIf(!has("zh-Hant-US"))("should keep zh-Hant-US in the engine's Traditional text", () => {
    const date = new Date(2024, 4, 15, 15, 30);
    const given = make().locale("zh-US", [aliasWord("zh-US")]);

    expect(checked(given(date)).locale("zh-Hant-US").format("LT")).toBe(
      new Intl.DateTimeFormat("zh-Hant-US", { timeStyle: "short" }).format(date)
    );
    expect(aliasText(given, "zh-Hant-US")).not.toBe("F");
  });

  it.skipIf(!has("es-Latn-MX"))("should print the engine's day period for es-Latn-MX", () => {
    const given = make().locale("es-MX", [aliasWord("es-MX")]);
    const period = new Intl.DateTimeFormat("es-Latn-MX", { hour: "numeric", hour12: true })
      .formatToParts(new Date(2000, 0, 1, 15))
      .find((part) => part.type === "dayPeriod")?.value;

    expect(checked(given("2024-05-15T15:30:00")).locale("es-Latn-MX").format("A")).toBe(
      period?.toUpperCase()
    );
  });

  // NOTE: ICU writes Latin digits for `ar-Arab-EG` in `NumberFormat` and Arabic-Indic ones for `ar-EG`,
  // the locale is built as `ar-EG`, so it is the engine's text, never the one of `ar`.
  it.skipIf(!has("ar-Arab-EG"))(
    "should print the engine's text for ar-Arab-EG whichever pack of Arabic is given",
    () => {
      const plain = make()("2027-12-31").locale("ar-Arab-EG").format("ll");

      for (const tag of ["ar", "ar-EG", "ar-SA"]) {
        const given = make().locale(tag, [aliasWord(tag)]);

        expect(checked(given("2027-12-31")).locale("ar-Arab-EG").format("ll")).toBe(plain);
        expect(aliasText(given, "ar-Arab-EG")).not.toBe("F");
      }
    }
  );

  it.skipIf(!has("iw"))("should use a pack tagged iw for a factory chosen with he", () => {
    const intl = make();
    const given = intl.locale("he", [aliasWord("iw")]);

    expect(aliasText(given, "he")).toBe("F");
    expect(aliasText(given, "iw")).toBe("F");
    expect(aliasText(intl.locale("iw", [aliasWord("iw")]), "he")).toBe("F");
    expect(aliasText(intl, "he")).not.toBe("F");
  });

  it.skipIf(!has("ru-RU"))(
    "should print a pack for a tag of its locale built before by a factory without packs",
    () => {
      const first = make();

      aliasText(first, "ru");
      aliasText(first, "ru-RU");
      aliasText(first.locale("ru-RU"), "ru-RU");

      const given = make().locale("ru", [aliasWord("ru")]);

      expect(aliasText(given, "ru-RU")).toBe("F");
      expect(aliasText(first, "ru-RU")).not.toBe("F");
      expect(aliasText(make(), "ru-RU")).not.toBe("F");
    }
  );

  // NOTE: The entries of CLDR are real packs (`ru-RU` has none of its own).
  for (const [pack, tag] of <const>[[ruPack, "ru-RU"]])
    it.skipIf(!has(tag))(`should give the real pack of ${pack.tag} to ${tag}`, () => {
      const given = make().locale(pack);
      const text = (to?: string) =>
        checked(given("2027-12-31"))
          .locale(to ?? pack.tag)
          .format("llll dd ddd MMMM");

      expect(text(tag)).toBe(text());
    });

  // NOTE: The recurrence pack of `zh-HK` is tagged `zh-Hant`, a locale of another key (`zh-TW`) that the
  // chain of `zh-HK` goes through.
  it("should keep the packs of a region tagged with its parent's locale", () => {
    const given = make().with(durationFormat, interval, recurrence).locale(zhHkPack);

    checked(given("2027-12-31")).locale("zh-HK");

    expect(given.locales["zh-hk"]).toHaveProperty("recurrence");
    expect(given.locales["zh-hk"]).toHaveProperty("range");
  });

  it("should keep the names of a locale registered with an object over the pack of a factory made after", () => {
    const own = ["x1", "x2", "x3", "x4", "x5", "x6", "x7"];

    make().define({ locales: { ru: { weekdaysMin: own } } });

    try {
      expect(checked(make().locale(ruPack)("2027-12-31")).locale("ru").format("dd")).toBe("x6");
    } finally {
      delete locales["ru"];
    }
  });

  it.skipIf(!has("ru-RU"))(
    "should print the engine's text for a tag of another tag's locale chosen without packs",
    () => {
      const chosen = make().locale("ru-RU");

      expect(chosen("2027-12-31").format("MMMM")).toBe(
        make()("2027-12-31").locale("ru").format("MMMM")
      );
      expect(chosen("2027-12-31").localeName).toBe("ru-ru");
    }
  );

  it("should keep a region tag out of the packs of its language, and apply them when given", () => {
    const intl = make();
    const dutch = intl.locale("nl", [aliasWord("nl")]);

    expect(aliasText(dutch, "nl")).toBe("F");
    expect(aliasText(dutch, "nl-BE")).not.toBe("F");
    expect(aliasText(intl.locale("nl-BE", [aliasWord("nl")]), "nl-BE")).toBe("F");
  });

  it("should never throw for a hostile tag", () => {
    const given = make().locale("he", [aliasWord("he")]);

    for (const tag of ["", "iw-", "-x-", "i-w", "iw-u", "iw-latn-latn-x", "\0", "a".repeat(500)])
      expect(() => checked(given("2027-12-31")).locale(tag)).not.toThrow();
  });

  it.skipIf(!has("iw"))("should not warn for an alias once the factory has the pack", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      checked(intl.locale("he", [aliasWord("he")])("2024-05-15")).locale("iw");
      checked(intl.locale("az", [aliasWord("az")])("2024-05-15")).locale("az-Latn");

      expect(about(warn, "iw")).toEqual([]);
      expect(about(warn, "az-Latn")).toEqual([]);
    } finally {
      warn.mockRestore();
    }
  });

  it.skipIf(!has("iw"))("should warn for an alias without the pack, naming the entry", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("iw");

      expect(about(warn, "iw")).toHaveLength(1);
      expect(String(about(warn, "iw")[0])).toContain("yugajs/locale/he and pass them");
    } finally {
      warn.mockRestore();
    }
  });

  it.skipIf(!has("zh-Hans-HK"))("should name the tag's own entry when it has one", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("zh-Hans-HK");

      expect(about(warn, "zh-Hans-HK")).toHaveLength(1);
      expect(String(about(warn, "zh-Hans-HK")[0])).toContain("yugajs/locale/zh-Hans-HK and pass");
    } finally {
      warn.mockRestore();
    }
  });

  it.skipIf(!has("yue-Hant-CN"))(
    "should name the own entry of yue-Hant-CN, a script written out",
    () => {
      const intl = make();
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      try {
        intl("2024-05-15").locale("yue-Hant-CN");

        expect(String(about(warn, "yue-Hant-CN")[0])).toContain(
          "yugajs/locale/yue-Hant-CN and pass"
        );
      } finally {
        warn.mockRestore();
      }
    }
  );

  it.skipIf(!has("az-Latn"))("should name the entry of a default script, not the tag", () => {
    const intl = make();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("az-Latn");

      expect(about(warn, "az-Latn")).toHaveLength(1);
      expect(String(about(warn, "az-Latn")[0])).toContain("yugajs/locale/az and pass them");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("word packs of names, templates and day periods (#444)", () => {
  const intl = make();

  // cspell:disable
  for (const [tag, pack, date, token, text] of [
    ["th", thPack, "2027-12-31", "ddd", "ศุกร์"],
    ["mr", mrPack, "2027-12-31", "dd", "शु"],
    ["rw", rwPack, "2027-12-31", "ddd", "Gnu."],
    ["en-AU", enAuPack, "2024-07-04", "ll", "4 July 2024"],
    ["fi", fiPack, "2027-12-31", "ll", "31. joulu 2027"],
    ["es-CL", esClPack, "2024-09-05", "D MMM", "5 sept"],
  ] as const)
    it.skipIf(!has(tag))(`should write CLDR's ${token} of ${tag} with its pack`, () => {
      expect(checked(intl.locale(pack)(date)).locale(tag).format(token)).toBe(text);
    });
  // cspell:enable

  it("should replace the names of a locale that was built before its pack was given", () => {
    const own = make();

    expect(own("2024-07-04").locale("en-AU").format("MMM")).toBeTypeOf("string");
    expect(checked(own.locale(enAuPack)("2024-09-05")).locale("en-AU").format("MMM")).toBe("Sept");
  });

  it("should write CLDR's day periods of Spanish and of the regions that differ", () => {
    const loaded = intl.locale(esPack).locale(esMxPack);

    expect(checked(loaded("2024-06-15T15:00:00")).locale("es").format("a A")).toBe("p. m. P. M.");
    expect(checked(loaded("2024-06-15T09:00:00")).locale("es").format("a A")).toBe("a. m. A. M.");
    expect(checked(loaded("2024-06-15T15:00:00")).locale("es-MX").format("a A")).toBe("p.m. P.M.");
  });

  // cspell:ignore terça
  it("should write the abbreviated weekdays of Portugal's regions as CLDR does", () => {
    const loaded = intl.locale(ptPtPack).locale(ptAoPack);

    expect(checked(loaded("2024-03-05")).locale("pt-PT").format("ddd")).toBe("terça");
    expect(checked(loaded("2024-03-05")).locale("pt-AO").format("ddd")).toBe("terça");
    expect(checked(loaded("2024-03-05")).locale("pt-AO").format("llll")).toBe(
      "terça, 5 de mar. de 2024 às 00:00"
    );
  });

  it("should keep the hour cycle of a tag after the pack of its language is given", () => {
    const tag = "zh-Hant-CN-u-hc-h23";
    const loaded = intl.locale(tag, [zhHantCnWords]);

    expect(checked(loaded("2027-12-31T23:05:00")).locale(tag).format("LT")).toBe("23:05");
  });

  // cspell:ignore hanidec
  it("should keep the digits of a tag after the pack of its language is given", () => {
    const tag = "yue-Hans-u-nu-hanidec";
    const loaded = intl.locale(tag, [yueHansWords]);

    expect(checked(loaded("2027-11-30T23:05:00")).locale(tag).format("MMM")).toBe(
      new Intl.DateTimeFormat(tag, { month: "short" }).format(new Date(2027, 10, 15))
    );
  });

  it("should replace the names with the pack of a language given after the pack of its region", () => {
    const loaded = intl.locale(esMxPack).locale(esPack);

    expect(checked(loaded("2024-06-15T15:00:00")).locale("es").format("a")).toBe("p. m.");
  });
});

describe("yuga.locale, a tag with a calendar on a factory that has packs", () => {
  it("should not put a pack in the registry every factory shares", () => {
    const own = valid(base.with(localesAddon, formatAddon, chronology, bounds));
    const loaded = own.locale(esMxPack);

    checked(loaded("2024-05-15")).locale("es-MX-u-ca-gregory");

    expect(loaded.locales["es-mx"]).not.toBe(own.locales["es-mx"]);
    expect(base.with(localesAddon).locales["es-mx"]).not.toBe(loaded.locales["es-mx"]);
  });

  it("should choose a tag with a calendar, with a chronology and with packs", () => {
    const own = valid(base.with(localesAddon, formatAddon, chronology, bounds));
    const hebrew = own.locale("he-u-ca-hebrew");

    expect(hebrew.locale()).toBe("he");
    expect(hebrew.chronology()).toBe("hebrew");
    expect(own.locale(thPack).chronology("hebrew").locale()).toBe("th");
  });

  it("should never throw for what isn't a tag or a pack with a chronology", () => {
    const own = valid(base.with(localesAddon, formatAddon, chronology, bounds));

    for (const input of <never[]>[
      null,
      7,
      true,
      [],
      {},
      { tag: 3 },
      { default: null },
      { default: {} },
    ])
      expect(() => own.locale(input)).not.toThrow();

    expect(own.locale(<never>null).locale()).toBe("en");

    expect(own.locale({ default: thPack }).locale()).toBe("th");
    expect(own.locale(thPack).chronology()).toBe(own.chronology());
    expect(own.locale(<never>"he-u-ca-hebrew", [<never>null]).chronology()).toBe("hebrew");
  });
});

// NOTE: Words no engine has, in packs of languages no other test of the file registers.
const wordsOfTag = (tag: string, mark: string): Types.WordsPack => ({
  kind: "words",
  tag,
  weekdaysShort: ["0", "1", "2", "3", "4", "5", "6"].map((day) => `${mark}-${"abcdefg"[+day]}`),
  weekdaysMin: ["a", "b", "c", "d", "e", "f", "g"].map((day) => `${mark}.${day}`),
  months: Array.from({ length: 12 }, (_, month) => `${mark}-${"abcdefghijkl"[month]}`),
  $months: Array.from({ length: 12 }, (_, month) => `${mark}+${"abcdefghijkl"[month]}`),
  monthsShort: Array.from({ length: 12 }, (_, month) => `${month + 1}${mark}`),
  formats: {
    LT: `[${mark}] HH:mm`,
    LL: `[${mark}] D MMMM`,
    LLL: `[${mark}] D MMMM h:mm a`,
  },
});

// NOTE: 2027-12-31 was a Friday.
const lastEvening = "2027-12-31T23:05:00";

const loadedWith = (tag: string) => make().locale(tag, [wordsOfTag(tag, "Q")]);
const readIn = (intl: ReturnType<typeof make>, name: string, template: string) =>
  intl(lastEvening).locale(name).format(template);
const makeRanges = () => valid(base.with(localesAddon, formatAddon, interval));

// NOTE: fr's rules writing Devanagari numbers, what no engine writes for fr.
const devaRange = { ...frRange, range: { ...(<object>frRange.range), n: "deva" } };
const rangeOf = (factory: ReturnType<typeof makeRanges>, tag: string) =>
  factory
    .interval("2024-05-15T09:00:00", "2024-05-15T11:00:00")
    .locale(tag)
    .formatRange({ dateStyle: "long", timeStyle: "short" });

describe("packs for a tag with a Unicode extension (#601)", () => {
  it.each(["lt-u-nu-latn", "lt-u-nu-arab", "lt-u-hc-h23", "lt-u-ca-buddhist-nu-latn"])(
    "should print the names of the pack of lt for a date in %s",
    (tag) => {
      const date = checked(loadedWith("lt")(lastEvening)).locale(tag);

      expect(date.format("ddd MMMM LL")).toBe("Q-f Q-l Q 31 Q+l");
      expect(checked(loadedWith("lt")(lastEvening)).locale("lt-u-nu-latn").localeName).toBe(
        "lt-u-nu-latn"
      );
    }
  );

  it("should serve the tag without the extension with a factory chosen with it", () => {
    const chosen = make().locale("lv-u-nu-latn", [wordsOfTag("lv", "Q")]);

    expect(chosen.locale()).toBe("lv-u-nu-latn");
    expect(checked(chosen(lastEvening)).format("ddd")).toBe("Q-f");
    expect(checked(chosen(lastEvening)).locale("lv").format("ddd")).toBe("Q-f");
    expect(checked(chosen(lastEvening)).locale("lv-u-hc-h12").format("ddd")).toBe("Q-f");
  });

  it("should prefer the packs of the tag without the extension over those of its language", () => {
    const both = make().locale("es", [wordsOfTag("es", "S"), wordsOfTag("es-ES", "E")]);

    expect(checked(both(lastEvening)).locale("es-ES-u-nu-latn").format("ddd")).toBe("E-f");
    expect(checked(both(lastEvening)).locale("es-u-nu-latn").format("ddd")).toBe("S-f");
  });

  it("should keep the names of a pack with digits away from a tag with a digit system", () => {
    const loaded = loadedWith("hr");

    expect(checked(loaded(lastEvening)).locale("hr").format("MMM")).toBe("12Q");
    expect(checked(loaded(lastEvening)).locale("hr-u-nu-arab").format("MMM")).toBe(
      new Intl.DateTimeFormat("hr-u-nu-arab", { month: "short" }).format(new Date(lastEvening))
    );
    expect(checked(loaded(lastEvening)).locale("hr-u-hc-h12").format("MMM")).toBe("12Q");
  });

  it.each(["et-u-hc-h23", "et-u-hc-h12"])(
    "should keep the templates with an hour away from %s",
    (tag) => {
      const loaded = loadedWith("et");

      expect(checked(loaded(lastEvening)).locale(tag).format("LT")).toBe(
        make()(lastEvening).locale(tag).format("LT")
      );
      expect(checked(loaded(lastEvening)).locale(tag).format("LL")).toBe("Q 31 Q+l");
    }
  );

  it("should not warn for a tag with an extension of a language the factory has packs for", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      checked(loadedWith("sl")(lastEvening)).locale("sl-u-nu-latn");

      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});

describe("a partial locale of define and a pack (#612)", () => {
  it.each(["before a use", "after a use"])(
    "should keep the names of a pack for a language define gave a weekStart %s",
    (when) => {
      const intl = make().locale("ca", [wordsOfTag("ca", "Q")]);
      const first = () => readIn(intl, "ca", "ddd dd MMM LL");

      try {
        if (when === "after a use") first();
        intl.define({ locales: { ca: { weekStart: 3 } as never } });

        expect(first()).toBe("Q-f Q.f 12Q Q 31 Q+l");
        expect(intl.locales["ca"]!.weekStart).toBe(3);
      } finally {
        delete locales["ca"];
      }
    }
  );

  it("should print what define named and the pack's other names, over repeated defines", () => {
    const own = ["x0", "x1", "x2", "x3", "x4", "x5", "x6"];
    const intl = make().locale("ml", [wordsOfTag("ml", "Q")]);

    try {
      intl.define({ locales: { ml: { weekdaysMin: own } as never } });

      expect(readIn(intl, "ml", "ddd dd")).toBe("Q-f x5");

      intl.define({ locales: { ml: { weekStart: 2 } as never } });
      intl.define({ locales: { ml: { formats: { LL: "[own]" } } as never } });

      expect(readIn(intl, "ml", "ddd dd LL MMM")).toBe("Q-f x5 own 12Q");
    } finally {
      delete locales["ml"];
    }
  });

  it("should derive the names in a date and the narrow names from what define named", () => {
    const months = Array.from({ length: 12 }, (_, month) => `m${"abcdefghijkl"[month]}`);
    const short = ["ss0", "tt1", "uu2", "vv3", "ww4", "xx5", "yy6"];
    const intl = make().locale("sw", [wordsOfTag("sw", "Q")]);
    const plain = make();

    try {
      intl.define({ locales: { sw: { months, weekdaysShort: short } as never } });

      expect(readIn(intl, "sw", "D MMMM ddd dd")).toBe(readIn(plain, "sw", "D MMMM ddd dd"));
      expect(readIn(intl, "sw", "D MMMM ddd dd")).not.toContain("Q");
      expect(readIn(intl, "sw", "MMM")).toBe("12Q");
    } finally {
      delete locales["sw"];
    }
  });
});

describe("a date pack for a tag with a Unicode extension (#601)", () => {
  // NOTE: CLDR's text in every engine, the pack's thin spaces around the dash with it.
  it.each([
    ["fr-u-nu-latn", "15 mai 2024, 09:00\u2009–\u200911:00"],
    ["fr-u-hc-h12", "15 mai 2024, 9:00\u2009–\u200911:00 AM"],
  ])("should write the numbers and the hours %s asks for", (tag, text) => {
    const intl = makeRanges();

    expect(rangeOf(intl.locale("fr", [devaRange as never]), tag)).toBe(text);
  });

  // NOTE: The dash is the engine's here, its spaces too.
  it("should write the digits fr-u-nu-arab asks for", () => {
    const intl = makeRanges();
    const tag = "fr-u-nu-arab";

    expect(rangeOf(intl.locale("fr", [devaRange as never]), tag)).toBe(rangeOf(intl, tag));
  });
});

describe("what a pack leaves to the engine (#601, #612)", () => {
  it.skipIf(!has("yue-Hans")).each(["yue-Hans-u-nu-arab", "yue-Hans-u-nu-hanidec"])(
    "should keep the digits of %s when the pack has no names in a date",
    (tag) => {
      const pack: Types.WordsPack = {
        kind: "words",
        tag: "yue-Hans",
        months: Array.from({ length: 12 }, (_, month) => `${month + 1}月`),
        $months: undefined,
      };
      const loaded = make().locale("yue-Hans", [pack]);

      expect(checked(loaded(lastEvening)).locale(tag).format("D MMMM")).toBe(
        make()(lastEvening).locale(tag).format("D MMMM")
      );
    }
  );

  // NOTE: Range patterns of one word, what no engine writes.
  const datePack = <const>{
    kind: "date",
    tag: "fr",
    write: frRange.write,
    range: { ".L": "\\X|~|~|~|~", ".Ls": "\\X H|~|~|~|~" },
  };

  it("should keep the range patterns without an hour for a tag with an hour cycle", () => {
    const rangeUnder = (factory: ReturnType<typeof makeRanges>, timeStyle?: "short") =>
      factory
        .interval("2024-05-15T09:00:00", "2024-05-18T11:00:00")
        .locale("fr-u-hc-h12")
        .formatRange({ dateStyle: "long", timeStyle });
    const loaded = makeRanges().locale("fr", [datePack]);

    expect(rangeUnder(loaded)).toBe("X");
    expect(rangeUnder(loaded, "short")).toBe(rangeUnder(makeRanges(), "short"));
  });

  it("should keep the other templates of a pack when define names one", () => {
    const pack: Types.WordsPack = {
      kind: "words",
      tag: "bg",
      formats: { LT: "[t]", LL: "[ll]", LLL: "[lll]", lll: "[short]" },
    };
    const intl = make().locale("bg", [pack]);

    try {
      intl.define({ locales: { bg: { formats: { LLL: "[own]" } } as never } });

      expect(checked(intl(lastEvening)).locale("bg").format("LT, LL, LLL, lll")).toBe(
        "t, ll, own, own"
      );
    } finally {
      delete locales["bg"];
    }
  });

  it("should keep the templates of a complete locale the app registered", () => {
    const pack: Types.WordsPack = { kind: "words", tag: "bg", formats: { LL: "[ll]" } };
    const intl = make().locale("bg", [pack]);

    try {
      intl.define({
        locales: { bg: { ...yuga.en, name: "bg", formats: { LL: "[own]" } } as never },
      });

      expect(checked(intl(lastEvening)).locale("bg").format("LL")).toBe("own");
    } finally {
      delete locales["bg"];
    }
  });
});

describe("a date pack for a region named NU (#601)", () => {
  it.each(["en-NU-u-nu-latn", "en-NU-u-hc-h12", "en-NU-u-fw-mon"])(
    "should keep the range patterns without an hour for %s",
    (tag) => {
      const loaded = makeRanges().locale("en-NU", [
        <never>{ kind: "date", tag: "en-NU", write: frRange.write, range: { ".L": "\\X|~|~|~|~" } },
      ]);

      expect(
        loaded.interval("2024-05-15", "2024-05-18").locale(tag).formatRange({ dateStyle: "long" })
      ).toBe("X");
    }
  );
});

// NOTE: Fresh modules (`vi.resetModules`) are Node only, a browser keeps the ones it loaded.
describe.runIf(isNode)("Week of an engine without getWeekInfo", () => {
  it.each([
    { engine: "the weekInfo getter", weekInfo: { firstDay: 7 }, day: 0, warnings: 0 },
    { engine: "no week info", weekInfo: undefined, day: 1, warnings: 1 },
  ])("should start a week of a tag on an engine with $engine", async (engine) => {
    const proto = Intl.Locale.prototype;
    const saved = ["getWeekInfo", "weekInfo"].map(
      (name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const [name] of saved) Reflect.deleteProperty(proto, name);
      if (engine.weekInfo)
        Object.defineProperty(proto, "weekInfo", {
          configurable: true,
          get: () => engine.weekInfo,
        });
      vi.resetModules();
      const { yuga: fresh } = await import("@/index.js");
      const addons = await Promise.all([
        import("@/addons/locales/index.js"),
        import("@/addons/bounds/index.js"),
      ]);
      const factory = valid(fresh.with(addons[0].locales, addons[1].bounds));

      // NOTE: German's week starts on Monday, the getter here says Sunday.
      for (const tag of ["de", "he"])
        expect(factory("2024-03-15T12:00").locale(tag).startOf("week").dayOfWeek % 7).toBe(
          engine.day
        );
      expect(
        warn.mock.calls.filter(([message]) => String(message).includes("week info"))
      ).toHaveLength(engine.warnings);
    } finally {
      for (const [name, descriptor] of saved) {
        Reflect.deleteProperty(proto, name);
        if (descriptor) Object.defineProperty(proto, name, descriptor);
      }
      warn.mockRestore();
    }
  });
});

// cspell:ignore touko toukok madeup
describe("a tag with a Unicode extension (#622, #624)", () => {
  // NOTE: Names given to `define` stay for the whole file, so each test uses a language of its own
  // that no other test here uses, and that every browser supports.
  const factory = valid(base.with(localesAddon, formatAddon, bounds));
  const text = (tag: string, pattern: string): string =>
    factory("2024-05-15").locale(tag).format(pattern);
  const months = Array.from({ length: 12 }, (_, month) => `made ${month}`);

  it.each([
    ["ja-u-nu-arab", "MMMM", "٥月"],
    ["ja-u-nu-arab", "MMM", "٥月"],
    ["ja-u-nu-hanidec", "MMMM", "五月"],
  ])("keeps the month names of %s (%s)", (tag, pattern, expected) => {
    expect(text(tag, pattern)).toBe(expected);
  });

  it("keeps the month names of a tag that writes other digits", () => {
    // NOTE: Engines write Finnish's short month in a date differently ("touko", "toukok.").
    expect(text("fi-u-nu-arab", "D MMM")).toBe(text("fi", "D MMM"));
    expect(text("fi-u-nu-arab", "D MMM")).toMatch(/^15 touko/);
  });

  it("applies names defined for the plain tag, defined before or after the first use", () => {
    factory.define({ locales: { vi: { months } } });
    expect(text("vi-u-nu-latn", "MMMM")).toBe("made 4");
    expect(text("ms-u-nu-latn", "MMMM")).toBe("Mei");
    factory.define({ locales: { ms: { months } } });
    expect(text("ms-u-nu-latn", "MMMM")).toBe("made 4");
    expect(factory.with(localesAddon)("2024-05-15").locale("ms-u-nu-latn").format("MMMM")).toBe(
      "made 4"
    );
  });

  it("keeps the extension's digits", () => {
    factory.define({ locales: { da: { months } } });
    expect(text("da-u-nu-arab", "MMMM D")).toBe("made 4 15");
  });

  it("prefers what the tag itself was given", () => {
    const own = months.map((month) => `own ${month}`);

    factory.define({ locales: { "fil-u-nu-latn": { months: own } } });
    factory.define({ locales: { fil: { months, weekStart: 3 } } });
    expect(text("fil-u-nu-latn", "MMMM")).toBe("own made 4");
    expect(factory("2024-05-15").locale("fil-u-nu-latn").startOf("week").format("D")).toBe("15");
  });

  it("applies a locale of the app's own to its tag with an extension", () => {
    factory.define({
      locales: { madeup: { ...factory.en, name: "madeup", months } },
    });
    expect(text("madeup-u-nu-latn", "MMMM D")).toBe("made 4 15");
    expect(factory("2024-05-15").locale("madeup-u-nu-latn").localeName).toBe("madeup-u-nu-latn");
    expect(factory("2024-05-15").locale("madeup-u-abcdefghi").localeName).toBe("en");
  });

  it("keeps names defined for the plain tag over a factory's pack", () => {
    const afrikaans = factory.locale(afPack);
    const may = (): string =>
      checked(afrikaans("2024-05-15")).locale("af-u-nu-latn").format("MMMM");

    expect(may()).toBe("Mei");
    factory.define({ locales: { af: { months } } });
    expect(may()).toBe("made 4");
  });
});

describe("define of a partial locale under a name Intl has no data for", () => {
  it("should register it, with what is missing from English", () => {
    const factory = valid(base.with(localesAddon, formatAddon));

    factory.define({ locales: { quartermaster: { name: "quartermaster", weekStart: 3 } } });

    const instance = factory("2024-05-15").locale("quartermaster");

    expect("quartermaster" in factory.locales).toBe(true);
    expect(instance.localeName).toBe("quartermaster");
    expect(instance.format("dddd MMMM")).toBe("Wednesday May");
  });

  it("should register one of only preparse and postformat", () => {
    const factory = valid(base.with(localesAddon, formatAddon, preParsePostFormat));

    factory.define({
      locales: { boatswain: { name: "boatswain", postformat: (text: string) => `${text}!` } },
    });

    expect(factory("2024-05-15").locale("boatswain").format("dddd")).toBe("Wednesday!");
  });

  it("should not throw for a name Intl can't parse", () => {
    const factory = valid(base.with(localesAddon, formatAddon));

    factory.define({ locales: { "a_b!": { name: "a_b!", weekStart: 2 } } });

    expect(factory("2024-05-15").locale("a_b!").format("dddd MMMM")).toBe("Wednesday May");
    expect(factory("2024-05-15").locale("a_b!").localeName).toBe("a_b!");
  });

  it("should merge a partial of another realm", () => {
    const factory = valid(base.with(localesAddon));
    // NOTE: The prototype of a plain object of another realm is that realm's `Object.prototype`.
    const partial = Object.assign(Object.create(Object.create(null)), { name: "cooper" });

    factory.define({ locales: { cooper: partial } });

    expect("cooper" in factory.locales).toBe(true);
  });
});

describe("a locale partial with undefined values", () => {
  const factory = valid(base.with(localesAddon, formatAddon));
  const text = (name: string) =>
    factory("2024-03-15", { locale: name }).format("dddd ddd MMMM MMM Do A");

  it("should count them as absent in define, under a new name", () => {
    factory.define({
      locales: {
        "zz-absent": <never>{
          weekdays: undefined,
          weekdaysShort: undefined,
          months: undefined,
          monthsShort: undefined,
          ordinal: undefined,
          meridiem: undefined,
          formats: undefined,
          relativeTime: undefined,
          weekStart: undefined,
        },
      },
    });

    expect(text("zz-absent")).toBe("Friday Fri March Mar 15th AM");
  });

  it("should keep what a locale had when defined again with undefined", () => {
    const names = ["a", "b", "c", "d", "e", "Sixth day", "g"];

    factory.define({ locales: { "zz-again": <never>{ weekdays: names } } });
    factory.define({ locales: { "zz-again": <never>{ weekdays: undefined } } });

    expect(factory("2024-03-15", { locale: "zz-again" }).format("dddd")).toBe("Sixth day");
  });

  it("should keep what a tag with an extension had when defined again with undefined", () => {
    const names = ["a", "b", "c", "d", "e", "Sixth day", "g"];

    factory.define({ locales: { "de-u-nu-latn": <never>{ weekdays: names } } });
    factory.define({ locales: { "de-u-nu-latn": <never>{ weekdays: undefined } } });

    expect(factory("2024-03-15", { locale: "de-u-nu-latn" }).format("dddd")).toBe("Sixth day");
  });
});

describe("a date given to a factory (#723)", () => {
  const plain = valid(base.with(localesAddon, formatAddon));
  const hebrew = plain.locale("he");
  const date = plain("2026-05-15");

  it("should take the locale of a factory whose locale was chosen", () => {
    expect(hebrew(date).localeName).toBe("he");
    expect(hebrew(date.locale("fr")).localeName).toBe("he");
    expect(hebrew.utc(date.locale("fr")).localeName).toBe("he");
  });

  it('should take `"en"` when it was chosen', () => {
    expect(plain.locale("en")(date.locale("fr")).localeName).toBe("en");
    expect(hebrew.locale("en")(date.locale("fr")).localeName).toBe("en");
  });

  it("should keep the date's locale otherwise", () => {
    expect(plain(date.locale("fr")).localeName).toBe("fr");
    expect(plain.locale("not a tag!")(date.locale("fr")).localeName).toBe("fr");
  });

  it("should stay chosen in a factory made from that one", () => {
    const english = plain.locale("en");

    for (const derived of [
      english.with(interval),
      english.tz.default("Asia/Tokyo"),
      english.tz.default("Asia/Tokyo").with(formatAddon),
    ])
      expect(derived(date.locale("fr")).localeName).toBe("en");
  });

  it("should prefer the `locale` of the call, and ignore an unknown one", () => {
    expect(hebrew(date.locale("fr"), { locale: "de" }).localeName).toBe("de");
    expect(hebrew(date.locale("fr"), { locale: "not a tag!" }).localeName).toBe("he");
    expect(plain(date.locale("fr"), { locale: "not a tag!" }).localeName).toBe("fr");
  });

  it("should keep the locale a method of a date is called on", () => {
    const french = hebrew(date).locale("fr");

    expect(french.add(1, "day").localeName).toBe("fr");
    expect(french.tz("Asia/Tokyo").localeName).toBe("fr");
    expect(french.clone().localeName).toBe("fr");
  });
});

// NOTE: 2024-05-15 is a Wednesday, a week that starts on Monday starts on the 13th.
// NOTE: `with` gives the same factory for the same addons, an addon of its own makes a new one.
const withData = () =>
  valid(
    base.with(
      localesAddon,
      localeData,
      formatAddon,
      bounds,
      defineAddon({
        id: "withData",
        install() {},
      })
    )
  );

// NOTE: The day of the month the week of May 15th starts on: 11 is Saturday, 13 Monday.
const weekday = (factory: Types.Factory<"locales" | "format" | "bounds">): string =>
  checked(factory("2024-05-15")).startOf("week").format("DD");

describe('a chosen "en" reads the table of the factory that never chose (#723)', () => {
  it("should see its updates, made before and after", () => {
    const factory = withData();

    factory.updateLocale("en", { weekStart: 1 });
    const chosen = factory.locale("en");

    for (const derived of [
      chosen,
      chosen.locale("en"),
      factory.locale("fr").locale("en"),
      chosen.locale("fr").locale("en"),
    ])
      expect(weekday(derived)).toBe("13");

    factory.updateLocale("en", { weekStart: 3 });

    expect(weekday(chosen)).toBe("15");
    expect(weekday(factory.locale("fr").locale("en"))).toBe("15");
    expect(chosen(factory("2024-05-15")).startOf("week").format("DD")).toBe("15");
  });

  it("should not give its updates to a factory made with `with`", () => {
    const factory = withData();

    factory.updateLocale("en", { weekStart: 3 });

    expect(weekday(factory.locale("en").with(interval))).toBe("12");
  });

  it("should see a `define` after switching there and back", () => {
    const factory = withData();
    const english = factory.locale("fr").locale("en");
    const start = () => english("2024-05-15").locale("en-x-shared").startOf("week").format("DD");

    factory.define({ locales: { "en-x-shared": { weekStart: 3 } } });
    expect(start()).toBe("15");
    factory.define({ locales: { "en-x-shared": { weekStart: 2 } } });
    expect(start()).toBe("14");
  });

  it("should leave another locale as it was, it doesn't see an update", () => {
    const factory = withData();

    factory.updateLocale("fr", { weekStart: 3 });

    expect(weekday(factory.locale("fr"))).toBe("13");
    expect(weekday(factory.locale("en").locale("fr"))).toBe("13");
  });

  it.each([true, false])("should give the same whichever is chosen first (%s)", (isFirst) => {
    const factory = withData();
    const german = factory.locale("de");
    const [one, other] = isFirst ? [factory, german] : [german, factory];
    const french = [one.locale("fr"), other.locale("fr")];

    german.updateLocale("fr", { weekStart: 6 });

    expect(french.map(weekday)).toEqual(["13", "13"]);
  });

  it.each([true, false])("should keep an update of another factory out (%s)", (isFirst) => {
    const factory = withData();
    const hebrew = factory.locale("he");

    hebrew.updateLocale("en", { weekStart: 3 });
    const fromHebrew = isFirst ? hebrew.locale("en") : undefined;
    const english = factory.locale("en");

    expect(weekday(english)).toBe("12");
    expect(weekday(fromHebrew ?? hebrew.locale("en"))).toBe("12");
    expect(weekday(factory)).toBe("12");
  });

  it.each([true, false])(
    "should be the never-chosen factory of a default time zone (%s)",
    (isFirst) => {
      const factory = withData();
      const zoned = factory.tz.default("Asia/Tokyo");

      zoned.updateLocale("en", { weekStart: 3 });
      const first = isFirst ? factory.locale("en").tz.default("Asia/Tokyo") : undefined;

      expect(weekday(zoned.locale("en"))).toBe("15");
      expect(weekday(first ?? factory.locale("en").tz.default("Asia/Tokyo"))).toBe("15");
    }
  );

  it("should not change the factory it was chosen from for another locale", () => {
    const factory = withData();

    factory.locale("fr").updateLocale("fr", { weekStart: 3 });

    expect(weekday(factory.locale("de").locale("fr"))).toBe("15");
    expect(factory("2024-05-15").locale("fr").startOf("week").format("DD")).toBe("13");
  });

  it("should give the same factory again when locales are switched back and forth", () => {
    const factory = withData();

    factory.updateLocale("en", { weekStart: 1 });
    const french = factory.locale("fr");
    const german = french.locale("de");

    expect(german.locale("fr")).toBe(french);
    expect(german.locale("fr").locale("de")).toBe(german);
    expect(french.locale("en")).toBe(factory.locale("en"));
    expect(french.locale("en").locale("fr")).toBe(french);
    expect(factory.locale("not a tag!")).toBe(factory);
  });
});

describe("a chosen locale moved to another time zone (#723)", () => {
  const zone = "Asia/Tokyo";

  it.each([true, false])("should not depend on an earlier choice (%s)", (isFirst) => {
    const factory = withData();

    if (isFirst) factory.locale("he").tz.default(zone).locale("en");
    const moved = factory.tz.default(zone).locale("fr");

    expect(factory.locale("fr").tz.default(zone)).toBe(moved);
  });

  it.each([true, false])('should be the "en" of that time zone (%s)', (isFirst) => {
    const factory = withData();
    const english = factory.locale("en");
    const [first, second] = isFirst
      ? [english.tz.default(zone), factory.tz.default(zone).locale("en")]
      : [factory.tz.default(zone).locale("en"), english.tz.default(zone)];

    expect(second).toBe(first);
    first.updateLocale("en", { weekStart: 3 });
    expect(first.locale("he").locale("en")).toBe(first);
    factory.updateLocale("en", { weekStart: 6 });
    expect(weekday(first)).toBe("15");
    expect(weekday(english)).toBe("11");
  });
});

describe('a chosen "en" of a factory with packs (#723)', () => {
  it("should give the same factory again after switching to it and back", () => {
    const factory = withData();
    const french = factory.locale(frPack);

    french.updateLocale("fr", { weekStart: 3 });

    expect(french.locale("en").locale("fr")).toBe(french);
  });

  it('should keep an update of the pack\'s "en" after switching away and back', () => {
    const factory = withData();
    const english = factory.locale(enPack);

    english.updateLocale("en", { weekStart: 3 });

    expect(english.locale("fr").locale("en")).toBe(english);
    expect(weekday(english.locale("fr").locale("en"))).toBe("15");
  });

  it("should see a `define` after it was read", () => {
    const factory = withData();
    const english = factory.locale(huPack).locale("en");
    const start = () => checked(english("2024-05-15")).locale("hu").startOf("week").format("DD");
    const registered = locales["hu"];

    try {
      expect(start()).toBe("13");
      factory.define({ locales: { hu: { weekStart: 3 } } });
      expect(start()).toBe("15");
    } finally {
      if (registered) locales["hu"] = registered;
      else delete locales["hu"];
    }
  });
});

const namesOf = (prefix: string): string[] =>
  Array.from({ length: 12 }, (_, month) => `${prefix}${month + 1}`);

const septemberIn = (factory: Types.Factory<"locales" | "format">, tag: string): string =>
  checked(factory("2026-09-01")).locale(tag).format("D MMM, MMM D, D MMMM, MMMM D");

const withFormat = () => valid(base.with(localesAddon, formatAddon));

// cspell:ignore сентября
describe("your own month names without the ones in a date (#722)", () => {
  const long = namesOf("Long");
  const short = namesOf("Sh");
  const inDate = namesOf("Of");

  it("should use them in every template", () => {
    const own = withFormat();

    own.define({ locales: { "en-x-own": { months: long, monthsShort: short } } });

    expect(septemberIn(own, "en-x-own")).toBe("1 Sh9, Sh9 1, 1 Long9, Long9 1");
  });

  it("should use the `$` names given with them", () => {
    const own = withFormat();

    own.define({
      locales: { "en-x-both": { months: long, monthsShort: short, $monthsShort: inDate } },
    });

    expect(septemberIn(own, "en-x-both")).toBe("1 Of9, Of9 1, 1 Long9, Long9 1");
  });

  it("should decide each list on its own, over a language with names of its own in a date", () => {
    const own = withFormat();

    own.define({ locales: { "ru-x-own": { monthsShort: short } } });

    expect(septemberIn(own, "ru-x-own")).toBe("1 Sh9, Sh9 1, 1 сентября, сентября 1");
  });

  it("should replace the `$` names of an earlier definition", () => {
    const own = withFormat();

    own.define({ locales: { "en-x-twice": { months: long, $months: inDate } } });
    own.define({ locales: { "en-x-twice": { months: short } } });

    expect(own("2026-09-01").locale("en-x-twice").format("D MMMM")).toBe("1 Sh9");
  });

  it("should use them for a tag with an extension", () => {
    const own = withFormat();

    own.define({ locales: { "ru-u-nu-latn": { monthsShort: short } } });
    own.define({ locales: { sl: { monthsShort: short } } });

    expect(own("2026-09-01").locale("ru-u-nu-latn").format("D MMM")).toBe("1 Sh9");
    expect(own("2026-09-01").locale("sl-u-nu-latn").format("D MMM")).toBe("1 Sh9");
  });
});

describe("toLocaleString with the native digits of every engine", () => {
  const made = base.with(localesAddon, duration);

  it.each<[string, RegExp]>([
    ["bn", /^[^0-9]*[০-৯][^0-9]*$/],
    ["mr", /^[^0-9]*[०-९][^0-9]*$/],
    ["ur-IN", /^[^0-9]*[۰-۹][^0-9]*$/],
  ])("should write %s digits", (tag, digits) => {
    const date = made.utc("2024-05-15T00:05Z");

    for (const requested of [tag, [tag], new Intl.Locale(tag)])
      expect(date.toLocaleString(requested)).toMatch(digits);

    expect(made.duration({ hours: 2 }).toLocaleString(tag)).toMatch(digits);
  });

  it("should keep the text of a refused locale", () => {
    const date = made.utc("2024-05-15T00:05Z");

    expect(date.toLocaleString("en_US")).toBe(date.toString());
  });
});

// cspell:ignore Janu
describe("toLocaleString with a date pack's patterns", () => {
  // NOTE: Its own locale name, no other test reads it.
  const pack = <Types.DatePack>{
    kind: "date",
    tag: "en-NR",
    write: frRange.write,
    range: {},
    date: { y1M3d1: "E\\/5\\/1", ".d": "D\\/3\\/1", "5y1M3d1": "Jan>Janu" },
  };
  const own = base.with(localesAddon).locale("en-NR", [pack]);
  const date = checked(own("2024-01-05T12:00:00Z")).tz("UTC");
  const short = <const>{ year: "numeric", month: "short", day: "numeric" };
  const engine = (options: Intl.DateTimeFormatOptions, tag = "en-NR") =>
    new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...options }).format(date.valueOf());

  it("writes the pattern of the options, with the pack's names", () => {
    expect(date.toLocaleString("en-NR", short)).toBe("05/Janu/2024");
    expect(date.toLocaleString(undefined, short)).toBe("05/Janu/2024");
  });

  it("writes the pattern of a date without options", () => {
    expect(date.toLocaleString("en-NR")).toBe("5/1/2024");
  });

  it("keeps the engine's text for what the pack does not cover", () => {
    for (const options of <Intl.DateTimeFormatOptions[]>[
      { year: "numeric", month: "long", day: "numeric" },
      { ...short, era: "short" },
      { ...short, hour12: false },
      { ...short, hourCycle: "h23" },
      { ...short, timeZoneName: "long" },
      { ...short, calendar: "hebrew" },
      { dateStyle: "medium" },
    ])
      expect(date.toLocaleString("en-NR", options)).toBe(engine(options));
    expect(date.toLocaleString("en-NR-u-ca-buddhist", short)).toBe(
      engine(short, "en-NR-u-ca-buddhist")
    );
    // NOTE: Another locale than the pack's.
    expect(date.toLocaleString("en-US", short)).toBe(engine(short, "en-US"));
  });
});

const factoryOfDates = () => base.with(localesAddon, chronology);

/* oxlint-disable no-await-in-loop -- a language at a time, in a registry of its own */
// NOTE: A language's pack is given to regions too: it never changes what the engine writes right.
describe("a language's date pack for its regions", () => {
  const loaders = import.meta.glob<{ default: Types.DatePack }>("../../src/locale/date/*.ts");
  const letters = Array.from({ length: 26 }, (_, letter) => String.fromCodePoint(65 + letter));
  const regions = [
    "001",
    "150",
    "419",
    ...letters.flatMap((first) => letters.map((second) => first + second)),
  ];
  // NOTE: A morning and an evening, 12 and 24 hour clocks differ in the second.
  const instants = [Date.UTC(2024, 0, 5, 10, 3, 7), Date.UTC(2024, 8, 15, 22)];

  // NOTE: Every engine prints CLDR's text: the pairs of styles Safari and Linux's WebKit write otherwise
  // are in the packs too, not only the ones with a short or medium time.
  // prettier-ignore
  // cspell:disable
  it.each<[string, "full" | "long" | "medium" | "short", "full" | "long", string]>([
    ["ar", "full", "full", "الجمعة، 31 ديسمبر 2027 في 11:05:09 م التوقيت العالمي المنسق"],
    ["ar", "medium", "long", "31‏/12‏/2027، 11:05:09 م UTC"],
    ["ar", "long", "long", "31 ديسمبر 2027 في 11:05:09 م UTC"],
    ["bg", "full", "full", "петък, 31 декември 2027 г. в 23:05:09 ч. Координирано универсално време"],
    ["bg", "medium", "long", "31.12.2027 г., 23:05:09 ч. UTC"],
    ["bg", "long", "long", "31 декември 2027 г. в 23:05:09 ч. UTC"],
    ["ca", "full", "full", "divendres, 31 de desembre del 2027, a les 23:05:09 (Temps universal coordinat)"],
    ["ca", "medium", "long", "31 de des. 2027, 23:05:09 UTC"],
    ["ca", "long", "long", "31 de desembre del 2027, a les 23:05:09 UTC"],
    ["de", "full", "full", "Freitag, 31. Dezember 2027 um 23:05:09 Koordinierte Weltzeit"],
    ["de", "medium", "long", "31.12.2027, 23:05:09 UTC"],
    ["de", "long", "long", "31. Dezember 2027 um 23:05:09 UTC"],
    ["fr", "full", "full", "vendredi 31 décembre 2027 à 23:05:09 temps universel coordonné"],
    ["fr", "medium", "long", "31 déc. 2027, 23:05:09 UTC"],
    ["fr", "long", "long", "31 décembre 2027 à 23:05:09 UTC"],
    ["hi", "full", "full", "शुक्रवार, 31 दिसंबर 2027 को 11:05:09 pm समन्वित वैश्विक समय बजे"],
    ["hi", "medium", "long", "31 दिस॰ 2027, 11:05:09 pm UTC"],
    ["hi", "long", "long", "31 दिसंबर 2027 को 11:05:09 pm UTC बजे"],
    ["ur", "full", "full", "جمعہ، 31 دسمبر، 2027 کو 11:05:09 PM کوآرڈینیٹڈ یونیورسل ٹائم"],
    ["ur", "medium", "long", "31 دسمبر، 2027، 11:05:09 PM UTC"],
    ["ur", "long", "long", "31 دسمبر، 2027 کو 11:05:09 PM UTC"],
  ])("should write the date and time of %s in the %s and %s styles", async (tag, dateStyle, timeStyle, text) => {
    const { default: pack } = await loaders[`../../src/locale/date/${tag}.ts`]!();

    expect(
      yuga
        .with(localesAddon)
        .locale(tag, [pack])
        .utc("2027-12-31T23:05:09Z")
        .toLocaleString(undefined, { dateStyle, timeStyle })
    ).toBe(text);
  });

  // cspell:enable

  // NOTE: Safari's default calendar for Saudi Arabia is the Islamic one, CLDR's is the Gregorian.
  it("should write CLDR's calendar with a pack, unless the app names one", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ar-SA.ts"]!();
    const factory = yuga.with(localesAddon).with(interval).locale("ar-SA", [pack]);
    const date = factory.utc("2027-12-31T23:05:09Z");
    const options = { dateStyle: "medium" } as const;
    const islamic = "ar-SA-u-ca-islamic-umalqura";

    expect(date.toLocaleString()).toContain("٢٠٢٧");
    expect(date.toLocaleString(undefined, options)).toContain("٢٠٢٧");
    expect(factory.interval(date, date.add(1, "day")).formatRange(options)).toContain("٢٠٢٨");
    expect(date.toLocaleString(islamic)).toContain("١٤٤٩");
    expect(date.toLocaleString(islamic, options)).toContain("١٤٤٩");
    expect(date.toLocaleString(undefined, { calendar: "islamic-umalqura" })).toContain("١٤٤٩");
    expect(
      factory.interval(date, date.add(1, "day")).formatRange({ calendar: "islamic-umalqura" })
    ).toContain("١٤٤٩");
  });

  it("should write a date and a range in the pack's calendar where the engine's is another", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ar-SA.ts"]!();
    const instant = "2027-12-31T23:05:09Z";
    // NOTE: Safari's default for `ar-SA` isn't CLDR's calendar. Every engine is in its place with a
    // pack of the calendar that isn't the engine's.
    const engines = new Intl.DateTimeFormat("ar-SA").resolvedOptions().calendar;
    const c = engines === "gregory" ? "islamic-umalqura" : "gregory";
    const other: Types.DatePack = { ...pack, range: { ...pack.range, c } };
    const factory = yuga.with(localesAddon).with(interval).locale("ar-SA", [other]);
    const date = factory.utc(instant);
    const year = new Intl.DateTimeFormat(`ar-SA-u-ca-${c}`, { year: "numeric", timeZone: "UTC" })
      .formatToParts(Date.parse(instant))
      .find(({ type }) => type === "year")!.value;

    expect(date.toLocaleString(undefined, { dateStyle: "long" })).toContain(year);
    expect(factory.interval(date, date.add(1, "day")).formatRange()).toContain(year);
    // NOTE: Without a pattern of the pack (an hour cycle) the range is the engine's own text.
    expect(
      factory.interval(date, date.add(1, "day")).formatRange({
        dateStyle: "long",
        timeStyle: "short",
        hourCycle: "h11",
      })
    ).toContain(year);
    // NOTE: A calendar that was chosen stays.
    expect(date.toLocaleString(undefined, { dateStyle: "long", calendar: engines })).not.toContain(
      year
    );
  });

  it("should change no other locale's calendar with the ar-SA pack", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ar-SA.ts"]!();
    const instant = "2027-12-31T23:05:09Z";
    const date = yuga.with(localesAddon).locale("ar-SA", [pack]).utc(instant);
    const plain = yuga.with(localesAddon).utc(instant);
    const options = { dateStyle: "medium" } as const;

    for (const tag of ["th-TH", "fa-IR"])
      expect(date.toLocaleString(tag, options)).toBe(plain.toLocaleString(tag, options));
  });

  it("should write a range in the calendar that was chosen with the ar-SA pack", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ar-SA.ts"]!();
    const factory = yuga.with(localesAddon).with(interval).with(chronology).locale("ar-SA", [pack]);
    const instant = "2027-12-31T23:05:09Z";
    const options = { dateStyle: "medium" } as const;
    const range = (from: typeof factory, settings?: Intl.DateTimeFormatOptions) => {
      const date = from.utc(instant);

      return from.interval(date, date.add(1, "day")).formatRange(settings);
    };
    const islamic = "ar-SA-u-ca-islamic-umalqura";

    expect(range(factory.chronology("hebrew"), options)).toContain("٥٧٨٨");
    expect(range(factory.chronology("islamic-umalqura"), options)).toContain("١٤٤٩");
    expect(range(factory.locale(islamic), options)).toContain("١٤٤٩");

    const date = factory.utc(instant);

    expect(
      factory.interval(date, date.add(1, "day")).locale(islamic).formatRange(options)
    ).toContain("١٤٤٩");
    expect(range(factory)).toBe(range(factory, options));
  });

  // NOTE: One date written for a range of two with the same text, in WebKit.
  it("should write a range within a second in CLDR's calendar with a day period", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ar-SA.ts"]!();
    const factory = yuga.with(localesAddon).with(interval).locale("ar-SA", [pack]);
    const date = factory.utc("2027-12-31T10:05:09Z");

    expect(
      factory.interval(date, date).formatRange({
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        dayPeriod: "short",
      })
    ).toContain("٢٠٢٧");
  });

  // NOTE: WebKit and Firefox write no day period for a Kurdish time, `BN` is before noon.
  it("should write no morning's day period after noon with the ku-Latn-IQ pack", async () => {
    const { default: pack } = await loaders["../../src/locale/date/ku-Latn-IQ.ts"]!();
    const factory = yuga.with(localesAddon).with(interval).locale("ku-Latn-IQ", [pack]);
    const date = factory.utc("2024-05-05T14:10:00Z");

    for (const timeStyle of ["full", "medium", "short"] as const)
      expect(
        factory.interval(date, date.add(1, "minute")).formatRange({ timeStyle })
      ).not.toContain("BN");
  });

  it.for(["ku-Latn-IQ", "zh-Hans-MY"])(
    "should write no two hours of a day alike with the %s pack",
    async (tag) => {
      const { default: pack } = await loaders[`../../src/locale/date/${tag}.ts`]!();
      const factory = yuga.with(localesAddon).with(interval).locale(tag, [pack]);
      const hourly = Array.from({ length: 24 }, (_, hour) =>
        factory.utc(Date.UTC(2024, 4, 5, hour, 10))
      );

      for (const style of ["short", "medium", "long", "full"] as const)
        for (const options of [{ timeStyle: style }, { dateStyle: style, timeStyle: style }]) {
          const single = hourly.map((date) => date.toLocaleString(undefined, options));
          const ranges = hourly.map((date) =>
            factory.interval(date, date.add(1, "minute")).formatRange(options)
          );

          expect(new Set(single).size, `${JSON.stringify(options)} ${single}`).toBe(24);
          expect(new Set(ranges).size, `${JSON.stringify(options)} ${ranges}`).toBe(24);
        }
    }
  );

  // NOTE: An engine without the script (Linux's WebKit) takes the language's own for `kk-Arab`, so
  // the pack's locale is what is asked, under a private use name too.
  it("should write a date under a private use name as under the pack's own", async () => {
    const { default: pack } = await loaders["../../src/locale/date/kk-Arab.ts"]!();
    const date = (tag: string) =>
      yuga.with(localesAddon).locale(tag, [pack]).utc("2024-05-05T10:00:00Z");
    const options = { dateStyle: "medium" } as const;

    expect(date("kk-Arab-x-app").toLocaleString(undefined, options)).toBe(
      date("kk-Arab").toLocaleString(undefined, options)
    );
  });

  // NOTE: Linux's WebKit has no `zh-Hans-MY` and is asked for `zh-Hans`, as every engine is for a
  // region no engine has (`XY`).
  it.each([
    ["zh-Hans-MY", "zh-Hans-MY", "下午9:10"],
    ["zh-Hant-MY", "zh-Hant-MY", "下午9:10"],
    ["yue-Hant-CN", "yue-Hant-CN", "21:10"],
    ["zh-Hans-MY", "zh-Hans-XY", "下午9:10"],
  ])("should write the %s pack for the locale %s", async (tag, name, text) => {
    // NOTE: Chromium has no Cantonese.
    if (!Intl.DateTimeFormat.supportedLocalesOf(tag.split("-")[0]).length) return;

    const { default: pack } = await loaders[`../../src/locale/date/${tag}.ts`]!();
    const date = yuga
      .with(localesAddon)
      .locale(name, [{ ...pack, tag: name }])
      .utc("2024-05-05T21:10:00Z");
    const options = { timeStyle: "short" } as const;

    expect(date.toLocaleString(undefined, options)).toBe(text);
    expect(date.toLocaleString(name, options)).toBe(text);
  });

  it("should write no pack for a parent that is asked for by name", async () => {
    const { default: pack } = await loaders["../../src/locale/date/zh-Hans-MY.ts"]!();
    const options = { timeStyle: "short" } as const;

    for (const name of ["zh-Hans-MY", "zh-Hans-XY"]) {
      const date = yuga
        .with(localesAddon)
        .locale(name, [{ ...pack, tag: name }])
        .utc("2024-05-05T21:10:00Z");

      expect(date.toLocaleString("zh-Hans", options)).toBe(
        date.toTemporal().toLocaleString("zh-Hans", options)
      );
    }
  });

  it("should write no language's pack for another region that is asked for", async () => {
    const { default: pack } = await loaders["../../src/locale/date/fr.ts"]!();
    const date = yuga.with(localesAddon).locale("fr", [pack]).utc("2024-05-05T21:10:00Z");
    const options = { dateStyle: "short", timeStyle: "short" } as const;

    expect(date.toLocaleString("fr-CA", options)).toBe(
      date.toTemporal().toLocaleString("fr-CA", options)
    );
  });

  // NOTE: Node.js only, where a pack changes no text: the browsers' own text is what packs change.
  it.runIf(isNode)(
    "should write every region as without the pack",
    { timeout: 300_000 },
    async () => {
      const wrong: string[] = [];
      let pairs = 0;

      for (const [path, load] of Object.entries(loaders)) {
        const language = /([^/]+)\.ts$/.exec(path)![1]!;

        if (language.includes("-")) continue;

        const { default: pack } = await load();
        // NOTE: A registry of its own for each language: at most 512 tags are built in one, and the
        // other tests keep theirs.
        vi.resetModules();

        const { yuga: fresh } = await import("@/index.js");
        const { locales: freshLocales } = await import("@/addons/locales/index.js");
        const factory = fresh.with(freshLocales);
        const loadedFactory = fresh.with(freshLocales);

        for (const region of regions) {
          const tag = `${language}-${region}`;

          if (new Intl.DateTimeFormat(tag).resolvedOptions().locale !== tag) continue;

          const without = factory.locale(tag);
          const loadedOne = loadedFactory.locale(tag, [pack]);

          pairs++;

          for (const time of instants) {
            for (const choice of [null, ...dateOptions]) {
              const expected = without(time).toLocaleString(undefined, choice ?? undefined);
              const written = loadedOne(time).toLocaleString(undefined, choice ?? undefined);

              if (written !== expected)
                wrong.push(`${tag} ${JSON.stringify(choice)} ${written} | ${expected}`);
            }
          }
        }
      }

      expect(pairs).toBeGreaterThan(300);
      expect(wrong.slice(0, 20)).toEqual([]);
    }
  );

  it.each([
    ["hebrew", "fr", {}],
    ["chinese", "fr", {}],
    ["iso8601", "fr-u-ca-buddhist", {}],
    ["iso8601", "fr", { calendar: "japanese" }],
    ["iso8601", "fr", { calendar: "iso8601" }],
    ["iso8601", "fr-u-nu-arab", {}],
    ["iso8601", "fr", { numberingSystem: "arab" }],
  ] as const)(
    "should write a date of the %s chronology in %s %o as without the pack",
    async (calendar, tag, options) => {
      const { default: pack } = await loaders["../../src/locale/date/fr.ts"]!();
      const write = (factory: ReturnType<typeof factoryOfDates>) =>
        checked(factory(Date.UTC(2024, 2, 5, 14, 7, 9)))
          .chronology(calendar)
          .locale("fr")
          .toLocaleString(tag, options);

      expect(write(factoryOfDates().locale("fr", [pack]))).toBe(write(factoryOfDates()));
    }
  );

  it.each([
    ["de-u-hc-h12", undefined],
    ["de", { timeZone: "UTC" }],
  ] as const)("should leave a date in %s with %o to the engine", (tag, options) => {
    const pack: Types.DatePack = {
      kind: "date",
      tag: "de",
      write: frRange.write,
      range: {},
      date: { ".d": "\\X" },
    };
    const loaded = factoryOfDates().locale("de", [pack]);

    expect(checked(loaded(lastEvening)).locale("de").toLocaleString(tag, options)).not.toBe("X");
  });

  it("should write options Intl refuses together as without the pack", async () => {
    const { default: pack } = await loaders["../../src/locale/date/fr.ts"]!();
    const write = (factory: ReturnType<typeof factoryOfDates>) =>
      checked(factory(lastEvening)).locale("fr").toLocaleString("fr", {
        dateStyle: "short",
        year: "numeric",
      });

    expect(write(factoryOfDates().locale("fr", [pack]))).toBe(write(factoryOfDates()));
  });

  it("should apply a pattern for a tag whose extension keeps the calendar and the digits", () => {
    const pack: Types.DatePack = {
      kind: "date",
      tag: "de",
      write: frRange.write,
      range: {},
      date: { ".d": "\\X" },
    };
    const loaded = factoryOfDates().locale("de", [pack]);

    for (const tag of ["de", "de-u-nu-latn"]) {
      expect(checked(loaded(lastEvening)).locale(tag).toLocaleString()).toBe("X");
      expect(checked(loaded(lastEvening)).locale("de").toLocaleString(tag)).toBe("X");
    }
  });
});
/* oxlint-enable no-await-in-loop */
