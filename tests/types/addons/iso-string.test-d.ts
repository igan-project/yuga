import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { interval } from "yugajs/addons/interval";
import { isoString } from "yugajs/addons/iso-string";

const factory = yuga.with(isoString);

export const strings: string[] = [
  factory().toISOString(),
  factory().toISOString(true),
  factory().add(1, "day").toISOString(),
];

test("addons/iso-string types, a factory with the addon has it", () => {
  expectTypeOf(factory().toISOString()).toEqualTypeOf<string>();
  expectTypeOf(factory().toJSON()).toEqualTypeOf<string | null>();

  const instance = factory();

  if (instance.isValid()) expectTypeOf(instance.toJSON()).toEqualTypeOf<string>();
});

test("addons/iso-string types, keepOffset is a boolean", () => {
  // @ts-expect-error -- not a boolean.
  factory().toISOString("yes");
});

test("addons/iso-string types, an addon that needs it installs it", () => {
  expectTypeOf(yuga.with(interval)().toISOString()).toEqualTypeOf<string>();
});

test("addons/iso-string types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().toISOString();
  // @ts-expect-error -- not installed.
  yuga().toJSON();
  const instance = yuga();

  if (instance.isValid()) {
    // @ts-expect-error -- not installed.
    instance.toJSON();
  }
});
