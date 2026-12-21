import { expectTypeOf, test } from "vitest";
import { defineAddon, yuga } from "yugajs";
import { locales } from "yugajs/addons/locales";

const factory = yuga.with(locales);
const defineOther = defineAddon<undefined, "other">(() => {});

const custom: yuga.Locale = { ...factory.en, name: "en-custom", weekStart: 1, yearStart: 4 };

// NOTE: The addon adds `locale`, the registry and the `locale` option: it builds locales from any tag.
export const tagged: yuga.Yuga<"locales">[] = [
  factory().locale("fr"),
  factory("2024-05-15", { locale: "he-u-ca-hebrew" }),
  factory("2024-05-15").locale("de-AT"),
  factory("2024-05-15", { locale: custom }),
  factory().locale(custom),
  factory().locale("en-custom-instance", custom),
];
export const registry: Record<string, yuga.Locale> = factory.locales;
export const registryAlias: Record<string, yuga.Locale> = factory.Ls;
export const english: yuga.Locale = factory.en;

test("addons/locales types, a factory with the addon takes any tag", () => {
  expectTypeOf(factory().locale("fr")).toEqualTypeOf<yuga.Yuga<"locales">>();
  expectTypeOf(factory().locale()).toBeString();
  expectTypeOf(factory.locale("fr")).toBeString();
});

test("addons/locales types, the instance and the factory locale overloads", () => {
  // The instance: a getter, and a setter that returns the instance.
  expectTypeOf(factory().locale).toBeCallableWith();
  expectTypeOf(factory().locale).toBeCallableWith("fr");
  expectTypeOf(factory().locale).toBeCallableWith("fr", custom);
  expectTypeOf(factory().locale).toBeCallableWith(custom);
  expectTypeOf(factory().locale("fr", custom)).toEqualTypeOf<yuga.Yuga<"locales">>();
  // The factory: the global locale's name, and a `true` to set it on the instance's level only.
  expectTypeOf(factory.locale()).toBeString();
  expectTypeOf(factory.locale("en-global", custom)).toBeString();
  expectTypeOf(factory.locale("en-local", undefined, true)).toEqualTypeOf<string | null>();
  // @ts-expect-error -- a locale name is a string.
  factory().locale(1);
  // @ts-expect-error -- the third argument is `true`.
  factory.locale("en-local", undefined, false);
  // @ts-expect-error -- `weekStart` is a weekday, 0 to 6.
  factory.locale({ ...custom, weekStart: 9 });
  // @ts-expect-error -- `yearStart` is 1 to 7.
  factory.locale({ ...custom, yearStart: 0 });
});

test("addons/locales types, the registry, `en` and the option", () => {
  expectTypeOf(factory.locales).toEqualTypeOf<Record<string, yuga.Locale<"locales">>>();
  expectTypeOf(factory.Ls).toEqualTypeOf<Record<string, yuga.Locale<"locales">>>();
  expectTypeOf(factory.en).toEqualTypeOf<yuga.Locale<"locales">>();
  expectTypeOf<yuga.Options>().not.toHaveProperty("locale");
  // @ts-expect-error -- a locale is a name or a locale object.
  factory("2024-05-15", { locale: 1 });
  // @ts-expect-error -- a locale option is the instance's `locale`, not a number.
  factory("2024-05-15", { locale: ["fr"] });
});

test("addons/locales types, a factory without it has none of its members", () => {
  // @ts-expect-error -- the plain factory has no `locale()`.
  yuga().locale("fr");
  // @ts-expect-error -- nor the instance getter.
  yuga().locale();
  // @ts-expect-error -- nor the global one.
  yuga.locale();
  // @ts-expect-error -- nor the registry.
  void yuga.locales;
  // @ts-expect-error -- nor its alias.
  void yuga.Ls;
  // @ts-expect-error -- nor `en`.
  void yuga.en;
  // @ts-expect-error -- `locale` is an option only with the addon.
  yuga("2024-05-15", { locale: "fr" });
  // @ts-expect-error -- and a factory with another addon doesn't have them.
  void yuga.with(defineOther).locales;
});

test("addons/locales types, locale.load loads the word packs of a language", async () => {
  expectTypeOf(factory.locale.load("fr-CA")).toEqualTypeOf<Promise<void>>();
  // @ts-expect-error -- the tag is a string.
  void factory.locale.load(1);
  // NOTE: A call still sets and gets the locale as it did.
  expectTypeOf(factory.locale()).toEqualTypeOf<string>();
  expectTypeOf(factory.locale("fr")).toEqualTypeOf<string>();
  expectTypeOf(factory.locale("fr", undefined, true)).toEqualTypeOf<string | null>();
  // NOTE: A partial locale is merged over the locale of the name.
  expectTypeOf(factory.locale("fr", { weekStart: 1 })).toEqualTypeOf<string>();
});

test("addons/locales types, resolveLocale takes a partial locale", () => {
  const { resolveLocale } = factory.$;

  expectTypeOf(resolveLocale)
    .parameter(1)
    .toEqualTypeOf<Partial<yuga.Locale<"locales">> | undefined>();
  expectTypeOf(resolveLocale("fr")).toEqualTypeOf<
    [name: string, locale: yuga.Locale] | undefined
  >();
  resolveLocale("fr", { weekStart: 1 });
  resolveLocale("fr", { name: "fr", months: factory.en.months });
  // @ts-expect-error -- not a field of a locale.
  resolveLocale("fr", { bogus: 1 });
  // @ts-expect-error -- a name is a string.
  resolveLocale("fr", { name: 1 });
  // @ts-expect-error -- not an object.
  resolveLocale("fr", 1);
  // @ts-expect-error -- not an object.
  resolveLocale("fr", "de");
});
