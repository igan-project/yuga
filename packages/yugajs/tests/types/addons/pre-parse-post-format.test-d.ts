import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { format } from "yugajs/addons/format";
import { locales } from "yugajs/addons/locales";
import { preParsePostFormat } from "yugajs/addons/pre-parse-post-format";

const factory = yuga.with(format, preParsePostFormat);

const locale: yuga.Locale<"preParsePostFormat" | "locales"> = {
  ...factory.en,
  name: "en-digits",
  preparse: (input) => input.replaceAll("٠", "0"),
  postformat: (output) => output.replaceAll("0", "٠"),
};

factory.define({ locales: { "en-digits": locale } });

export const formatted: string = factory().locale("en-digits").format();

test("addons/pre-parse-post-format types, a factory with the addon takes the hooks in a locale", () => {
  expectTypeOf(locale.preparse).toEqualTypeOf<((input: string) => string) | undefined>();
  expectTypeOf(locale.postformat).toEqualTypeOf<((output: string) => string) | undefined>();
});

test("addons/pre-parse-post-format types, a factory without it rejects the hooks", () => {
  yuga.with(locales).define({
    locales: {
      "en-digits-plain": {
        ...factory.en,
        name: "en-digits-plain",
        // @ts-expect-error -- not a field of a locale without the addon.
        preparse: (input: string) => input,
      },
    },
  });
});
