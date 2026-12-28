import { locales as addon } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { en, locales } from "@/addons/locales/registry.js";
import { locale } from "@/addons/locales/resolve.js";
import { describe, expect, it } from "vitest";

const intl = base.with(addon);

/**
 * A golden record of the lazy getters of `Intl` locales (`getters` of
 * `src/addons/locales/registry.ts`): the keys and their order, which of them are enumerable, what
 * each getter gives and what it leaves behind once read. It pins the shape through refactors of the
 * getters, nothing here is compared to Day.js.
 *
 * NOTE: The names are the ones of the ICU of Node.js (see `.nvmrc`), so this file doesn't run in
 * the browsers (see `vitest.config.ts`). When a Node.js update changes CLDR's names, check the
 * difference is only names and update the snapshot (`pnpm vitest run --project=unit -u
 * tests/unit/locale-getters.test.ts`).
 */

// NOTE: Other scripts and right-to-left ones, every `weekStart` and both `yearStart`s, languages
// whose months in a date differ from the standalone ones (the genitive of `ru`, `cs`, `pl`, `uk`,
// `fi`, `el`), numeric months (`ja`, `zh`, `ko`), ambiguous narrow weekdays and regions of `en`.
const names = [
  "en-us",
  "en-gb",
  "en-au",
  "en-in",
  "fr",
  "fr-ca",
  "de",
  "de-ch",
  "es",
  "es-mx",
  "it",
  "pt",
  "pt-br",
  "nl",
  "sv",
  "nb",
  "da",
  "fi",
  "ru",
  "uk",
  "pl",
  "cs",
  "el",
  "tr",
  "ja",
  "zh",
  "ko",
  "th",
  "hi",
  "ar",
  "ar-u-nu-latn",
  "he",
  "fa",
];

/**
 * The keys of the getters, in the order they are defined.
 */
const keys = [
  "months",
  "monthsShort",
  "weekdays",
  "weekdaysShort",
  "weekdaysMin",
  "$monthsShort",
  "$months",
  "weekStart",
  "yearStart",
  "ordinal",
] as const;

type Loose = Required<NonNullable<(typeof locales)[string]>>;

/**
 * A locale built out of `Intl` that nothing has read yet.
 */
const fresh = (name: string): Loose => {
  delete locales[name];

  expect(locale(intl.$.resolveLocale, name)).toBe(name);

  return <Loose>locales[name];
};

/**
 * Every own property of a locale, in order, and how it is defined.
 */
const shapeOf = (value: Loose) =>
  Object.entries(Object.getOwnPropertyDescriptors(value)).map(
    ([key, { enumerable, configurable, writable, get }]) =>
      `${key}: ${get ? "getter" : "value"}${enumerable ? " enumerable" : ""}${
        configurable ? " configurable" : ""
      }${writable ? " writable" : ""}`
  );

/**
 * A value a getter gave, `ordinal` as what it gives for a few numbers (`String` for every language
 * but English).
 */
const valueOf = (value: Loose[keyof Loose]) =>
  typeof value === "function"
    ? {
        isString: value === String,
        ordinals: [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map((number) =>
          (<(number: number) => string | number>value)(number)
        ),
      }
    : Array.isArray(value)
      ? // NOTE: One line per list of names, with its length.
        `${value.length}: ${value.join(" | ")}`
      : value;

const record = (name: string) => {
  const value = fresh(name);
  const before = { keys: Object.keys(value), shape: shapeOf(value) };
  const values = Object.fromEntries(keys.map((key) => [key, valueOf(value[key])]));

  return { before, values, after: { keys: Object.keys(value), shape: shapeOf(value) } };
};

describe("The lazy getters of Intl locales", () => {
  for (const name of names) {
    it(`${name} should keep its keys, flags and values`, () => {
      expect(record(name)).toMatchSnapshot();
    });
  }

  it("should give the same values whatever the order they are read in", () => {
    for (const name of names) {
      const forward = fresh(name);
      const forwardValues = keys.map((key) => valueOf(forward[key]));
      const backward = fresh(name);
      const backwardValues = keys
        .toReversed()
        .map((key) => valueOf(backward[key]))
        .toReversed();

      expect([name, backwardValues]).toEqual([name, forwardValues]);
      expect([name, shapeOf(backward)]).toEqual([name, shapeOf(forward)]);
    }
  });

  it("should read a value once, then keep it as a plain property", () => {
    const value = fresh("fr");

    for (const key of keys) {
      expect(Object.getOwnPropertyDescriptor(value, key)!.get).toBeTypeOf("function");

      const first = value[key];

      // NOTE: The names in a date stay an accessor, a locale that inherits it can have its own.
      const kept = Object.getOwnPropertyDescriptor(value, key)!;

      expect(typeof (key.startsWith("$") ? kept.set : kept.value)).not.toBe(
        key.startsWith("$") ? "undefined" : "function"
      );
      expect(!!kept.get).toBe(key.startsWith("$"));
      expect(value[key]).toBe(first);
    }
  });

  it("should keep the shape of the built-in en", () => {
    // NOTE: `en` is shared by every test of this file's module graph, its names may have been read.
    expect(Object.keys(en)).toEqual(["name", "weekdays", "months", "ordinal"]);
    expect({
      weekdays: valueOf(en.weekdays),
      months: valueOf(en.months),
      ordinal: valueOf(en.ordinal),
      shape: shapeOf(<Loose>en),
    }).toMatchSnapshot();
  });
});
