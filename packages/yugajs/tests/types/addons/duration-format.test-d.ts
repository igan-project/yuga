import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { duration } from "yugajs/addons/duration";
import { durationFormat } from "yugajs/addons/duration-format";

// NOTE: Installs the duration addon too, its types come with this import.
const factory = yuga.with(durationFormat);

const other: yuga.Duration<"durationFormat" | "duration" | "locales"> = factory.duration(
  5,
  "minutes"
);

// NOTE: `Intl.DurationFormat`'s options, every style and the per-unit ones.
const options: Intl.DurationFormatOptions = {
  style: "digital",
  hours: "2-digit",
  minutesDisplay: "always",
  fractionalDigits: 3,
};

export const localized: string[] = [
  other.toLocaleString(),
  other.toLocaleString(undefined, { style: "long" }),
  other.toLocaleString(undefined, { style: "short" }),
  other.toLocaleString(undefined, { style: "narrow" }),
  other.toLocaleString(undefined, { style: "digital", fractionalDigits: 2 }),
  other.toLocaleString(undefined, { hoursDisplay: "always", seconds: "numeric" }),
  other.toLocaleString(undefined, options),
  other.locale("fr").toLocaleString(undefined, { style: "long" }),
  factory.duration({ hours: 1, minutes: 30 }).toLocaleString(),
];

// @ts-expect-error not a style of `Intl.DurationFormat`
other.toLocaleString(undefined, { style: "full" });
// @ts-expect-error the locale is the duration's (`duration.locale("fr")`)
other.toLocaleString("fr");

export const formatted: string[] = [
  other.format(),
  other.format("h:mm", 2),
  other.format("h:mm", { precision: 1, roundingMode: "halfExpand" }),
  ...(
    [
      "ceil",
      "floor",
      "expand",
      "trunc",
      "halfCeil",
      "halfFloor",
      "halfExpand",
      "halfTrunc",
      "halfEven",
    ] as const
  ).map((roundingMode) => other.format("m", { roundingMode })),
];

// @ts-expect-error not a rounding mode of Temporal
other.format("m", { roundingMode: "round" });
declare const computed: number;
const digits: yuga.DurationPrecision = 3;
const settings: yuga.DurationFormatSettings<
  number,
  string,
  "durationFormat" | "duration" | "locales"
> = {
  precision: computed,
};

// NOTE: A `number` is checked when formatting, only a literal has to be 0 to 9.
export const precise: string[] = [
  other.format("h:mm", computed),
  other.format("h:mm", { precision: computed }),
  other.format("h:mm", digits),
  other.format("h:mm", settings),
  other.format(settings),
];

// @ts-expect-error not a precision
export const notDigits: yuga.DurationPrecision = 10;
// @ts-expect-error `Intl.DurationFormat` takes 0 to 9 decimals
other.format("h:mm", 10);
// @ts-expect-error `Intl.DurationFormat` takes 0 to 9 decimals
other.format("h:mm", 1.5);
// @ts-expect-error `Intl.DurationFormat` takes 0 to 9 decimals
other.format("h:mm", 2, { precision: 10 });
// @ts-expect-error `Intl.DurationFormat` takes 0 to 9 decimals
other.format("h:mm", { precision: -1 });
// @ts-expect-error removed, `precision` is decimals only
other.format("m", { precision: 3, useSignificantDigits: true });
// @ts-expect-error removed, `roundingMode: "trunc"` is the default
other.format("m", { trunc: true });

declare const wideTrim: string;
declare const wideTrims: string[];
const words: yuga.DurationTrim[] = ["large", "small", "both", "mid", "final", "all"];

// NOTE: The words, a combination, an array, `false`, and any `string` are a `trim`.
export const trims: string[] = [
  ...words.map((word) => other.format("h:mm", { trim: word })),
  other.format("h:mm", { trim: "large" }),
  other.format("h:mm", { trim: "both" }),
  other.format("h:mm", { trim: "large mid" }),
  other.format("h:mm", { trim: "small,final" }),
  other.format("h:mm", { trim: ["large", "mid"] }),
  other.format("h:mm", { trim: false }),
  other.format("h:mm", { trim: null }),
  other.format("h:mm", { trim: wideTrim }),
  other.format("h:mm", { trim: wideTrims }),
  other.format("h:mm", 1, { trim: "small", stopTrim: "anything" }),
  other.format({ trim: "all" }),
  other.format({ trim: "large mid" }),
];
const trimSettings: yuga.DurationFormatSettings<
  number,
  string,
  "durationFormat" | "duration" | "locales"
> = {
  trim: wideTrim,
};

export const trimmed = other.format("h:mm", trimSettings);

// @ts-expect-error not a word
other.format("h:mm", { trim: "trailing" });
// @ts-expect-error a combination of words only
other.format("h:mm", { trim: "large mdi" });
// @ts-expect-error a combination of words only
other.format("h:mm", { trim: "first mid" });
// @ts-expect-error not a word
other.format("h:mm", { trim: ["large", "mdi"] });

// A factory with the duration addon only has no `toLocaleString` with options, and the options of
// `format` are the moment-duration-format's only with this addon.
const plain = yuga.with(duration);
// @ts-expect-error -- `toLocaleString` with options is this addon's.
plain.duration(1).toLocaleString(undefined, { style: "long" });
// @ts-expect-error -- `precision` is this addon's.
plain.duration(1).format("h", 2);

test("addons/duration-format types", () => {
  expectTypeOf(other.toLocaleString).toBeFunction();
  expectTypeOf(other.toLocaleString(undefined, { style: "long" })).toBeString();
  expectTypeOf(other.format("h:mm", 2)).toBeString();
});

test("addons/duration-format types install the duration addon", () => {
  expectTypeOf(factory.duration).toBeFunction();
  expectTypeOf(factory().add(other)).toEqualTypeOf<
    yuga.Yuga<"durationFormat" | "duration" | "locales">
  >();
});
