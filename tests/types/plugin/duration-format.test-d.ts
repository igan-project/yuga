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

test("plugin/duration-format types", () => {});
