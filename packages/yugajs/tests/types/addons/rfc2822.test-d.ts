import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { rfc2822 } from "yugajs/addons/rfc2822";

const factory = yuga.with(rfc2822);

export const parsed: yuga.Yuga<"rfc2822">[] = [
  factory("Wed, 15 May 2024 10:20:30 +0200").or(factory()),
  factory.utc("15 May 2024 10:20 GMT").or(factory()),
];

test("addons/rfc2822 types, a factory with the addon adds no members", () => {
  expectTypeOf(factory("2024-05-15")).toEqualTypeOf<yuga.Yuga<"rfc2822"> | yuga.Yuga.Invalid>();
  expectTypeOf(factory().valueOf).returns.toEqualTypeOf<number>();
});
