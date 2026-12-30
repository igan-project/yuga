import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { inputs } from "yugajs/addons/inputs";
import { isLeapYear } from "yugajs/addons/is-leap-year";

const factory = yuga.with(inputs);

const array: yuga.Inputs<"inputs" | "setters"> = [2024, 4, 15];
const bigInt: yuga.Inputs<"inputs" | "setters"> = 1715768400000n;
const values: yuga.UnitValues = { year: 2024, M: 4, day: 15, hours: 10 };
const object: yuga.Inputs<"inputs" | "setters"> = values;
const date: yuga.Inputs<"inputs" | "setters"> = Temporal.PlainDate.from("2024-05-15");
const dateTime: yuga.Inputs<"inputs" | "setters"> = Temporal.PlainDateTime.from("2024-05-15T10:20");

export const days: (yuga.Yuga<"inputs" | "setters"> | yuga.Yuga.Invalid)[] = [
  factory([2024, 4, 15, 10, 20]),
  factory.utc(array),
  factory(bigInt),
  factory.unix(1715768400n),
  factory(object),
  factory.utc({ year: 2024 }),
  factory().set({ hour: 9, minute: 0 }),
  factory().set("hour", 9),
  factory().add({ days: 1, hours: 2 }),
  factory().add(1, "day"),
  factory().subtract({ weeks: 1 }),
  factory(date),
  factory(dateTime),
  factory.tz(date, "Asia/Tokyo"),
];
export const epoch: number = factory.$.fromWall([2024, 4, 15, 0, 0, 0, 0], "Asia/Tokyo");

test("addons/inputs types", () => {
  // The input kinds and set / add by object follow the factory: plain core has neither.
  // @ts-expect-error arrays are an input of the inputs addon
  yuga([2024, 1, 1]);
  // @ts-expect-error a BigInt is an input of the inputs addon
  yuga(1715768400000n);
  // @ts-expect-error objects are an input of the inputs addon
  yuga({ year: 2024 });
  // @ts-expect-error plain dates are an input of the inputs addon
  yuga(Temporal.PlainDate.from("2024-05-15"));
  // @ts-expect-error `utc` and `tz` take the same inputs
  yuga.utc([2024, 1, 1]);
  // @ts-expect-error `set` by object is an input of the inputs addon
  yuga().set({ hour: 1 });
  // @ts-expect-error `add` by object is an input of the inputs addon
  yuga().add({ days: 1 });
  // @ts-expect-error comparisons take the inputs too
  yuga.with(bounds)().isBefore([2024, 1, 1]);
  factory([2024, 1, 1]);
  yuga.with(inputs, bounds)().isBefore([2024, 1, 1]);
  factory().set({ hour: 1 });
  factory().add({ days: 1 });
  factory().subtract({ days: 1 });

  // An installed addon's methods are on what the instance methods return, whatever the chain.
  expectTypeOf(yuga.with(inputs, bounds)().startOf("day").add({ days: 1 })).toEqualTypeOf<
    yuga.Yuga<"inputs" | "setters" | "bounds">
  >();
  expectTypeOf(factory().add(1, "day").set({ hour: 1 }).tz("UTC")).toEqualTypeOf<
    yuga.Yuga<"inputs" | "setters">
  >();
  // @ts-expect-error the factory's instances are not the plain ones: no `set` by object
  yuga.with(bounds)().startOf("day").set({ hour: 1 });
  // The addons of the parent factory stay in the child.
  const child = factory.with(isLeapYear);
  child().add({ days: 1 });
  expectTypeOf(child).toEqualTypeOf<yuga.Factory<"inputs" | "setters" | "isLeapYear">>();
  expectTypeOf(child().isLeapYear).toBeFunction();
});

test("addons/inputs types, add and subtract take a bigint as core does (#492)", () => {
  expectTypeOf(factory().add(1n, "day")).toEqualTypeOf(factory());
  expectTypeOf(factory().subtract(1n, "day")).toEqualTypeOf(factory());
  expectTypeOf(factory().add({ days: 1 })).toEqualTypeOf(factory());
  // @ts-expect-error -- A string isn't a value.
  factory().add("1", "day");
});

test("addons/inputs types, what is read may not be a date, a plain date is one", () => {
  expectTypeOf(factory([2024, 4, 15])).toEqualTypeOf<
    yuga.Yuga<"inputs" | "setters"> | yuga.Yuga.Invalid
  >();
  expectTypeOf(factory(Temporal.PlainDate.from("2024-05-15"))).toEqualTypeOf(factory());
  // Amounts written in the code keep the date valid, ones in a variable may not.
  expectTypeOf(factory().add({ days: 1 })).toEqualTypeOf(factory());
  // @ts-expect-error: it may be invalid
  factory().add({ days: Math.random() }).add(1, "day");
});

test("addons/inputs types, keys from a `string` variable may be no unit", () => {
  const amounts: Record<string, number> = { days: 1 };

  expectTypeOf(factory().add(amounts)).toEqualTypeOf(factory([2024]));
  expectTypeOf(factory().subtract(amounts)).toEqualTypeOf(factory([2024]));
});
