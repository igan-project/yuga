import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { toObject } from "yugajs/addons/to-object";

const factory = yuga.with(toObject);

const { years, months, date, hours, minutes, seconds, milliseconds } = factory().toObject();

export const parts: number[] = [years, months, date, hours, minutes, seconds, milliseconds];

test("addons/to-object types, a factory with the addon has it", () => {
  expectTypeOf(factory().toObject()).toEqualTypeOf<{
    years: number;
    months: number;
    date: number;
    hours: number;
    minutes: number;
    seconds: number;
    milliseconds: number;
  }>();
  expectTypeOf(factory().startOf("day").toObject).toBeFunction();
});

test("addons/to-object types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().toObject();
});
