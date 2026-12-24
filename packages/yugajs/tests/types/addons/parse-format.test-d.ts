import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { parseFormat } from "yugajs/addons/parse-format";

const factory = yuga.with(parseFormat);

export const formats: (string | null)[] = [
  factory.parseFormat("Thursday, February 6th, 2014 9:20pm"),
  factory.parseFormat(1397418578),
  factory.parseFormat("03/04/2024", { preferredOrder: "DMY" }),
  factory.parseFormat("03/04/2024", { preferredOrder: "MDY", locale: "en-GB" }),
  factory.parseFormat("15 janvier 2024", { locale: "fr" }),
];

export const options: yuga.ParseFormatOptions = { preferredOrder: "YMD" };

// @ts-expect-error -- the locale is a name, `define` registers a locale object.
factory.parseFormat("15 janvier 2024", { locale: factory.locales["fr"]! });
// @ts-expect-error -- the orders are the 3 of a locale.
factory.parseFormat("03/04/2024", { preferredOrder: "DYM" });

// @ts-expect-error -- not a string or a number.
factory.parseFormat(new Date());

test("addons/parse-format types, a factory with the addon has it", () => {
  expectTypeOf(factory.parseFormat).returns.toEqualTypeOf<string | null>();
});

test("addons/parse-format types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga.parseFormat("2024-05-15");
});
