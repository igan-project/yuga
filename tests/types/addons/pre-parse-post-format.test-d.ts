import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { preParsePostFormat } from "yugajs/addons/pre-parse-post-format";

const factory = yuga.with(preParsePostFormat);

const locale: yuga.Locale<"preParsePostFormat"> = {
  ...yuga.en,
  name: "en-digits",
  preparse: (input) => input.replaceAll("٠", "0"),
  postformat: (output) => output.replaceAll("0", "٠"),
};

factory.locale("en-digits", locale);

export const formatted: string = factory().locale("en-digits").format();

test("addons/pre-parse-post-format types, a factory with the addon takes the hooks in a locale", () => {
  expectTypeOf(locale.preparse).toEqualTypeOf<((input: string) => string) | undefined>();
  expectTypeOf(locale.postformat).toEqualTypeOf<((output: string) => string) | undefined>();
});

test("addons/pre-parse-post-format types, a factory without it rejects the hooks", () => {
  yuga.locale("en-digits-plain", {
    ...yuga.en,
    name: "en-digits-plain",
    // @ts-expect-error -- not a field of a locale without the addon.
    preparse: (input: string) => input,
  });
});
