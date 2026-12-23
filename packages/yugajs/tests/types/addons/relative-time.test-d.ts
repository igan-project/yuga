import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import {
  relativeTime,
  type RelativeTimeConfig,
  type RelativeTimeFormatter,
  type RelativeTimeStrings,
  type RelativeTimeThreshold,
  type RelativeTimeWrapper,
} from "yugajs/addons/relative-time";
import { locales } from "yugajs/addons/locales";
import { relativeWords, rtfOf, unitWords } from "yugajs/addons/shared";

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
const withLocales = yuga.with(locales);
const locale: yuga.Locale<"relativeTime" | "locales"> = {
  ...withLocales.en,
  name: "en-relative",
  relativeTime: strings,
};

const factory = withLocales.with(relativeTime);
yuga.with([relativeTime, config]);
yuga.with([relativeTime, { numeric: "always" }]);

factory().fromNow({ numeric: "never" });
// @ts-expect-error `numeric` is "auto", "always" or "never"
factory().fromNow({ numeric: "sometimes" });

export const text: string[] = [
  factory().fromNow(),
  factory().fromNow(true),
  factory().from("2024-05-15", true),
  factory().toNow(),
  factory().to(yuga(), false),
  factory().fromNow({ numeric: "always" }),
  factory().from("2024-05-15", { withoutSuffix: true, numeric: "auto" }),
  factory().toNow({}),
  factory().to(yuga(), { numeric: "always" }),
  unitWords("mm", 45, false, "en", true, "always"),
  relativeWords((unit) => factory().diff(undefined, unit), "en", false, config),
];
export const rtf: Intl.RelativeTimeFormat = rtfOf("fr", true);
export { locale };

test("addons/relative-time types, a factory with the addon has its members", () => {
  expectTypeOf(factory().fromNow).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().toNow).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().from).returns.toEqualTypeOf<string>();
  expectTypeOf(factory().to(factory())).toEqualTypeOf<string>();
  expectTypeOf(factory().add(1, "day").fromNow).toBeFunction();
});

test("addons/relative-time types, a locale takes `relativeTime` only with the addon", () => {
  factory().locale("en-relative-types", locale);
  expectTypeOf(locale.relativeTime).toEqualTypeOf<RelativeTimeStrings | undefined>();
  withLocales.locale("en-relative-plain", {
    ...withLocales.en,
    name: "en-relative-plain",
    // @ts-expect-error -- not a field of a locale without the addon.
    relativeTime: strings,
  });
});

test("addons/relative-time types, a factory without it doesn't have its members", () => {
  // @ts-expect-error -- not installed.
  yuga().fromNow();
  // @ts-expect-error -- not installed.
  yuga().toNow();
});

test("addons/relative-time types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(factory().diff).returns.toEqualTypeOf<number>();
});
