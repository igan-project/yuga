import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { localizedFormat } from "yugajs/addons/localized-format";
import { templateFor } from "yugajs/addons/shared";

const factory = yuga.with(localizedFormat);

const locale: yuga.Locale<"localizedFormat" | "format" | "locales"> = {
  ...factory.en,
  name: "en-formats",
  formats: { LT: "HH:mm", L: "DD/MM/YYYY" },
};

export const formatted: string = factory().format("LT LTS L LL LLL LLLL l ll lll llll");
export const template: string = templateFor(factory.en, "LL");
export { locale };

test("addons/localized-format types, a factory with the addon takes `formats` in a locale", () => {
  factory().locale("en-formats-types", {
    ...factory.en,
    name: "en-formats-types",
    formats: { L: "DD" },
  });
  expectTypeOf(locale.formats).toEqualTypeOf<
    Partial<Record<yuga.LocalizedFormatKey, string>> | undefined
  >();
  expectTypeOf(factory().locale("en-formats-types").format).returns.toEqualTypeOf<string>();
});

test("addons/localized-format types, a factory without it rejects `formats`", () => {
  // NOTE: A factory with `locales` only.
  yuga.with(locales).locale("en-formats-plain", {
    ...factory.en,
    name: "en-formats-plain",
    // @ts-expect-error -- `formats` isn't a field of a locale without the addon.
    formats: { L: "DD" },
  });
});

test("addons/localized-format types, `formats` is keyed by the localized formats", () => {
  const formats: yuga.Locale<"localizedFormat">["formats"] = {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "DD/MM/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY HH:mm",
    LLLL: "dddd D MMMM YYYY HH:mm",
    l: "D/M/YYYY",
    ll: "D MMM YYYY",
    lll: "D MMM YYYY HH:mm",
    llll: "ddd D MMM YYYY HH:mm",
  };

  expectTypeOf<keyof NonNullable<typeof formats>>().toEqualTypeOf<yuga.LocalizedFormatKey>();
  // @ts-expect-error -- not a localized format.
  const bogus: typeof formats = { LLLLL: "x" };
  // @ts-expect-error -- not a localized format (a typo).
  const typo: typeof formats = { lt: "x" };
  // @ts-expect-error -- a template is a string.
  const number: typeof formats = { L: 1 };
  void [bogus, typo, number];
});
