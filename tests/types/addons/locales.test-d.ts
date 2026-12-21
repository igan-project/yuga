import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { locales } from "yugajs/addons/locales";

const factory = yuga.with(locales);

// NOTE: The addon adds no members, it only builds locales from any tag.
export const tagged: yuga.Yuga<"locales">[] = [
  factory().locale("fr"),
  factory("2024-05-15", { locale: "he-u-ca-hebrew" }),
  factory("2024-05-15").locale("de-AT"),
];

test("addons/locales types, a factory with the addon takes any tag", () => {
  expectTypeOf(factory().locale("fr")).toEqualTypeOf<yuga.Yuga<"locales">>();
  expectTypeOf(factory().locale()).toBeString();
  expectTypeOf(factory.locale("fr")).toBeString();
});

test("addons/locales types, a factory without it still types a tag", () => {
  // NOTE: Without the addon the tag is typed but a locale isn't built from it, it returns `null`.
  expectTypeOf(yuga().locale("fr")).toEqualTypeOf<yuga.Yuga>();
});
