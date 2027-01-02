import { expectTypeOf, test } from "vitest";
import { defineAddon, yuga } from "yugajs";
import { format } from "yugajs/addons/format";
import { isLeapYear } from "yugajs/addons/is-leap-year";

const factory = yuga.with(format);
const day = factory();

export const texts: string[] = [
  day.format(),
  day.format("dddd, MMMM Do YYYY"),
  day.format("[Today is] dddd"),
  factory().add(1, "day").format("YYYY-MM-DD"),
];
export const defaultFormat: string = factory.$.format;
// NOTE: The format addon installs `locales`: its members come with it.
export const localeName: string | null = day.localeName;
export const switched: yuga.Yuga<"format" | "locales"> = day.locale("fr");
export const registry: Record<string, yuga.Locale> = factory.locales;
export const english: yuga.Locale = factory.en;
factory.$.formatToken("QQ", (instance, tokenLocale, formatter) =>
  formatter(instance, "Q", tokenLocale)
);

test("addons/format types, a factory with the addon has `format`", () => {
  expectTypeOf(day.format).toBeCallableWith();
  expectTypeOf(day.format).toBeCallableWith("YYYY");
  expectTypeOf(day.format).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().add(1, "day")).toEqualTypeOf<yuga.Yuga<"format" | "locales">>();
  expectTypeOf(factory().locale("fr").format()).toBeString();
  // @ts-expect-error -- a template is a string.
  day.format(1);
});

test("addons/format types, the format tokens of `yuga.$`", () => {
  expectTypeOf(factory.$.format).toBeString();
  expectTypeOf(factory.$.formatToken).toBeFunction();
  // @ts-expect-error -- a token's formatter is a function.
  factory.$.formatToken("QQ", "Q");
  // @ts-expect-error -- a token's name is a string.
  factory.$.formatToken(1, () => "");
});

test("addons/format types, it installs the locales addon", () => {
  expectTypeOf(factory.locale()).toBeString();
  expectTypeOf(factory.locale("fr")).toEqualTypeOf<yuga.Factory<"format" | "locales">>();
  expectTypeOf(factory.locales).toEqualTypeOf<
    Readonly<Record<string, yuga.Locale<"format" | "locales">>>
  >();
  expectTypeOf(factory.Ls).toEqualTypeOf<
    Readonly<Record<string, yuga.Locale<"format" | "locales">>>
  >();
  expectTypeOf(factory.en).toEqualTypeOf<yuga.Locale<"format" | "locales">>();
  expectTypeOf(factory(factory(), { locale: "fr" }).localeName).toEqualTypeOf<string>();
  expectTypeOf(day.localeName).toEqualTypeOf<string>();
});

test("addons/format types, core and a factory with another addon have none of it", () => {
  // @ts-expect-error -- core has no `format`.
  yuga().format();
  // @ts-expect-error -- nor `format` with a template.
  yuga("2024-05-15").format("YYYY");
  // @ts-expect-error -- nor `locale()`.
  yuga().locale("fr");
  // @ts-expect-error -- nor the global `locale()`.
  yuga.locale();
  // @ts-expect-error -- nor the registry.
  void yuga.locales;
  // @ts-expect-error -- nor its alias.
  void yuga.Ls;
  // @ts-expect-error -- nor `en`.
  void yuga.en;
  // @ts-expect-error -- nor the `locale` option.
  yuga("2024-05-15", { locale: "fr" });
  // @ts-expect-error -- nor the format tokens.
  yuga.$.formatToken("QQ", () => "");
  // @ts-expect-error -- nor the default format.
  void yuga.$.format;
  // @ts-expect-error -- an addon that doesn't install `format` leaves the factory without it.
  yuga.with(isLeapYear)().format();
  const other = yuga.with(
    defineAddon<undefined, "other">({
      id: "other",
      install() {},
    })
  );
  // @ts-expect-error -- nor an addon of an app's own.
  other().format();
  // @ts-expect-error -- nor `locale()`.
  yuga.with(isLeapYear)().locale("fr");
});

const fromGenericFactory = <Ids extends string>(given: yuga.Factory<Ids | "format">) =>
  given().format();
const fromGenericInstance = <Ids extends string>(given: yuga.Yuga<Ids | "format">) =>
  given.add(1, "day").format("YYYY");
const fromTwoAddons = <Ids extends string>(given: yuga.Yuga<Ids | "format" | "isLeapYear">) =>
  given.isLeapYear() ? given.format("YYYY") : "";
// @ts-expect-error -- nothing says the factory has the addon.
export const unknownAddons = <Ids extends string>(given: yuga.Yuga<Ids>) => given.format();

test("addons/format types, a generic factory or instance that requires the addon has `format`", () => {
  expectTypeOf(fromGenericFactory(factory)).toBeString();
  expectTypeOf(fromGenericInstance(day)).toBeString();
  expectTypeOf(fromTwoAddons(yuga.with(format, isLeapYear)())).toBeString();
  // @ts-expect-error -- core has no `format`.
  fromGenericFactory(yuga);
  // @ts-expect-error -- core has no `format`.
  fromGenericInstance(yuga());
});

// NOTE: An addon's method has to stay a method, a subclass can't override a property with one.
declare const Base: new () => yuga.Yuga<"format" | "locales">;

class Sub extends Base {
  override format(template?: string): string {
    return `x${super.format(template)}`;
  }
}

test("addons/format types, a subclass can override the method of an addon", () => {
  expectTypeOf<Sub["format"]>().returns.toBeString();
});
