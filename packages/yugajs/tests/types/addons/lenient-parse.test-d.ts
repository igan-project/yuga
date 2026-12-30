import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { lenientParse } from "yugajs/addons/lenient-parse";

const factory = yuga.with(lenientParse);

export const parsed: (yuga.Yuga<"lenientParse"> | yuga.Yuga.Invalid)[] = [
  factory("20240515"),
  factory("2024/05/15"),
];

test("addons/lenient-parse types, a factory with the addon adds no members", () => {
  expectTypeOf(factory("2024/05/15")).toEqualTypeOf<
    yuga.Yuga<"lenientParse"> | yuga.Yuga.Invalid
  >();
  expectTypeOf(factory().valueOf).returns.toEqualTypeOf<number>();
});
