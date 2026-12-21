import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { localizedFormat } from "yugajs/addons/localized-format";
import { templateFor } from "yugajs/helpers";

const factory = yuga.with(localizedFormat);

const locale: yuga.Locale<"localizedFormat"> = {
  ...yuga.en,
  name: "en-formats",
  formats: { LT: "HH:mm", L: "DD/MM/YYYY" },
};

export const formatted: string = factory().format("LT LTS L LL LLL LLLL l ll lll llll");
export const template: string = templateFor(yuga.en, "LL");
export { locale };

test("addons/localized-format types, a factory with the addon takes `formats` in a locale", () => {
  factory().locale("en-formats-types", {
    ...yuga.en,
    name: "en-formats-types",
    formats: { L: "DD" },
  });
  expectTypeOf(locale.formats).toEqualTypeOf<Partial<Record<string, string>> | undefined>();
  expectTypeOf(factory().locale("en-formats-types").format).returns.toEqualTypeOf<string>();
});

test("addons/localized-format types, a factory without it rejects `formats`", () => {
  // @ts-expect-error -- `formats` isn't a field of a locale without the addon.
  yuga().locale("en-formats-plain", { ...yuga.en, name: "en-formats-plain", formats: { L: "DD" } });
});
