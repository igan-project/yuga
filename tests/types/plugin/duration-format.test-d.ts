import { test } from "vitest";
import { yuga } from "yugajs";
import { durationFormat } from "yugajs/plugin/duration-format";

// NOTE: Installs the duration plugin too, its types come with this import.
yuga.plug(durationFormat);

const other: yuga.Duration = yuga.duration(5, "minutes");

// NOTE: `Intl.DurationFormat`'s options, every style and the per-unit ones.
const options: Intl.DurationFormatOptions = {
  style: "digital",
  hours: "2-digit",
  minutesDisplay: "always",
  fractionalDigits: 3,
};

export const localized: string[] = [
  other.toLocaleString(),
  other.toLocaleString({ style: "long" }),
  other.toLocaleString({ style: "short" }),
  other.toLocaleString({ style: "narrow" }),
  other.toLocaleString({ style: "digital", fractionalDigits: 2 }),
  other.toLocaleString({ hoursDisplay: "always", seconds: "numeric" }),
  other.toLocaleString(options),
  other.locale("fr").toLocaleString({ style: "long" }),
  yuga.duration({ hours: 1, minutes: 30 }).toLocaleString(),
];

// @ts-expect-error not a style of `Intl.DurationFormat`
other.toLocaleString({ style: "full" });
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
const settings: yuga.DurationFormatSettings = { precision: computed };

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

test("plugin/duration-format types", () => {});
