import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { zoneNames } from "yugajs/addons/zone-names";

const factory = yuga.with(zoneNames);

export const names: string[] = [
  factory().offsetName(),
  factory().offsetName("short"),
  factory().offsetName("long"),
  factory.tz("2024-05-15 10:00", "Asia/Tokyo").offsetName("long"),
];

test("addons/zone-names types, a factory with the addon has it", () => {
  expectTypeOf(factory().offsetName).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().add(1, "day").offsetName).toBeFunction();
});

test("addons/zone-names types, the type is short or long", () => {
  // @ts-expect-error -- not a type of name.
  factory().offsetName("narrow");
});

test("addons/zone-names types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().offsetName();
});

test("addons/zone-names types, toString and toUTCString", () => {
  expectTypeOf(factory().toString()).toEqualTypeOf<string>();
  expectTypeOf(factory().toUTCString()).toEqualTypeOf<string>();
});

test("addons/zone-names types, a factory without it has no toUTCString", () => {
  // @ts-expect-error -- not installed.
  yuga().toUTCString();
});
