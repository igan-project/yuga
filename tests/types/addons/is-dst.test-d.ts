import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { isDST } from "yugajs/addons/is-dst";

const factory = yuga.with(isDST);

export const dst: boolean = factory().isDST();

test("addons/is-dst types, a factory with the addon has it", () => {
  expectTypeOf(factory().isDST).returns.toEqualTypeOf<boolean>();
  expectTypeOf(factory().tz("Europe/Paris").isDST).returns.toEqualTypeOf<boolean>();
});

test("addons/is-dst types, a factory without it doesn't", () => {
  // @ts-expect-error -- not installed.
  yuga().isDST();
});
