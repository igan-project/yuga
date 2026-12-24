import { bounds } from "@/addons/bounds/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { locales as localesAddon, registerPacks } from "@/addons/locales/index.js";
// cspell:disable -- Month, weekday and meridiem names in other languages.
import { defineAddon, type yuga as Types, yuga as base } from "@/index.js";
import { en, locales } from "@/addons/locales/registry.js";
import { locale as resolve } from "@/addons/locales/resolve.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import wordPacks from "@/addons/locales/word-packs.js";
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
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { checkRatio, isNode } from "./helpers.js";

const yuga = base.with(localesAddon, formatAddon, customParseFormat, bounds);

// NOTE: The module's `locale` with the resolver of the `locales` addon, the one `yuga.locale` passes.
const locale = (preset?: string | Types.Locale, object?: Types.Locale) =>
  resolve(yuga.$.resolveLocale, preset, object);

// NOTE: `Do` is a token of Day.js's `advancedFormat` plugin, parsing formats its `customParseFormat`.
dayjs.extend(advancedFormat);
dayjs.extend(customParseFormatPlugin);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

afterEach(() => {
  // NOTE: Some tests merge into English, and the nightly run shuffles them: each finds it as it was.
  locale(en);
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

    expect(instance.startOf("week").date()).toBe(13);

    delete locales["zz-gone"];

    expect(instance.startOf("week").date()).toBe(12);
    expect(yuga.$.localeOf(instance)).toBe(en);
  });

  it("should keep a locale object of an instance or a config to the factory it is from", () => {
    const own = base.with(localesAddon, formatAddon, bounds);
    const other = base.with(localesAddon, formatAddon, customParseFormat);
    const custom = { ...en, name: "instance-only", weekStart: 3 };
    const config = { ...en, name: "config-only", weekStart: 2 };

    expect(own("2024-05-15").locale(custom).locale()).toBe("instance-only");
    expect(own("2024-05-15", { locale: <never>config }).locale()).toBe("config-only");
    expect(own("2024-05-15").locale("instance-only").startOf("week").format("YYYY-MM-DD")).toBe(
      "2024-05-15"
    );
    expect(own.locales["instance-only"]).toBe(custom);
    expect(own.locales["config-only"]).toBe(config);
    // NOTE: Not registered globally, the other factories and the registry have none of them.
    expect(other.locales["instance-only"]).toBeUndefined();
    expect(other.locales["config-only"]).toBeUndefined();
    expect(yuga.locales["instance-only"]).toBeUndefined();
    expect(locales["instance-only"]).toBeUndefined();
    expect(locales["config-only"]).toBeUndefined();
  });

  it("should get the locale of a factory", () => {
    expect(yuga.locale()).toBe("en");
  });

  it("should make a new factory for another locale, the factory it is called on stays as it is", async () => {
    const other = base.with(localesAddon, formatAddon, customParseFormat);
    const french = await yuga.locale("fr");

    expect(french).not.toBe(yuga);
    expect(french.locale()).toBe("fr");
    expect(french("2024-05-15").locale()).toBe("fr");
    expect(french("2024-05-15").format("dddd")).toBe("mercredi");
    expect(yuga.locale()).toBe("en");
    expect(yuga("2024-05-15").locale()).toBe("en");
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
    expect(await yuga.locale("en")).toBe(yuga);
    expect(await yuga.locale("EN")).toBe(yuga);
    expect(await yuga.locale("xx-unknown-tag-!")).toBe(yuga);
    expect(await yuga.locale(<never>5)).toBe(yuga);
    expect(await yuga.locale(<never>{ name: "fr" })).toBe(yuga);
    expect(await yuga.locale(<never>["fr"])).toBe(yuga);

    const french = await yuga.locale("fr");

    expect(await french.locale("xx-unknown-tag-!")).toBe(french);
    expect(french.locale()).toBe("fr");
  });

  it("should ignore every argument but the tag and the options, nothing registers or merges with them", async () => {
    const factory = <(name: string, ...rest: never[]) => ReturnType<typeof yuga.locale>>(
      (<unknown>yuga.locale)
    );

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
    expect(yuga().locale(tag).locale()).toBe(name);
    expect(yuga("2024-05-15", { locale: tag }).locale()).toBe(name);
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
    expect((<{ custom?: unknown }>merged).custom).toEqual({ a: 1 });
    expect(merged.months[0]).toBe("January");
    expect(Object.keys({ ...merged })).toContain("months");
    expect(locale(<never>{ ...merged, name: "x-alias" })).toBe("x-alias");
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
    locale(<never>Object.create(yuga.en));
    expect(locale("en", <never>{ weekStart: 3 })).toBe("en");
    expect(locales["en"]!.name).toBe("en");
    expect(locales["en"]!.weekStart).toBe(3);
    locale("en", <never>{ weekStart: 0 });
  });

  it("should register nothing for a partial object over an unknown name", () => {
    expect(locale("xx", { weekStart: 1 } as never)).toBeNull();
    expect(locales["xx"]).toBeUndefined();
  });

  it("should register locale objects by their name with define, for every factory", async () => {
    const pirate = {
      months: en.months.map((month) => `${month}, arr`),
      weekdays: en.weekdays,
      ordinal: en.ordinal,
    };
    const other = base.with(localesAddon, formatAddon);

    expect(yuga.define({ locales: { pirate } })).toBeNull();
    expect(locales["pirate"]?.months).toEqual(pirate.months);
    // NOTE: Registering doesn't set it: a factory made for it does.
    expect(yuga.locale()).toBe("en");
    expect(yuga("2024-05-15").locale()).toBe("en");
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
    const view = <Record<string, unknown>>(<unknown>yuga.locales);
    const english = yuga.locales["en"];

    expect(() => {
      view["en"] = {};
    }).toThrow(TypeError);
    expect(() => {
      delete view["en"];
    }).toThrow(TypeError);
    expect(() => {
      (<Record<string, unknown>>(<unknown>yuga.Ls))["en"] = {};
    }).toThrow(TypeError);
    expect(() => Object.defineProperty(view, "xx-view", { value: {} })).toThrow(TypeError);
    expect(() => Object.setPrototypeOf(view, null)).toThrow(TypeError);
    expect(yuga.locales["en"]).toBe(english);
    expect(yuga.locales["xx-view"]).toBeUndefined();
    expect(yuga.Ls).toBe(yuga.locales);
  });

  it("should register locale objects by their name in lowercase", () => {
    const custom = { ...en, name: "en-GB", weekStart: 3 };

    expect(locale(custom)).toBe("en-gb");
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
    expect((await yuga.locale(name))("2027-12-31 13:05").locale(name).format("A")).toBe(text);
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

    expect(Object.keys(custom)).not.toContain("$months");
    expect(yuga("2024-05-15").locale(custom).format("D MMMM")).toBe("15 май");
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

  it("should use them for short months after a day, the same as Day.js's ru", () => {
    expect(yuga("2024-05-15").locale("ru").format("D MMM")).toBe("15 мая");
    expect(yuga("2024-05-15").locale("ru").format("MMM")).toBe("май");
    expect(dayjs("2024-05-15").locale(ru).format("D MMM")).toBe("15 мая");
    expect(dayjs("2024-05-15").locale(ru).format("MMM")).toBe("май");
    // NOTE: Intl abbreviates June in a date (CLDR's "июн.", every engine), Day.js doesn't.
    expect(yuga("2024-06-15").locale("ru").format("D MMM")).toBe("15 июн.");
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

          expect(yuga(value!, format!, name).format("YYYY-MM-DD")).toBe(expected);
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
    const loaded = await yuga.locale(name);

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
  ])("should document the differences of %s", (name, expected) => {
    const intl = locales[locale(name) ?? ""];

    const differences = templates.filter((template) =>
      dates.some(
        (date) =>
          yuga(date).locale(name).format(template) !== moment(date).locale(name).format(template)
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

    locale(custom);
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
    expect((<any>base).locale).toBeUndefined();
    expect((<any>base).locales).toBeUndefined();
    expect((<any>base).en).toBeUndefined();
  });

  it("should read an instance with a locale option, without a locale method", () => {
    const instance = base("2024-05-15", <any>{ locale: "fr" });

    expect(instance.isValid()).toBe(true);
    expect((<any>instance).locale).toBeUndefined();
    expect((<any>base("2024-05-15")).locale).toBeUndefined();
  });

  it("should never throw for what an instance can't resolve", () => {
    for (const value of ["", " ", "x-y-z-", "en_US", "\u0000", <never>null, <never>1, <never>{}]) {
      expect(() => base("2024-05-15", <any>{ locale: value })).not.toThrow();
      expect(base("2024-05-15", <any>{ locale: value }).isValid()).toBe(true);
    }
  });

  it("should make the locale of an instance with the addon", () => {
    const intl = base.with(localesAddon);

    expect(intl("2024-05-15", { locale: "fr" }).locale()).toBe("fr");
  });

  it("should resolve English and registered locale objects with the addon", async () => {
    const custom = { ...en, name: "without-addon", weekStart: 1 };
    const intl = base.with(localesAddon, formatAddon, bounds);

    try {
      expect(await intl.locale("en")).toBe(intl);
      expect(await intl.locale("EN")).toBe(intl);
      intl.define({ locales: { "without-addon": <never>custom } });
      expect((await intl.locale("without-addon")).locale()).toBe("without-addon");
      expect(intl.locale()).toBe("en");
      expect(intl("2024-05-15").locale("without-addon").locale()).toBe("without-addon");
      expect(intl("2024-05-15", { locale: "without-addon" }).startOf("week").format("D")).toBe(
        "13"
      );
    } finally {
      delete locales["without-addon"];
    }
  });

  it("should never throw for what it can't resolve with the addon", async () => {
    const intl = base.with(localesAddon, formatAddon);

    for (const value of ["", " ", "x-y-z-", "en_US", "\u0000", <never>null, <never>1, <never>{}]) {
      // oxlint-disable-next-line no-await-in-loop -- one at a time.
      await expect(intl.locale(value)).resolves.toBeTypeOf("function");
      expect(() => intl("2024-05-15").locale(value)).not.toThrow();
      expect(() => intl("2024-05-15", { locale: value }).format("MMMM")).not.toThrow();
    }
  });

  // NOTE: Locales every engine has data for: Chromium's ICU has no Welsh, Basque, Galician or Interlingua, so
  // `Intl` falls back to English for them there.
  it("should build the same tags with the addon", async () => {
    const intl = base.with(localesAddon);

    expect((await intl.locale("pt")).locale()).toBe("pt");
    expect(intl.locale()).toBe("en");
    expect(intl("2024-05-15").locale("ja").locale()).toBe("ja");
    expect(intl("2024-05-15", { locale: "uk" }).locale()).toBe("uk");
    // NOTE: Registered locales are shared by every factory, so this one is deleted again for the tests that read it.
    intl.define({ locales: { nl: <never>{ weekStart: 3 } } });
    expect((await intl.locale("nl")).locale()).toBe("nl");
    expect(locales["nl"]?.weekStart).toBe(3);
    // NOTE: The day periods of nl are read from Intl later (CLDR's, with the word pack).
    delete locales["nl"];
    expect(await intl.locale("en")).toBe(intl);
  });
});

// NOTE: Safari on macOS has Apple's data, these are CLDR's text, the same in every engine (#444).
const at = (iso: string, name: string, template: string) =>
  yuga.utc(iso).locale(name).format(template);

// NOTE: CLDR's day periods are in the word packs (an engine's data differs, Apple's).
const withPack = async (iso: string, name: string, template: string) =>
  (await yuga.locale(name)).utc(iso).locale(name).format(template);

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
    ["gu", "MMM", "ડિસે"],
  ])("should write %s's %s in CLDR's words", (name, template, text) => {
    expect(at("2027-12-31T13:05:09", name, template)).toBe(text);
  });

  it("should write the short weekdays of ru in lowercase and ar's as its long ones", () => {
    expect(at("2027-12-31T13:05:09", "ru", "dddd ddd dd")).toBe("пятница пт пт");
    expect(at("2027-12-31T13:05:09", "ar", "dddd ddd")).toBe("الجمعة الجمعة");
  });

  it("should write the months of el in the genitive, standalone too", () => {
    expect(at("2027-12-31T13:05:09", "el", "MMMM")).toBe("Δεκεμβρίου");
    expect(at("2027-12-31T13:05:09", "el", "D MMMM")).toBe("31 Δεκεμβρίου");
  });

  it("should abbreviate March, June and July of ru in a date", () => {
    expect(at("2024-03-15", "ru", "D MMM")).toBe("15 мар.");
    expect(at("2024-06-15", "ru", "D MMM")).toBe("15 июн.");
    expect(at("2024-07-15", "ru", "D MMM")).toBe("15 июл.");
    expect(at("2024-05-15", "ru", "D MMM")).toBe("15 мая");
  });

  it("should write September of en-gb as Sept", () => {
    expect(at("2024-09-15", "en-gb", "MMM D MMM")).toBe("Sept 15 Sept");
  });
});

