import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { customParseFormat } from "yugajs/addons/custom-parse-format";

const factory = yuga.with(customParseFormat);

export const days = [
  factory("15/05/2024", "DD/MM/YYYY"),
  factory("15 mai 2024", "D MMMM YYYY", "fr"),
  factory("2024-02-30", "YYYY-MM-DD", true),
  factory.utc("15/05/2024", "DD/MM/YYYY"),
  factory.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", "Asia/Tokyo"),
];
export const year: number = factory.$.parseTwoDigitYear("24");

test("addons/custom-parse-format types, a factory with the addon has its utils", () => {
  expectTypeOf(factory.$.parseTwoDigitYear).returns.toEqualTypeOf<number>();
  expectTypeOf(factory.$.tokensMap).toEqualTypeOf<Readonly<Record<string, string>>>();
  expectTypeOf(factory("15/05/2024", "DD/MM/YYYY").add(1, "day")).toEqualTypeOf(factory());
});

test("addons/custom-parse-format types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga.$.parseTwoDigitYear("24");
  // @ts-expect-error -- not installed.
  expectTypeOf(yuga.$.tokensMap).toBeObject();
});
