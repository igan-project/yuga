import { test } from "vitest";
import { yuga } from "yugajs";
import { localizedFormat } from "yugajs/addons/localized-format";
import { templateFor } from "yugajs/helpers";

const factory = yuga.with(localizedFormat);

const locale: yuga.Locale = {
  ...yuga.en,
  name: "en-formats",
  formats: { LT: "HH:mm", L: "DD/MM/YYYY" },
};

export const formatted: string = factory().format("LT LTS L LL LLL LLLL l ll lll llll");
export const template: string = templateFor(yuga.en, "LL");
export { locale };

test("addons/localized-format types", () => {});