// NOTE: A module is evaluated once: the loader returns the same pack every time.
// NOTE: The warnings about a tag: probes of other tests may still be running, they are not this one's.
const about = (warn: { mock: { calls: string[][] } }, tag: string) =>
  warn.mock.calls.map(([message]) => String(message)).filter((text) => text.includes(`"${tag}"`));

const pack = (key: string, text: string) => {
  const module = { default: { [key]: text } };

  return async () => module;
};

describe("yuga.locale, the word packs of a language", () => {
  // NOTE: The packs belong to the factory that loaded them: each test makes the maps of its own
  // factory (a factory is cached by its addons, the ones here are a combination of their own).
  const names = [
    "fr-ca",
    "fr",
    "zh-tw",
    "zh-hant",
    "zh-cn",
    "zh",
    "nb",
    "no",
    "pt-br",
    "pt",
    "en-gb",
    "xx",
    "az-cyrl",
    "az",
    "pa-arab",
    "pa",
    "ja",
    "sr",
    "sr-latn",
    "uz",
    "uz-cyrl",
    "zh-latn",
    "zh-hans",
    "ar",
    "ar-eg",
  ];

  afterAll(() => {
    for (const name of names) delete locales[name];
  });

  it("should load the pack of the language for a tag without a region, not the one of its likely region", async () => {
    const intl = base.with(localesAddon, bounds);

    registerPacks(intl, "test-region", async () => ({
      default: {
        ar: async () => ({ default: { region: "language" } }),
        "ar-EG": async () => ({ default: { region: "Egypt" } }),
      },
    }));

    const arabic = await intl.locale("ar");
    const egyptian = await intl.locale("ar-EG");

    expect((<Record<string, string>>(<object>arabic.locales["ar"]))["region"]).toBe("language");
    expect((<Record<string, string>>(<object>egyptian.locales["ar-eg"]))["region"]).toBe("Egypt");
  });

  it("should load the pack of the language of a tag, in every addon that has packs, with one call", async () => {
    const intl = base.with(localesAddon, formatAddon, bounds);

    registerPacks(intl, "test-a", async () => ({
      default: {
        fr: pack("packA", "a-fr"),
        "zh-Hant": pack("packA", "a-hant"),
        zh: pack("packA", "a-zh"),
        no: pack("packA", "a-no"),
        pt: pack("packA", "a-pt"),
      },
    }));
    registerPacks(intl, "test-b", async () => ({
      default: { fr: pack("packB", "b-fr"), pt: pack("packB", "b-pt") },
    }));

    const french = await intl.locale("fr-CA");

    // NOTE: Both packs are merged over the tag's locale and the language's.
    expect(french.locales["fr-ca"]).toMatchObject({ name: "fr-ca", packA: "a-fr", packB: "b-fr" });
    expect(french.locales["fr"]).toMatchObject({ name: "fr", packA: "a-fr", packB: "b-fr" });
    expect(french.locale()).toBe("fr-ca");
    expect((await french.locale("fr-CA")).locale()).toBe("fr-ca");
    // NOTE: The factory it was called on has none of them.
    expect(intl.locales["fr-ca"]).not.toMatchObject({ packA: "a-fr" });
    expect(locales["fr-ca"]).not.toMatchObject({ packA: "a-fr" });
  });

  it("should find the pack by the tag's likely subtags: zh-TW is Traditional, zh-CN is Simplified", async () => {
    const intl = base.with(localesAddon);

    registerPacks(intl, "test-a", async () => ({
      default: {
        "zh-Hant": pack("packA", "a-hant"),
        zh: pack("packA", "a-zh"),
        no: pack("packA", "a-no"),
        pt: pack("packA", "a-pt"),
      },
    }));
    registerPacks(intl, "test-b", async () => ({ default: { pt: pack("packB", "b-pt") } }));

    const traditional = await intl.locale("zh-TW");

    expect(traditional.locales["zh-tw"]).toMatchObject({ packA: "a-hant" });
    expect(traditional.locales["zh-hant"]).toMatchObject({ packA: "a-hant" });
    expect((await intl.locale("zh-CN")).locales["zh-cn"]).toMatchObject({ packA: "a-zh" });
    expect((await intl.locale("nb")).locales["nb"]).toMatchObject({ packA: "a-no" });
    expect((await intl.locale("pt-BR-u-ca-gregory")).locales["pt-br"]).toMatchObject({
      packA: "a-pt",
      packB: "b-pt",
    });
  });

  it("should find the pack by CLDR's parent locale before the language: en-KE is en-001, es-GT is es-419", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);

    registerPacks(intl, "test-a", async () => ({
      default: {
        en: pack("packA", "a-en"),
        "en-001": pack("packA", "a-001"),
        "en-150": pack("packA", "a-150"),
        es: pack("packA", "a-es"),
        "es-419": pack("packA", "a-419"),
        "es-GT": pack("packA", "a-gt"),
        "pt-PT": pack("packA", "a-ptpt"),
        "en-IN": pack("packA", "a-in"),
        "hi-Latn": pack("packA", "a-hilatn"),
      },
    }));
    registerPacks(intl, "test-b", async () => ({
      default: { "en-001": pack("packB", "b-001") },
    }));

    expect((await intl.locale("en-KE")).locales["en-ke"]).toMatchObject({
      packA: "a-001",
      packB: "b-001",
    });
    // NOTE: `en-DE` is `en-150`'s, which is `en-001`'s.
    expect((await intl.locale("en-DE")).locales["en-de"]).toMatchObject({
      packA: "a-150",
      packB: "b-001",
    });
    // NOTE: A region's own pack comes first, a parent's before the language's.
    expect((await intl.locale("es-GT")).locales["es-gt"]).toMatchObject({ packA: "a-gt" });
    expect((await intl.locale("es-MX")).locales["es-mx"]).toMatchObject({ packA: "a-419" });
    expect((await intl.locale("pt-AO")).locales["pt-ao"]).toMatchObject({ packA: "a-ptpt" });
    // NOTE: The language's own regions: `es-ES` is Spanish's, `en-US` is English's.
    expect((await intl.locale("es-ES")).locales["es-es"]).toMatchObject({ packA: "a-es" });
    // NOTE: A script's parent (CLDR's `hi-Latn` is `en-IN`'s).
    expect((await intl.locale("hi-Latn")).locales["hi-latn"]).toMatchObject({ packA: "a-hilatn" });
    expect((await intl.locale("hi-Latn-IN-u-ca-gregory")).locales["hi-latn-in"]).toMatchObject({
      packA: "a-hilatn",
    });
  });

  it("should load nothing for a tag with no pack, English, or an invalid tag, and never throw", async () => {
    const intl = base.with(localesAddon, bounds, localizedFormat);

    registerPacks(intl, "test-a", async () => ({ default: {} }));

    for (const tag of [
      "en",
      "en-US",
      "en-GB",
      "xx",
      "tlh-x-private",
      "",
      "not a tag",
      "x-",
      "e",
      "-",
      "fr_CA",
    ])
      // oxlint-disable-next-line no-await-in-loop -- one at a time.
      await expect(intl.locale(tag)).resolves.toBeTypeOf("function");

    await expect(intl.locale(<never>12)).resolves.toBeTypeOf("function");
    await expect(intl.locale(<never>{})).resolves.toBeTypeOf("function");
    expect(await intl.locale("en")).toBe(intl);
    expect(await intl.locale("xx")).toBe(intl);
  });

  it("should not give a language's pack to a tag of another script", async () => {
    const intl = base.with(localesAddon, bounds, customParseFormat);

    registerPacks(intl, "test-a", async () => ({
      default: { az: pack("packA", "a-az"), pa: pack("packA", "a-pa") },
    }));

    const cyrillic = await intl.locale("az-Cyrl");
    const arabic = await intl.locale("pa-Arab");

    expect(cyrillic.locales["az-cyrl"]?.["packA" as never]).toBeUndefined();
    expect(arabic.locales["pa-arab"]?.["packA" as never]).toBeUndefined();
    expect(cyrillic.locales["az"]?.["packA" as never]).toBeUndefined();
    // NOTE: The script the language is written in by default, and the tag that names it.
    expect((await intl.locale("az-Latn-AZ")).locales["az"]).toMatchObject({ packA: "a-az" });
    expect((await intl.locale("pa")).locales["pa"]).toMatchObject({ packA: "a-pa" });
  });

  it("should give a language's pack to the tags of its default script only: sr, uz and zh", async () => {
    const intl = base.with(localesAddon, bounds, customParseFormat, formatAddon);

    registerPacks(intl, "test-a", async () => ({
      default: {
        sr: pack("packA", "a-sr"),
        uz: pack("packA", "a-uz"),
        zh: pack("packA", "a-zh"),
      },
    }));

    // NOTE: Serbian is Cyrillic by default, Uzbek Latin, Chinese Simplified.
    const other = await intl.locale("sr-Latn", { preload: ["uz-Cyrl", "zh-Latn"] });

    expect(other.locales["sr-latn"]?.["packA" as never]).toBeUndefined();
    expect(other.locales["uz-cyrl"]?.["packA" as never]).toBeUndefined();
    expect(other.locales["zh-latn"]?.["packA" as never]).toBeUndefined();
    expect(other.locales["sr"]?.["packA" as never]).toBeUndefined();

    const own = await intl.locale("sr-Cyrl-RS", { preload: ["uz-UZ", "zh-Hans"] });

    expect(own.locales["sr"]).toMatchObject({ packA: "a-sr" });
    expect(own.locales["uz"]).toMatchObject({ packA: "a-uz" });
    expect(own.locales["zh-hans"]).toMatchObject({ packA: "a-zh" });
    expect(own.locales["zh"]).toMatchObject({ packA: "a-zh" });
  });

  it("should leave a locale that has the whole pack as it is, a second load or the language after its tag", async () => {
    const intl = base.with(localesAddon, bounds, localizedFormat);
    const loaders = { pt: pack("packA", "a-pt") };

    registerPacks(intl, "test-a", async () => ({ default: loaders }));
    registerPacks(intl, "test-b", async () => ({ default: {} }));

    const brazilian = await intl.locale("pt-BR");
    const [tag, language] = [brazilian.locales["pt-br"], brazilian.locales["pt"]];

    expect(tag).toMatchObject({ packA: "a-pt" });
    expect(language).toMatchObject({ packA: "a-pt" });

    const again = await (await brazilian.locale("pt-BR")).locale("pt");

    expect(again.locales["pt-br"]).toBe(tag);
    expect(again.locales["pt"]).toBe(language);
  });

  it("should fill in a locale registered with an object, never replace what it has", async () => {
    const intl = base.with(localesAddon, bounds, customParseFormat, localizedFormat);
    const again = base.with(localesAddon, bounds, formatAddon, localizedFormat);

    for (const factory of [intl, again])
      registerPacks(factory, "test-a", async () => ({
        default: {
          ja: async () => ({ default: { packA: "a-ja", packB: "b-ja" } }),
        },
      }));
    intl.define({ locales: { ja: { packA: "mine" } as never } });
    expect((await intl.locale("ja")).locales["ja"]).toMatchObject({ packA: "mine", packB: "b-ja" });
    // NOTE: The same after the user registers again, for a factory that loads after it.
    intl.define({ locales: { ja: { packB: "mine too" } as never } });
    expect((await again.locale("ja")).locales["ja"]).toMatchObject({
      packA: "mine",
      packB: "mine too",
    });
  });

  it("should reject when a pack can't be loaded, the environment's failure", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon, customParseFormat);

    registerPacks(intl, "test-b", async () => ({
      default: {
        fr: async () => {
          throw new Error("offline");
        },
      },
    }));

    await expect(intl.locale("fr")).rejects.toThrow("offline");
  });

  it("should keep a locale an instance asks for after it asked for 512 other tags", () => {
    const intl = base.with(localesAddon, bounds, formatAddon);

    for (let n = 0; n < 520; n++) intl("2024-05-15").locale(`zz-x-t${n}`);

    expect(intl("2024-05-15").locale("fr").locale()).toBe("fr");
    expect(intl("2024-05-15").locale("zz-x-t519").locale()).toBe("en");
  });

  it("should load the packs of a tag after 512 others were asked for", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);

    await Promise.all(Array.from({ length: 515 }, (_, n) => intl.locale(`zz-x-t${n}`)));

    expect((await intl.locale("fr")).locale()).toBe("fr");
    expect((await intl.locale("fr")).locale()).toBe("fr");
  });

  it("should load the packs of more languages into the same factory with preload", async () => {
    const intl = base.with(localesAddon, bounds, localizedFormat, formatAddon);

    registerPacks(intl, "test-a", async () => ({
      default: { fr: pack("packA", "a-fr"), de: pack("packA", "a-de"), he: pack("packA", "a-he") },
    }));

    const app = await intl.locale("fr", { preload: ["de", "he"] });

    expect(app.locale()).toBe("fr");
    expect(app.locales["fr"]).toMatchObject({ packA: "a-fr" });
    expect(app.locales["de"]).toMatchObject({ packA: "a-de" });
    expect(app.locales["he"]).toMatchObject({ packA: "a-he" });
    expect(
      (<Record<string, string>>(<object>(await app.locale("de")).locales["he"]))["packA"]
    ).toBe("a-he");
    expect(await intl.locale("fr", { preload: ["de", "he"] })).toBe(app);
    expect(intl.locales["de"]).not.toMatchObject({ packA: "a-de" });
  });

  it("should give the packs to the factories made from the one that loaded them, not to a plain one", async () => {
    const intl = base.with(localesAddon, bounds, localizedFormat, customParseFormat);

    registerPacks(intl, "test-a", async () => ({
      default: { de: pack("packA", "a-de") },
    }));

    const german = await intl.locale("de");

    expect(german.tz.default("UTC").locales["de"]).toMatchObject({ packA: "a-de" });
    expect(german.with(formatAddon).locales["de"]).toMatchObject({ packA: "a-de" });
    expect(intl("2024-05-15").locale("de").locale()).toBe("de");
    expect(intl.locales["de"]).not.toMatchObject({ packA: "a-de" });
  });

  it("should keep the packs through chronology, and tell factories with different packs apart", async () => {
    // NOTE: An addon registers its packs in every factory it is installed in (the ones made from
    // this one included).
    const packed = defineAddon<undefined>((_, __, own) => {
      registerPacks(own, "test-a", async () => ({
        default: { de: pack("packA", "a-de"), fr: pack("packA", "a-fr") },
      }));
    });
    const intl = base.with(localesAddon, bounds, chronology, localizedFormat, packed);

    const german = await intl.locale("de");
    const hebrew = german.chronology("hebrew");
    const french = await german.locale("fr");

    expect(hebrew.locales["de"]).toMatchObject({ packA: "a-de" });
    expect(hebrew.chronology()).toBe("hebrew");
    expect(hebrew("2024-05-15").locale()).toBe("de");
    expect(french.locales["de"]).toMatchObject({ packA: "a-de" });
    expect(french.locales["fr"]).toMatchObject({ packA: "a-fr" });
    expect(german.locales["fr"]).not.toMatchObject({ packA: "a-fr" });
    expect(await german.locale("de")).toBe(german);
    expect(german.locale("de")).toBeInstanceOf(Promise);
    expect(await intl.locale("fr")).not.toBe(french);
    expect(german.tz.default("UTC").locale()).toBe("de");
  });

  it("should print the engine's text for a factory without packs, next to one with them", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);

    registerPacks(intl, "test-a", async () => ({ default: { fr: pack("marker", "pack") } }));

    const before = intl("2024-05-15", { utc: true }).locale("fr").format("MMMM");
    const loaded = await intl.locale("fr");

    expect(loaded.locales["fr"]).toMatchObject({ marker: "pack" });
    expect(intl.locales["fr"]).not.toMatchObject({ marker: "pack" });
    expect(intl("2024-05-15", { utc: true }).locale("fr").format("MMMM")).toBe(before);
    expect(loaded("2024-05-15", { utc: true }).format("MMMM")).toBe(before);
    expect(intl.locale()).toBe("en");
    expect(loaded.locale()).toBe("fr");
  });

  it("should warn once per tag in development when an instance asks for locale packs its factory never loaded", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    registerPacks(intl, "test-a", async () => ({ default: { fy: pack("packA", "a-frca") } }));

    try {
      intl("2024-05-15").locale("fy");
      intl("2024-05-16").locale("fy");
      await vi.waitFor(() => expect(about(warn, "fy")).toHaveLength(1));
      await (await intl.locale("fy"))("2024-05-15").locale("fy");
      intl("2024-05-15").locale("en");
      await Promise.resolve();

      expect(about(warn, "fy")).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });

  // NOTE: Node.js only: a browser's bundler replaces `process.env.NODE_ENV`, a stub doesn't reach it.
  it.runIf(isNode)("should not warn in production", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    registerPacks(intl, "test-a", async () => ({ default: { ky: pack("packA", "a-ky") } }));
    vi.stubEnv("NODE_ENV", "production");

    try {
      intl("2024-05-15").locale("ky");
      await new Promise((done) => setTimeout(done, 20));

      expect(about(warn, "ky")).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      warn.mockRestore();
    }
  });

  it("should read no key a factory doesn't have through its locales view", () => {
    const intl = base.with(localesAddon, bounds, formatAddon);

    expect(Object.getOwnPropertyDescriptor(intl.locales, "no-such-locale")).toBeUndefined();
    expect(Object.getOwnPropertyDescriptor(intl.locales, "en")?.value).toBe(intl.en);
  });

  it("should not warn for a tag no addon has a pack for", async () => {
    const intl = base.with(localesAddon, bounds, formatAddon);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      intl("2024-05-15").locale("fo");
      await new Promise((done) => setTimeout(done, 20));

      expect(about(warn, "fo")).toEqual([]);
    } finally {
      warn.mockRestore();
    }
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
      expect(yuga.locales["en"]!.months![0]).toBe("January");
    } finally {
      delete locales["frozen-test"];
    }
  });
});

