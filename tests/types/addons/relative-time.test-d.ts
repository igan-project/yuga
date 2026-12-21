import { test } from "vitest";
import { yuga } from "yugajs";
import {
  relativeTime,
  type RelativeTimeConfig,
  type RelativeTimeFormatter,
  type RelativeTimeStrings,
  type RelativeTimeThreshold,
  type RelativeTimeWrapper,
} from "yugajs/addons/relative-time";
import { relativeWords, rtfOf, unitWords } from "yugajs/helpers";

const formatter: RelativeTimeFormatter = (number, withoutSuffix, key, isFuture) =>
  `${number} ${key}${withoutSuffix ? "" : isFuture ? " ahead" : " back"}`;
const wrapper: RelativeTimeWrapper = (text) => `in ${text}`;
const strings: RelativeTimeStrings = {
  future: wrapper,
  past: "%s ago",
  s: "moments",
  m: "a minute",
  mm: formatter,
  h: "an hour",
  hh: "%d hours",
  d: "a day",
  dd: "%d days",
  M: "a month",
  MM: "%d months",
  y: "a year",
  yy: "%d years",
};
const threshold: RelativeTimeThreshold = { l: "s", r: 44, d: "second" };
const config: RelativeTimeConfig = { thresholds: [threshold], rounding: Math.floor };
const locale: yuga.Locale = { ...yuga.en, name: "en-relative", relativeTime: strings };

yuga.extend(relativeTime);
yuga.extend(relativeTime, config);
yuga.extend(relativeTime, { numeric: "always" });

yuga().fromNow({ numeric: "never" });
// @ts-expect-error `numeric` is "auto", "always" or "never"
yuga().fromNow({ numeric: "sometimes" });

export const text: string[] = [
  yuga().fromNow(),
  yuga().fromNow(true),
  yuga().from("2024-05-15", true),
  yuga().toNow(),
  yuga().to(yuga(), false),
  yuga().fromNow({ numeric: "always" }),
  yuga().from("2024-05-15", { withoutSuffix: true, numeric: "auto" }),
  yuga().toNow({}),
  yuga().to(yuga(), { numeric: "always" }),
  unitWords("mm", 45, false, "en", true, "always"),
  relativeWords((unit) => yuga().diff(undefined, unit), "en", false, config),
];
export const rtf: Intl.RelativeTimeFormat = rtfOf("fr", true);
export { locale };

test("addons/relative-time types", () => {});
