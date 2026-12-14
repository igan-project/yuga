// cspell:ignore hrs mins msec msecs secs dys wks
import { yuga } from "@/index.js";
import { durationFormat } from "@/plugin/duration-format/index.js";
import { test } from "@fast-check/vitest";
import fc from "fast-check";
import moment from "moment";
// @ts-expect-error -- Vite's `?raw` text import has no types here.
import momentDurationFormat from "moment-duration-format/lib/moment-duration-format.js?raw";
import { describe, expect, it } from "vitest";
import { examples } from "./duration-format-examples.js";

yuga.plug(durationFormat);

// NOTE: moment-duration-format is a script that `require`s Moment.js (and sets up a global when it
// can't). It's run here with the Moment.js the tests import, as `round.test.ts` does with
// moment-round (in a browser the `moment` Vite serves is the ESM build).
const setup = <{ momentDurationFormatSetup?: (instance: typeof moment) => void }>(
  (<unknown>globalThis)
);

new Function("require", <string>momentDurationFormat)(() => moment);
setup.momentDurationFormatSetup!(moment);
delete setup.momentDurationFormatSetup;

type Value = number | string | Record<string, number>;
type Args = unknown[];

interface Formattable {
  format(...args: unknown[]): string;
}

/**
 * The same duration and arguments in moment-duration-format (the oracle) and in yuga.
 */
const both = (
  value: Value,
  unit: string | undefined,
  args: Args
): { expected: string; actual: string } => {
  // NOTE: Plain objects (the arbitraries' have no prototype, the oracle calls `hasOwnProperty`).
  const plain = (): unknown[] =>
    args.map((argument) => (argument && typeof argument === "object" ? { ...argument } : argument));
  const oracle = <Formattable>(<unknown>moment.duration(<never>value, <never>unit));

  return {
    expected: oracle.format(...plain()),
    actual: (<Formattable>(<unknown>yuga.duration(<never>value, <never>unit))).format(...plain()),
  };
};

const hour = 36e5;

/**
 * A text without the sign of a zero (`"-0.0"`): moment-duration-format writes it for a negative
 * duration under the last decimal, yuga looks at the value that is printed.
 */
const unsigned = (text: string): string => text.replaceAll(/-(0+(?:\.0+)?)(?![\d.])/g, "$1");
const day = 864e5;

/**
 * A duration with no days to carry when the decimals matter. moment-duration-format keeps the days
 * it subtracts apart from the milliseconds and sums them back as floating point numbers (a day and
 * 52.25085 minutes has 52.250849999999957 minutes), so a decimal that ends in a 5 rounds down
 * there, and up in yuga (`Intl` rounds the decimal number). That is its rounding error, not a
 * different rule.
 */
const calm = (ms: number, template: string | undefined, digits?: number, options?: Args[number]) =>
  (digits ?? 0) > 0 ||
  (<{ useSignificantDigits?: boolean } | undefined>options)?.useSignificantDigits
    ? /[dDwW]/.test(template?.replaceAll(/\[.*?]/g, "") ?? "d")
      ? ms % day
      : ms
    : ms;

/**
 * The length of the smallest unit a template writes in milliseconds (a duration that is a multiple
 * of it has nothing to round), the default template's choice by the size of the duration without
 * one.
 */
const exact = (ms: number, template: string | undefined): number => {
  const letters = template?.replaceAll(/\[.*?]/g, "").match(/[wWdDhHmsS]/g);
  const lengths: Record<string, number> = { w: 7 * day, d: day, h: hour, m: 6e4, s: 1e3, S: 1 };
  const length = letters
    ? Math.min(
        ...letters.map((letter) => lengths["sS".includes(letter) ? letter : letter.toLowerCase()]!)
      )
    : Math.abs(ms) < 1000
      ? 1
      : Math.abs(ms) < day
        ? 1e3
        : hour;

  return Math.round(ms / length) * length;
};

// NOTE: These trims keep the last unit whatever it rounds to. The others look at the value the
// last unit prints, moment-duration-format looks at its floor (`duration(50, "minutes")` in
// `"h [h]"` with `trim: "final"` is `""` there, `"1 h"` here), so they're only tested with a
// duration that has nothing to round (`exact`).
const keepsLast = new Set([undefined, null, false, true, "large", "mid", "large mid", "large,mid"]);

