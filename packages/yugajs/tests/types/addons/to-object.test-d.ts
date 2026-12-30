import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { toObject } from "yugajs/addons/to-object";

const factory = yuga.with(toObject);

const { year, month, day, hour, minute, second, millisecond, microsecond, nanosecond } =
  factory().toObject();

export const parts: number[] = [
  year,
  month,
  day,
  hour,
  minute,
  second,
  millisecond,
  microsecond,
  nanosecond,
];

test("addons/to-object types, a factory with the addon has it", () => {
  expectTypeOf(factory().toObject()).toEqualTypeOf<{
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
    millisecond: number;
    microsecond: number;
    nanosecond: number;
  }>();
  expectTypeOf(factory().add(1, "day").toObject).toBeFunction();
});

test("addons/to-object types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().toObject();
});
