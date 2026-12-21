import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { locales } from "yugajs/addons/locales";
import { localizedFormat } from "yugajs/addons/localized-format";
import { templateFor } from "yugajs/helpers";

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
  expectTypeOf(locale.formats).toEqualTypeOf<Partial<Record<string, string>> | undefined>();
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
