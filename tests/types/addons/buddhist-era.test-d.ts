import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { buddhistEra } from "yugajs/addons/buddhist-era";

const extension: yuga.Addon<undefined, "buddhistEra" | "format" | "locales"> = buddhistEra;

const factory = yuga.with(buddhistEra);

export const formatted: string = factory().format("BB BBBB");
export { extension };

test("addons/buddhist-era types, the factory keeps its type", () => {
  // NOTE: It only adds format tokens, no members.
  expectTypeOf(factory().format).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().add(1, "day")).toEqualTypeOf(factory());
});
