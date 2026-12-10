import { test } from "vitest";
import { yuga } from "yugajs";
import { parseFormat } from "yugajs/plugin/parse-format";

yuga.plug(parseFormat);

export const formats: (string | undefined)[] = [
  yuga.parseFormat("Thursday, February 6th, 2014 9:20pm"),
  yuga.parseFormat(1397418578),
  yuga.parseFormat("03/04/2024", { preferredOrder: "DMY" }),
  yuga.parseFormat("03/04/2024", { preferredOrder: "MDY", locale: "en-GB" }),
  yuga.parseFormat("15 janvier 2024", { locale: "fr" }),
  yuga.parseFormat("15 janvier 2024", { locale: yuga.locales["fr"]! }),
];

export const options: yuga.ParseFormatOptions = { preferredOrder: "YMD" };

// @ts-expect-error -- the orders are the 3 of a locale.
yuga.parseFormat("03/04/2024", { preferredOrder: "DYM" });

// @ts-expect-error -- not a string or a number.
yuga.parseFormat(new Date());

test("plugin/parse-format types", () => {});
