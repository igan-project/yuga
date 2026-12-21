import { test } from "vitest";
import { yuga } from "yugajs";
import { preParsePostFormat } from "yugajs/addons/pre-parse-post-format";

yuga.extend(preParsePostFormat);

const locale: yuga.Locale = {
  ...yuga.en,
  name: "en-digits",
  preparse: (input) => input.replaceAll("٠", "0"),
  postformat: (output) => output.replaceAll("0", "٠"),
};

yuga.locale("en-digits", locale);

export const formatted: string = yuga().locale("en-digits").format();

test("addons/pre-parse-post-format types", () => {});
