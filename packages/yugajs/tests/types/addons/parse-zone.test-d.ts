import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { parseZone } from "yugajs/addons/parse-zone";

const factory = yuga.with(parseZone);

export const results = [
  factory.parseZone("2024-01-01T10:00:00+05:00"),
  factory.parseZone(),
  factory.parseZone(new Date()),
  factory.parseZone(0),
  factory.parseZone(factory()),
  factory.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z"),
  factory.parseZone("2024-01-01 10:00 +05:00", ["YYYY-MM-DD HH:mm Z", "YYYY-MM-DD"]),
  factory.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", true),
  factory.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", "fr"),
  factory.parseZone("2024-01-01 10:00 +05:00", "YYYY-MM-DD HH:mm Z", "fr", true),
  factory.parseZone("2024-01-01 10:00 +05:00", undefined, "fr"),
];

export const offset: string | null = factory
  .parseZone("2024-01-01T10:00:00+05:00")
  .or(factory()).offset;

// NOTE: Core's offset of the last string it parsed, the text as written.
export const parsed: string | undefined = factory.$.offset;

// @ts-expect-error -- not an options object, the arguments are Moment.js's.
factory.parseZone("2024-01-01", { utc: true });

test("addons/parse-zone types, the instance keeps the factory's type", () => {
  expectTypeOf(factory.parseZone("2024-01-01T10:00:00+05:00")).toEqualTypeOf(factory("2024"));
});

test("addons/parse-zone types, a factory without it doesn't have it", () => {
  // @ts-expect-error -- not installed.
  yuga.parseZone("2024-01-01T10:00:00+05:00");
});

test("addons/parse-zone types, a date is valid and text may not be one", () => {
  expectTypeOf(factory.parseZone(factory())).toEqualTypeOf(factory());
  expectTypeOf(factory.parseZone()).toEqualTypeOf(factory());
});