/**
 * The settings with a trim that keeps the last unit (`largest`, `maxValue` and significant digits
 * trim all by default).
 */
const keeping = (options: Record<string, unknown>): Record<string, unknown> => {
  const result = { ...options };

  if (
    !keepsLast.has(<string>(Array.isArray(result["trim"]) ? result["trim"].join() : result["trim"]))
  )
    delete result["trim"];

  if (
    result["trim"] == null &&
    (result["largest"] || result["maxValue"] || result["useSignificantDigits"])
  )
    result["trim"] = "large";

  return result;
};

/**
 * The precision without a negative one when the template has milliseconds: moment-duration-format
 * doesn't carry them (`1.9996` seconds in `"s.SSS"` is `"1.1,000"` there, `"2.000"` here).
 */
const withoutCarry = (
  options: Record<string, unknown>,
  template: string | undefined
): Record<string, unknown> => {
  const result = { ...options };

  // NOTE: Digits that round the milliseconds up to a second (55000 in 1 digit is 60000) carry in yuga.
  if (/S/.test(template?.replaceAll(/\[.*?]/g, "") ?? "")) delete result["useSignificantDigits"];

  // NOTE: With more than one unit, moment-duration-format rounds every unit to the digits (a day is
  // `"0.11"` in `"w D"` with 1 digit, `"0.000000000030.00000001"` for a millisecond in `"y d"`),
  // yuga rounds the total once and only the last unit has a fraction (`"1"`, `"00.00000001"`).
  const letters = new Set(template?.replaceAll(/\[.*?]/g, "").match(/[yYMwWdDhHmsS]/g));

  if (letters.size > 1) delete result["useSignificantDigits"];

  return result;
};

const carrying = (digits: number | undefined, template: string | undefined): number | undefined =>
  digits !== undefined && digits < 0 && /S/.test(template?.replaceAll(/\[.*?]/g, "") ?? "")
    ? 0
    : digits;