// NOTE: Chromium builds ship without the data of some locales (Kinyarwanda's), their text is English's.
const has = (tag: string) => Intl.DateTimeFormat.supportedLocalesOf(tag).length > 0;

describe("word packs of names, templates and day periods (#444)", () => {
  const intl = base.with(localesAddon, formatAddon, localizedFormat);
  const tags = ["th", "fi", "en-au", "mr", "es", "es-mx", "es-cl", "rw"];

  afterEach(() => {
    for (const tag of tags) delete locales[tag];
  });

  // cspell:disable
  for (const [tag, date, token, text] of [
    ["th", "2027-12-31", "ddd", "ศุกร์"],
    ["mr", "2027-12-31", "dd", "शु"],
    ["rw", "2027-12-31", "ddd", "Gnu."],
    ["en-AU", "2024-07-04", "ll", "4 July 2024"],
    ["fi", "2027-12-31", "ll", "31. joulu 2027"],
    ["es-CL", "2024-09-05", "D MMM", "5 sept"],
  ] as const)
    it.skipIf(!has(tag))(
      `should write CLDR's ${token} of ${tag} after its pack is loaded`,
      async () => {
        const loaded = await intl.locale(tag);

        expect(loaded(date).locale(tag).format(token)).toBe(text);
      }
    );
  // cspell:enable

  it("should replace the names of a locale that was built before its pack was loaded", async () => {
    const own = base.with(localesAddon, formatAddon, localizedFormat, bounds);

    expect(own("2024-07-04").locale("en-AU").format("MMM")).toBeTypeOf("string");

    const loaded = await own.locale("en-AU");

    expect(loaded("2024-09-05").locale("en-AU").format("MMM")).toBe("Sept");
  });

  it("should write CLDR's day periods of Spanish and of the regions that differ", async () => {
    const loaded = await intl.locale("es", { preload: ["es-MX"] });

    expect(loaded("2024-06-15T15:00:00").locale("es").format("a A")).toBe("p. m. P. M.");
    expect(loaded("2024-06-15T09:00:00").locale("es").format("a A")).toBe("a. m. A. M.");
    expect(loaded("2024-06-15T15:00:00").locale("es-MX").format("a A")).toBe("p.m. P.M.");
  });

  // cspell:ignore terça
  it("should write the abbreviated weekdays of Portugal's regions as CLDR does", async () => {
    const loaded = await intl.locale("pt-AO", { preload: ["pt-PT", "pt"] });

    expect(loaded("2024-03-05").locale("pt-PT").format("ddd")).toBe("terça");
    expect(loaded("2024-03-05").locale("pt-AO").format("ddd")).toBe("terça");
    expect(loaded("2024-03-05").locale("pt-AO").format("llll")).toBe(
      "terça, 5 de mar. de 2024 às 00:00"
    );
  });

  it("should keep the hour cycle of a tag after the pack of its language is loaded", async () => {
    const loaded = await intl.locale("zh-Hant-CN-u-hc-h23");

    expect(loaded("2027-12-31T23:05:00").locale("zh-Hant-CN-u-hc-h23").format("LT")).toBe("23:05");
  });

  // cspell:ignore hanidec
  it("should keep the digits of a tag after the pack of its language is loaded", async () => {
    const loaded = await intl.locale("yue-Hans-u-nu-hanidec");

    expect(loaded("2027-11-30T23:05:00").locale("yue-Hans-u-nu-hanidec").format("MMM")).toBe(
      new Intl.DateTimeFormat("yue-Hans-u-nu-hanidec", { month: "short" }).format(
        new Date(2027, 10, 15)
      )
    );
  });

  it("should replace the names with the pack of a language loaded after the pack of its region", async () => {
    const region = await intl.locale("es-MX");
    const loaded = await region.locale("es");

    expect(loaded("2024-06-15T15:00:00").locale("es").format("a")).toBe("p. m.");
  });

  it("should keep the names a locale was registered with, a pack only fills in what it lacks", async () => {
    const own = ["a", "b", "c", "d", "e", "f", "g"];

    // NOTE: A factory of its own, one that loaded `th` before doesn't see a locale registered after.
    const fresh = base.with(localesAddon, formatAddon, localizedFormat, bounds);

    intl.define({ locales: { th: { weekdaysShort: own } as never } });

    const loaded = await fresh.locale("th");

    expect(loaded("2027-12-31").locale("th").format("ddd")).toBe("f");
  });

  it("should map each tag to the loader of its pack, the same module", async () => {
    const modules = import.meta.glob<{ default: object }>("../../src/locale/words/*.ts");
    const files = Object.keys(modules).map((path) => /([^/]+)\.ts$/.exec(path)![1]!);

    expect(Object.keys(wordPacks).toSorted()).toEqual(files.toSorted());

    for (const tag of files)
      // oxlint-disable-next-line no-await-in-loop -- one at a time.
      expect(await wordPacks[tag]!()).toBe(await modules[`../../src/locale/words/${tag}.ts`]!());
  });
});

describe("yuga.locale, a tag with a calendar on a factory that has packs", () => {
  it("should not put a pack in the registry every factory shares", async () => {
    const own = base.with(localesAddon, formatAddon, chronology, bounds);

    registerPacks(own, "test-a", async () => ({ default: { "fr-CA": pack("marker", "pack") } }));

    const loaded = await own.locale("fr-CA");

    loaded("2024-05-15").locale("fr-CA-u-ca-gregory");

    expect(loaded.locales["fr-ca"]).toMatchObject({ marker: "pack" });
    expect(own.locales["fr-ca"]).not.toMatchObject({ marker: "pack" });
    expect(base.with(localesAddon).locales["fr-ca"]).not.toMatchObject({ marker: "pack" });
  });
});
