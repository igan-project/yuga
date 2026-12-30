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
  expectTypeOf(factory("15/05/2024", "DD/MM/YYYY")).toEqualTypeOf(factory("15/05/2024"));
});

test("addons/custom-parse-format types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga.$.parseTwoDigitYear("24");
  // @ts-expect-error -- not installed.
  expectTypeOf(yuga.$.tokensMap).toBeObject();
});

test("addons/custom-parse-format types, a format is accepted with the addon only (#492)", () => {
  const formats = ["DD/MM/YYYY", "YYYY-MM-DD"];

  // Every call with a format type-checks with the addon.
  factory("2024", { format: "YYYY" });
  factory("2024-02-30", { format: formats, strict: true });
  factory("2024", "YYYY", "fr", true);
  factory("2024", formats, true);
  factory.utc("2024", formats, "en", true);
  factory.tz("2024", "YYYY", "UTC");
  // A list of formats, as the main call and `utc` take.
  factory.tz("2024", formats, "UTC");
  expectTypeOf(factory.tz("2024", formats, "UTC")).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory.utc("2024", "YYYY")).toEqualTypeOf(factory("2024"));

  // And none does without it.
  // @ts-expect-error -- No `format` option without the addon.
  yuga("2024", { format: "YYYY" });
  // @ts-expect-error -- No `strict` option without the addon.
  yuga("2024-02-30", { strict: true });
  // @ts-expect-error -- No format overload without the addon.
  yuga("2024", "YYYY");
  // @ts-expect-error -- Nor for `tz`.
  yuga.tz("2024", "YYYY", "UTC");
  // @ts-expect-error -- Nor for `utc`.
  yuga.utc("2024", "YYYY");
});

test("addons/custom-parse-format types, text read by a format may not be a date", () => {
  const date = factory("15/05/2024", "DD/MM/YYYY");

  // @ts-expect-error: it isn't checked
  date.add(1, "day");
  if (date.isValid()) date.add(1, "day").format?.toString();
  else expectTypeOf(date.reason).toEqualTypeOf<yuga.Yuga.Reason>();
  expectTypeOf(date.or(factory())).toEqualTypeOf(factory());
});