describe("duration format (moment-duration-format's templates)", () => {
  describe("against moment-duration-format", () => {
    // NOTE: Where yuga is not the same, and what it writes: a year and a month have yuga's lengths
    // (365 and 365 / 12 days, moment's are 365.2425 and 30.436875), and `_` is `Intl`'s short name
    // ("min") rather than moment-duration-format's ("mins").
    const differences = new Map([
      ['[[100,"weeks"],[]]', "1 year, 11 months"],
      ['[[2,"minutes"],["m _"]]', "2 min"],
      ['[[15,"seconds"],["ssss sss ss s"]]', "0015 0015 0015 0015"],
      ['[[7322,"seconds"],["_ h, _ m, _ s",{"useLeftUnits":true}]]', "hr 2, min 2, sec 2"],
    ]);

    // NOTE: The README's own output is not compared, a few examples in it are old (a missing comma, a
    // stray bracket, a separator of another locale), moment-duration-format is the oracle.
    it.each(examples)("Should format %j with %j", (duration, args) => {
      const { expected, actual } = both(<Value>duration[0], duration[1], args);

      expect(actual).toBe(differences.get(JSON.stringify([duration, args])) ?? expected);
    });
  });

  describe("random durations and templates", () => {
    const unitTokens = ["y", "M", "w", "d", "h", "m", "s", "S"] as const;
    const token = fc.tuple(
      fc.constantFrom(...unitTokens, "Y", "W", "D", "H"),
      fc.integer({ min: 1, max: 3 }),
      fc.boolean()
    );
    const separator = fc.constantFrom(
      "",
      " ",
      ", ",
      ":",
      ".",
      "-",
      " [hrs]",
      " [hr]",
      " [hours]",
      " [mins]",
      " [min]",
      " [seconds]",
      " [secs]",
      " [days]",
      " [dys]",
      " [weeks]",
      " [wk]",
      " __",
      " [a]",
      "[x]"
    );
    const template = fc
      .array(fc.tuple(token, separator), { minLength: 1, maxLength: 5 })
      .map((parts) =>
        parts
          .map(
            ([[letter, length, star], text]) => `${star ? "*" : ""}${letter.repeat(length)}${text}`
          )
          .join("")
      )
      // NOTE: moment-duration-format groups a padded number (`"0,015"` for 15 in `ssss`), yuga
      // doesn't (see `differences`), so tokens stay under four characters.
      .filter((value) => !/[Yy]{4}|M{4}|[Ww]{4}|[Dd]{4}|[Hh]{4}|m{4}|s{4}|S{4}/.test(value));
    const trims = fc.constantFrom(
      null,
      false,
      true,
      "large",
      "small",
      "both",
      "mid",
      "final",
      "all",
      "large mid",
      "small final",
      ["large", "mid"]
    );
    const settings = fc.record(
      {
        trim: trims,
        largest: fc.integer({ min: 1, max: 4 }),
        minValue: fc.constantFrom(0.5, 1, 2, 10, 60),
        maxValue: fc.constantFrom(1, 2, 5, 10, 100),
        useGrouping: fc.boolean(),
        usePlural: fc.boolean(),
        useLeftUnits: fc.boolean(),
        useSignificantDigits: fc.boolean(),
        forceLength: fc.boolean(),
        stopTrim: fc.constantFrom("h", "m s", "d", "w", ["h", "m"]),
      },
      { requiredKeys: [] }
    );
    const precision = fc.integer({ min: -2, max: 4 });
    // NOTE: Yuga's months and years are other lengths, durations with them stay under a month.
    const short = fc.double({ min: -2 * day, max: 25 * day, noNaN: true }).map(Math.round);
    // NOTE: Yuga's year and month are other lengths, so a template where one is the smallest unit
    // has other decimals (21.8 days are 0.717 months of 365 / 12 days, 0.716 of 30.436875).
    const shortTemplate = template.filter((value) =>
      /[wWdDhHmsS]/.test(value.replaceAll(/\[.*?]/g, ""))
    );
    const long = fc.oneof(
      fc.integer({ min: -400 * day, max: 400 * day }),
      fc.integer({ min: 0, max: 36 * hour }),
      fc.integer({ min: 0, max: 5000 }),
      fc.constantFrom(0, 59_999, 59_500, 3_599_500, 86_399_500, 1, -1)
    );

    const digitsOf = fc.option(precision, { nil: undefined });
    const noMonths = template.filter((value) => !/[yYM]/.test(value.replaceAll(/\[.*?]/g, "")));

    // NOTE: Durations with something to round (milliseconds, a fraction of a unit) and trims that
    // keep the last unit, then durations that are a multiple of the smallest unit (`exact`, nothing
    // to round) with every trim.
    test.prop([short, fc.option(shortTemplate, { nil: undefined }), digitsOf, settings], {
      numRuns: 1500,
    })(
      "Should format a short duration the same as moment-duration-format",
      (ms, tpl, digits, options) => {
        // NOTE: A negative duration that rounds to zero has its sign where the oracle puts it only
        // by luck (`"-0.0-0"` and `"0.0--0"`), the exact tests below have negative decimals.
        fc.pre(!(ms < 0 && (digits ?? 0) > 0));

        const { expected, actual } = both(calm(ms, tpl, digits, options), undefined, [
          tpl,
          carrying(digits, tpl),
          keeping(withoutCarry(options, tpl)),
        ]);

        expect(unsigned(actual)).toBe(unsigned(expected));
      }
    );

    test.prop([short, fc.option(shortTemplate, { nil: undefined }), digitsOf, settings], {
      numRuns: 1500,
    })(
      "Should format a short duration without rounding the same, with every trim",
      (ms, tpl, digits, options) => {
        const { expected, actual } = both(exact(ms, tpl), undefined, [
          tpl,
          digits === undefined ? undefined : Math.max(digits, 0),
          withoutCarry(options, tpl),
        ]);

        expect(unsigned(actual)).toBe(unsigned(expected));
      }
    );

    test.prop([long, noMonths, digitsOf, settings], { numRuns: 1500 })(
      "Should format a long duration without years and months the same",
      (ms, tpl, digits, options) => {
        fc.pre(!(ms < 0 && (digits ?? 0) > 0));

        const { expected, actual } = both(calm(ms, tpl, digits, options), undefined, [
          tpl,
          carrying(digits, tpl),
          keeping(withoutCarry(options, tpl)),
        ]);

        expect(unsigned(actual)).toBe(unsigned(expected));
      }
    );

    test.prop([long, noMonths, digitsOf, settings], { numRuns: 1500 })(
      "Should format a long duration without rounding the same, with every trim",
      (ms, tpl, digits, options) => {
        const { expected, actual } = both(exact(ms, tpl), undefined, [
          tpl,
          digits === undefined ? undefined : Math.max(digits, 0),
          withoutCarry(options, tpl),
        ]);

        expect(unsigned(actual)).toBe(unsigned(expected));
      }
    );

    test.prop(
      [
        fc.integer({ min: 0, max: 99 * 3600 }).map((seconds) => seconds * 1000),
        fc.constantFrom("_HMS_", "_HM_", "_MS_", "*_MS_ __", "d __ _HMS_"),
        settings,
      ],
      { numRuns: 300 }
    )("Should write the time templates the same", (ms, tpl, options) => {
      const { expected, actual } = both(ms, undefined, [tpl, undefined, options]);

      expect(unsigned(actual)).toBe(unsigned(expected));
    });

    // NOTE: Not with days: moment subtracts them from its own days and then sums floating point
    // numbers (a day and 26.7664 minutes has 26.766399999999976 of them, which `trunc` cuts to
    // 26.7663), yuga's remainder is exact. And no decimals: moment floors a float for them
    // (4.35 hours with 2 decimals is `"4.34"` there), see the exact tests below.
    const timeOnly = template.filter((value) => !/[yYMwWdD]/.test(value.replaceAll(/\[.*?]/g, "")));

    test.prop(
      [
        fc.integer({ min: -day + 1, max: day - 1 }),
        timeOnly,
        fc.option(fc.integer({ min: -2, max: 0 }), { nil: undefined }),
        settings,
      ],
      { numRuns: 800 }
    )("Should truncate the same", (ms, tpl, digits, options) => {
      const { expected, actual } = both(ms, undefined, [
        tpl,
        carrying(digits, tpl),
        { ...keeping(withoutCarry(options, tpl)), trunc: true },
      ]);

      expect(unsigned(actual)).toBe(unsigned(expected));
    });

    test.prop(
      [fc.oneof(short, fc.constantFrom(Number.NaN, 0, 1, 1e3, 6e4, hour, day, 7 * day)), settings],
      { numRuns: 600 }
    )("Should write the default template the same", (ms, options) => {
      // NOTE: A day or more has the last unit trimmed (`"both"`) by the template, so it's in hours.
      const whole = Math.abs(ms) >= day ? Math.round(ms / hour) * hour : ms;
      const { expected, actual } = both(calm(whole, undefined, 0, options), undefined, [
        keeping(options),
      ]);

      expect(unsigned(actual)).toBe(unsigned(expected));
    });

    test.prop([short, settings], { numRuns: 600 })(
      "Should write the default template without rounding the same, with every trim",
      (ms, options) => {
        const { expected, actual } = both(exact(ms, undefined), undefined, [options]);

        expect(unsigned(actual)).toBe(unsigned(expected));
      }
    );
  });

  describe("truncation and rounding of decimals", () => {
    // NOTE: Exact: the whole and decimal digits of `ms / length` by integer division, cut (or
    // rounded half up) at the decimals.
    const lengths = [1e3, 6e4, hour, day] as const;
    const names = ["s", "m", "h", "d"] as const;

    test.prop(
      [
        fc.integer({ min: 0, max: 1e10 }),
        fc.integer({ min: 0, max: 3 }),
        fc.integer({ min: 1, max: 5 }),
        fc.boolean(),
      ],
      { numRuns: 1000 }
    )("Should cut and round the decimals exactly", (ms, which, places, trunc) => {
      const length = BigInt(lengths[which]!);
      const scale = 10n ** BigInt(places);
      const scaled = (BigInt(ms) * scale * 2n) / length;
      // NOTE: Twice the scaled value, so the half is an integer: the digit after the cut is odd.
      const cut = scaled / 2n;
      const value = trunc ? cut : (scaled + 1n) / 2n;
      const text = `${value / scale}.${String(value % scale).padStart(places, "0")}`;

      expect(yuga.duration(ms).format(names[which], places, { trunc, useGrouping: false })).toBe(
        text
      );
    });

    it("Should cut the decimals of a float exactly", () => {
      expect(yuga.duration(4.35, "hours").format("h", 2, { trunc: true })).toBe("4.35");
      expect(yuga.duration(1001).format("s [s]", 3, { trunc: true })).toBe("1.001 s");
      expect(yuga.duration(1999).format("s [s]", 3, { trunc: true })).toBe("1.999 s");
    });
  });
});
