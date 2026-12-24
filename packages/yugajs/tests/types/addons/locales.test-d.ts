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
  factory("2024-05-15", { locale: "en-custom" }),
];
export const registry: Record<string, yuga.Locale> = factory.locales;
export const registryAlias: Record<string, yuga.Locale> = factory.Ls;
export const english: yuga.Locale = factory.en;

test("addons/locales types, a factory with the addon takes any tag", () => {
  expectTypeOf(factory().locale("fr")).toEqualTypeOf<yuga.Yuga<"locales">>();
  expectTypeOf(factory().locale()).toBeString();
  // A factory is immutable: a tag is a new factory with that default locale, no tag is the name.
  expectTypeOf(factory.locale("fr")).toEqualTypeOf<yuga.Factory<"locales">>();
  expectTypeOf(factory.locale()).toBeString();
});

test("addons/locales types, the instance and the factory locale overloads", () => {
  // The instance: a getter, and a setter that returns the instance.
  expectTypeOf(factory().locale).toBeCallableWith();
  expectTypeOf(factory().locale).toBeCallableWith("fr");
  // @ts-expect-error -- an instance takes no locale object with a name, `define` registers it.
  factory().locale("fr", custom);
  // @ts-expect-error -- an instance takes a name, `define` registers the locale object.
  factory().locale(custom);
  // @ts-expect-error -- the same for the `locale` option.
  factory("2024-05-15", { locale: custom });
  // The factory: the name of its locale, or a new factory with the tag's.
  expectTypeOf(factory.locale()).toBeString();
  expectTypeOf(factory.locale("en-global")).toEqualTypeOf<yuga.Factory<"locales">>();
  // A pack of a tag, its module, or packs of kinds.
  const pack: yuga.LocalePack = { tag: "fr", packs: [] };
  expectTypeOf(factory.locale(pack)).toEqualTypeOf<yuga.Factory<"locales">>();
  expectTypeOf(factory.locale({ default: pack })).toEqualTypeOf<yuga.Factory<"locales">>();
  expectTypeOf(factory.locale("fr", pack.packs)).toEqualTypeOf<yuga.Factory<"locales">>();
  // @ts-expect-error -- a locale name is a string.
  factory().locale(1);
  // @ts-expect-error -- the factory takes a tag only, `define` registers a locale.
  void factory.locale("en-global", custom);
  // @ts-expect-error -- not a locale object either.
  void factory.locale(custom);
  // @ts-expect-error -- and no third argument.
  void factory.locale("en-local", undefined, true);
  // `define` registers locales, by name, for every factory: a locale or a partial one.
  expectTypeOf(
    factory.define({ locales: { "en-custom": custom, fr: { weekStart: 1 } } })
  ).toBeNull();
  // @ts-expect-error -- a locale is an object.
  factory.define({ locales: { fr: 1 } });
});

test("addons/locales types, the registry, `en` and the option", () => {
  expectTypeOf(factory.locales).toEqualTypeOf<Readonly<Record<string, yuga.Locale<"locales">>>>();
  expectTypeOf(factory.Ls).toEqualTypeOf<Readonly<Record<string, yuga.Locale<"locales">>>>();
  // @ts-expect-error -- the registry is a read-only view, `define` registers.
  factory.locales["fr"] = custom;
  expectTypeOf(factory.en).toEqualTypeOf<yuga.Locale<"locales">>();
  expectTypeOf<yuga.Options>().not.toHaveProperty("locale");
  // @ts-expect-error -- a locale is a name or a locale object.
  factory("2024-05-15", { locale: 1 });
  // @ts-expect-error -- a locale option is the instance's `locale`, not a number.
  factory("2024-05-15", { locale: ["fr"] });
});

test("addons/locales types, `define` checks the ranges of the week and the year", () => {
  factory.define({ locales: { fr: { weekStart: 6, yearStart: 7 } } });
  factory.define({ locales: { fr: { weekStart: 0, yearStart: 1 } } });
  // @ts-expect-error -- weekStart is 0 to 6.
  factory.define({ locales: { fr: { weekStart: 7 } } });
  // @ts-expect-error -- weekStart is 0 to 6.
  factory.define({ locales: { fr: { ...custom, weekStart: -1 } } });
  // @ts-expect-error -- yearStart is 1 to 7.
  factory.define({ locales: { fr: { yearStart: 0 } } });
  // @ts-expect-error -- yearStart is 1 to 7.
  factory.define({ locales: { fr: { ...custom, yearStart: 8 } } });
});

test("addons/locales types, a factory without it has none of its members", () => {
  // @ts-expect-error -- the plain factory has no `locale()`.
  yuga().locale("fr");
  // @ts-expect-error -- nor the instance getter.
  yuga().locale();
  // @ts-expect-error -- nor the factory's one.
  yuga.locale();
  // NOTE: `locales` is a key of `Definitions` once the addon's types are loaded, whatever the
  // factory, so only a key nothing adds is an error.
  // @ts-expect-error -- a key nothing adds is no key.
  yuga.define({ other: 1 });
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

test("addons/locales types, locale takes a tag, a pack or packs and returns a factory", () => {
  expectTypeOf(factory.locale("fr-CA")).toEqualTypeOf<typeof factory>();
  expectTypeOf(factory.locale({ tag: "fr", packs: [] })).toEqualTypeOf<typeof factory>();
  expectTypeOf(factory.locale({ default: { tag: "fr", packs: [] } })).toEqualTypeOf<
    typeof factory
  >();
  expectTypeOf(factory.locale("fr-CA", [])).toEqualTypeOf<typeof factory>();
  // @ts-expect-error -- the tag is a string.
  void factory.locale(1);
  // @ts-expect-error -- the options of the promise are gone.
  void factory.locale("fr", { preload: ["de"] });
  // NOTE: A call gets the locale's name, or makes a new factory.
  expectTypeOf(factory.locale()).toEqualTypeOf<string>();
  expectTypeOf(factory.locale("fr")).toEqualTypeOf<yuga.Factory<"locales">>();
  // NOTE: A partial locale is merged over the locale of the name.
  expectTypeOf(factory.define({ locales: { fr: { weekStart: 1 } } })).toEqualTypeOf<null>();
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
