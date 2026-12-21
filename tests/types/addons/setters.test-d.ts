import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { setters } from "yugajs/addons/setters";

const factory = yuga.with(setters);

export const moved: yuga.Yuga<"setters">[] = [
  factory().hour(5),
  factory().set("month", 1),
  factory().year(2024).month(1).date(2).minute(3).second(4).millisecond(5),
  factory().day(1).quarter(3),
  factory().utcOffset(-240),
  factory().utcOffset("+05:30", true),
];

export const read: number[] = [factory().hour(), factory().year(), factory().utcOffset()];

test("addons/setters types, a factory with the addon has the setter forms and set", () => {
  expectTypeOf(factory().hour(5)).toEqualTypeOf<yuga.Yuga<"setters">>();
  expectTypeOf(factory().set("day", 1)).toEqualTypeOf<yuga.Yuga<"setters">>();
  expectTypeOf(factory().hour()).toEqualTypeOf<number>();
});

test("addons/setters types, the unit and the value are checked", () => {
  // @ts-expect-error -- not a unit.
  factory().set("fortnight", 1);
  // @ts-expect-error -- a value is required.
  factory().set("day");
  // @ts-expect-error -- not a number.
  factory().hour("5");
});

test("addons/setters types, an addon that needs it installs it", () => {
  expectTypeOf(yuga.with(duration)().hour(5)).toEqualTypeOf<
    yuga.Yuga<"duration" | "locales" | "setters">
  >();
});

test("addons/setters types, a factory without it only reads", () => {
  // @ts-expect-error -- core's `hour` takes no argument.
  yuga().hour(5);
  // @ts-expect-error -- core's `millisecond` takes no argument.
  yuga().millisecond(5);
  // @ts-expect-error -- core's `second` takes no argument.
  yuga().second(5);
  // @ts-expect-error -- core's `minute` takes no argument.
  yuga().minute(5);
  // @ts-expect-error -- core's `day` takes no argument.
  yuga().day(5);
  // @ts-expect-error -- core has no `week`.
  yuga().week(5);
  // @ts-expect-error -- core's `utcOffset` takes no argument.
  yuga().utcOffset(-240);
  // @ts-expect-error -- core's `date` takes no argument.
  yuga().date(5);
  // @ts-expect-error -- core's `month` takes no argument.
  yuga().month(5);
  // @ts-expect-error -- core's `quarter` takes no argument.
  yuga().quarter(5);
  // @ts-expect-error -- core's `year` takes no argument.
  yuga().year(5);
  // @ts-expect-error -- not installed.
  yuga().set("hour", 5);
  expectTypeOf(yuga().hour()).toEqualTypeOf<number>();
});
