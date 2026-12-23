import { test } from "vitest";
import { yuga } from "yugajs";
import { locales } from "yugajs/addons/locales";
import {
  intlNameOf,
  relativeWords,
  rtfOf,
  templateFor,
  unitWords,
  weekYear,
  type RelativeTimeConfig,
  type RelativeTimeNumeric,
} from "yugajs/addons/shared";

// NOTE: The helpers need no addon: their types come from `yugajs/addons/shared` alone.
const config: RelativeTimeConfig = { numeric: "auto" };
const numeric: RelativeTimeNumeric = "never";

export const template: string = templateFor(yuga.with(locales).en, "LT");
export const name: string = intlNameOf("fr");
export const rtf: Intl.RelativeTimeFormat = rtfOf("fr", true);
export const unit: string = unitWords("mm", 5, false, "en", true, numeric);
export const words: string = relativeWords(
  (measure) => (measure === "day" ? 3 : 0),
  "en",
  false,
  config
);
export const year: number = weekYear(yuga(), 1, 4);

// @ts-expect-error a number of units is a number
unitWords("mm", "5", false, "en");
// @ts-expect-error the week starts on a day number
weekYear(yuga(), "monday", 4);

test("helpers types", () => {});
