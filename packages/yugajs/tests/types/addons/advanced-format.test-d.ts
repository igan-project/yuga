import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { advancedFormat } from "yugajs/addons/advanced-format";

const extension: yuga.Addon<undefined, "advancedFormat" | "zoneNames" | "format" | "locales"> =
  advancedFormat;

const factory = yuga.with(advancedFormat);

export const formatted: string = factory().format("X x k kk wo gggg GGGG z zzz");
export { extension };

test("addons/advanced-format types, the factory keeps its type", () => {
  // NOTE: It only adds format tokens, no members.
  expectTypeOf(factory().format).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().add(1, "day")).toEqualTypeOf(factory());
});

test("addons/advanced-format types, the instance has the zone names' method it installs", () => {
  expectTypeOf(factory().offsetName).returns.toEqualTypeOf<string>();
});
