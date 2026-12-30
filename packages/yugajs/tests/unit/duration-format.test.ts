import { yuga as olderCore } from "@/index.js";
import { durationFormat as olderDurationFormat } from "@/addons/duration-format/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { locales as localesAddon } from "@/addons/locales/index.js";
// cspell:ignore heure mylocale hanidec mymr tibt
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { build } from "@/addons/duration-format/build.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { duration } from "@/addons/duration/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { durationInput } from "./arbitraries.js";
import arabic from "@/locale/duration/ar.js";
import { checkRatio } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

// NOTE: Installs the duration addon too.
const yuga = valid(core.with(localesAddon, durationFormat));

type Input = string | number | Record<string, number>;

/**
 * Whether to report how often the generators reach their edge cases (`FC_STATS=1`, opt-in).
 */
const stats = !!(<{ process?: { env: Record<string, string> } }>globalThis).process?.env[
  "FC_STATS"
];

/**
 * The size of each clock unit in the next one, past it a part overflows.
 */
const limits: Record<string, number> = {
  milliseconds: 1000,
  seconds: 60,
  minutes: 60,
  hours: 24,
};

/**
 * The balanced parts of a number of milliseconds, from the getters (the fraction of a millisecond
 * in microseconds and nanoseconds).
 */
const balanced = (ms: number) => {
  const one = yuga.duration(ms);

  return {
    years: one.years,
    months: one.months,
    days: one.days,
    hours: one.hours,
    minutes: one.minutes,
    seconds: one.seconds,
    milliseconds: one.milliseconds,
    microseconds: one.microseconds,
    nanoseconds: one.nanoseconds,
  };
};

describe("duration-format addon", () => {
  it("Should install the duration addon, and format in every factory that has it", () => {
    expect(yuga.isDuration(yuga.duration(1))).toBe(true);
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");

    const other = valid(core.with(duration, durationFormat));

    expect(other.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
  });
});

describe("format without a template, below a millisecond", () => {
  it("counts in milliseconds, as moment-duration-format does", () => {
    expect(yuga.duration(0.5).format()).toBe("0 milliseconds");
    expect(yuga.duration(0.5).format({ precision: 1 })).toBe("0.5 milliseconds");
    expect(yuga.duration(-0.5).format({ precision: 1 })).toBe("-0.5 milliseconds");
    expect(yuga.duration(1500.5).format({ precision: 1 })).toBe(
      yuga.duration(1500.5).format("*_MS_", { precision: 1 })
    );
  });
});

describe("duration toLocaleString (against Intl.DurationFormat)", () => {
  const styles = ["long", "short", "narrow", "digital"] as const;

  /**
   * What `Intl.DurationFormat` writes for an input, its parts built here rather than by
   * `toTemporal`: an object's as given, a string's through Temporal, a number's balanced. Parts
   * `Intl` rejects (different signs) are balanced from the total.
   */
  const expected = (input: Input, locale: string, style: (typeof styles)[number]) => {
    const format = new Intl.DurationFormat(locale, { style });

    try {
      return format.format(
        typeof input === "number"
          ? balanced(input)
          : typeof input === "string"
            ? Temporal.Duration.from(input)
            : // NOTE: `Intl` needs a part, an empty object is a zero duration.
              { nanoseconds: 0, ...input }
      );
    } catch {
      return format.format(balanced(yuga.duration(input).asMilliseconds()));
    }
  };

  test.prop(
    [durationInput, fc.constantFrom("ko", "nl", "th", "el", "bg"), fc.constantFrom(...styles)],
    { numRuns: 400 }
  )("Should match Intl.DurationFormat for any duration", async (input, locale, style) => {
    // NOTE: The factory's locale, `duration.locale(name)` balances an object's parts again.
    const one = yuga.locale(locale).duration(input);

    const result = expected(input, locale, style);

    expect(one.localeName).toBe(locale);

    expect(one.toLocaleString(undefined, { style })).toBe(result);
  });

  it("Should carry the sub-millisecond parts", () => {
    for (const ms of [
      8_572_678.37, 7999.9999999, 59_999.9999996, 999.9999996, 86_399_999.9999996, -4999.9999999,
      1.001, 0.29, 4.35, 59_999.999, 12.345678,
    ]) {
      for (const style of <const>["long", "short", "narrow", "digital"]) {
        expect(yuga.duration(ms).toLocaleString(undefined, { style })).toBe(
          new Intl.DurationFormat("en", { style }).format(yuga.duration(ms).toTemporal()!)
        );
      }
    }

    expect(yuga.duration(8_572_678.37).toLocaleString(undefined, { style: "long" })).toBe(
      "2 hours, 22 minutes, 52 seconds, 678 milliseconds, 370 microseconds"
    );
  });

  it("Should write the documented examples", () => {
    expect(
      yuga.duration({ hours: 1, minutes: 30 }).toLocaleString(undefined, { style: "long" })
    ).toBe("1 hour, 30 minutes");
    expect(yuga.duration(5_400_000).toLocaleString(undefined, { style: "digital" })).toBe(
      "1:30:00"
    );
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
    expect(
      yuga.duration(90, "minutes").locale("fr").toLocaleString(undefined, { style: "long" })
    ).toBe("1 heure et 30 minutes");
  });

  it("Should pass the options to Intl", () => {
    const one = yuga.duration({ hours: 1, seconds: 1, milliseconds: 500 });
    const options = <const>{
      style: "long",
      hoursDisplay: "always",
      minutes: "numeric",
    };

    expect(one.toLocaleString(undefined, { style: "digital", fractionalDigits: 2 })).toBe(
      "1:00:01.50"
    );
    expect(one.toLocaleString(undefined, options)).toBe(
      new Intl.DurationFormat("en", options).format({
        hours: 1,
        seconds: 1,
        milliseconds: 500,
      })
    );
    expect(one.toLocaleString(undefined, { style: <never>"bogus" })).toBe(one.toLocaleString());
  });

  it("Should write a negative duration with one sign", () => {
    expect(yuga.duration(-5_400_000).toLocaleString(undefined, { style: "long" })).toBe(
      "-1 hour, 30 minutes"
    );
    expect(yuga.duration(-5_400_000).toLocaleString(undefined, { style: "digital" })).toBe(
      "-1:30:00"
    );
    expect(yuga.duration("-PT1H30M").toLocaleString()).toBe("-1 hr, 30 min");
  });

  it("Should write a zero duration the same as Intl", () => {
    expect(yuga.duration(0).toLocaleString()).toBe("");
    expect(yuga.duration({}).toLocaleString(undefined, { style: "long" })).toBe("");
    expect(yuga.duration(0).toLocaleString(undefined, { style: "digital" })).toBe("0:00:00");
    expect(yuga.duration(0).toLocaleString(undefined, { secondsDisplay: "always" })).toBe("0 sec");
  });

  it("Should write fractions of the time parts in the smaller parts", () => {
    expect(yuga.duration(1.5).toLocaleString()).toBe("1 ms, 500 μs");
    expect(yuga.duration({ hours: 1.5 }).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration("PT0.5S").toLocaleString(undefined, { style: "long" })).toBe(
      "500 milliseconds"
    );
  });

  it("Should balance the parts Temporal can't hold from the milliseconds", () => {
    const long = <const>{ style: "long" };

    // NOTE: `toTemporal` is null for these.
    expect(yuga.duration({ days: 1.5 }).toTemporal()).toBeNull();
    expect(yuga.duration({ days: 1.5 }).toLocaleString(undefined, long)).toBe("1 day, 12 hours");
    expect(yuga.duration("P1.5D").toLocaleString(undefined, long)).toBe("1 day, 12 hours");
    expect(yuga.duration({ weeks: 1.5 }).toLocaleString(undefined, long)).toBe("10 days, 12 hours");
    expect(yuga.duration({ hours: 1, minutes: -30 }).toLocaleString(undefined, long)).toBe(
      "30 minutes"
    );
    expect(yuga.duration({ hours: -1, minutes: 30 }).toLocaleString(undefined, long)).toBe(
      "-30 minutes"
    );
    expect(yuga.duration({ months: 1.5 }).toLocaleString(undefined, long)).toBe(
      new Intl.DurationFormat("en", long).format({
        months: 1,
        days: 15,
        hours: 5,
      })
    );
  });

  it("Should be the locale's invalidDate for a duration out of range", () => {
    yuga.define({
      locales: { "nope-range": { ...yuga.en, name: "nope-range", invalidDate: "Nope" } },
    });

    for (const one of [
      yuga.duration(Infinity),
      yuga.duration(-Infinity),
      yuga.duration(2 ** 32 * 365 * 864e5),
      yuga.duration({ hours: 1e20 }),
      yuga.duration({ days: Infinity }),
    ]) {
      expect(one.toLocaleString()).toBe("Invalid Date");
      expect(one.locale("nope-range").toLocaleString(undefined, { style: "digital" })).toBe("Nope");
    }
  });

  it("Should read string parts as numbers", () => {
    const one = yuga.duration(<never>{ hours: "1", minutes: "30" });

    expect(one.toLocaleString(undefined, { style: "long" })).toBe("1 hour, 30 minutes");
    expect(one.toTemporal()!.toString()).toBe("PT1H30M");
    expect(
      yuga
        .duration(<never>{ hours: "1" })
        .toTemporal()!
        .toString()
    ).toBe("PT1H");
  });

  it("Should keep the sub-millisecond parts of a Temporal.Duration as milliseconds", () => {
    const one = yuga.duration(Temporal.Duration.from({ microseconds: 1500 }));

    expect(one.toLocaleString()).toBe("1 ms, 500 μs");
  });

  it("Should keep the weeks of an object, a number has none", () => {
    expect(yuga.duration({ weeks: 2, days: 3 }).toLocaleString(undefined, { style: "long" })).toBe(
      "2 weeks, 3 days"
    );
    expect(yuga.duration("P2W").toLocaleString(undefined, { style: "long" })).toBe("2 weeks");
    expect(yuga.duration(14, "days").toLocaleString(undefined, { style: "long" })).toBe("14 days");
    expect(yuga.duration({ minutes: 90 }).toLocaleString()).toBe("90 min");
  });

  it("Should be the locale's invalidDate for an invalid duration", () => {
    expect(yuga.duration("nonsense").toLocaleString()).toBe("Invalid Date");
    expect(yuga.duration(1, <never>"fortnight").toLocaleString()).toBe("Invalid Date");
    yuga.define({ locales: { nope: { ...yuga.en, name: "nope", invalidDate: "Nope" } } });
    expect(yuga.duration("nonsense").locale("nope").toLocaleString()).toBe("Nope");
  });

  it("Should be Invalid Date when the locale has no invalidDate", () => {
    yuga.define({
      locales: { zz3: <never>{ ...yuga.en, name: "zz3", invalidDate: undefined } },
    });
    expect(yuga.duration(NaN).locale("zz3").toLocaleString()).toBe("Invalid Date");
  });

  it("Should fall back to English for locales Intl can't build", () => {
    yuga.define({ locales: { x_duration: { ...yuga.en, name: "x_duration" } } });

    const one = yuga.duration(5_400_000).locale("x_duration");

    expect(one.localeName).toBe("x_duration");
    expect(one.toLocaleString(undefined, { style: "long" })).toBe("1 hour, 30 minutes");
  });

  it("Should fall back to English, not the host's locale, for tags Intl has no data for", () => {
    const format = Intl.DurationFormat.prototype.format;
    const resolved = Intl.DurationFormat.prototype.resolvedOptions;
    const formatToParts = Intl.DurationFormat.prototype.formatToParts;

    yuga.define({
      locales: {
        custom: { ...yuga.en, name: "custom" },
        mylocale: { ...yuga.en, name: "mylocale" },
      },
    });

    for (const name of ["custom", "mylocale"]) {
      const one = yuga.duration(5_400_000).locale(name);

      expect(Intl.DurationFormat.supportedLocalesOf(name)).toEqual([]);
      expect(one.localeName).toBe(name);
      expect(one.toLocaleString(undefined, { style: "long" })).toBe("1 hour, 30 minutes");
    }

    // NOTE: The host's default locale is what `Intl` would use, checked through the formatter.
    const used: string[] = [];

    Intl.DurationFormat.prototype.format = function (this: Intl.DurationFormat, value) {
      used.push(resolved.call(this).locale);

      return format.call(this, value);
    };
    // NOTE: A locale with CLDR data of its own (French) is written from the parts.
    Intl.DurationFormat.prototype.formatToParts = function (this: Intl.DurationFormat, value) {
      used.push(resolved.call(this).locale);

      return formatToParts.call(this, value);
    };

    try {
      yuga.duration(1000).locale("custom").toLocaleString(undefined, { style: "narrow" });
      yuga.duration(1000).locale("fr").toLocaleString(undefined, { style: "narrow" });
    } finally {
      Intl.DurationFormat.prototype.format = format;
      Intl.DurationFormat.prototype.formatToParts = formatToParts;
    }

    expect(used).toEqual(["en", "fr"]);
  });

  describe("formatters", () => {
    const original = Intl.DurationFormat;
    let built = 0;

    beforeEach(() => {
      built = 0;
      // NOTE: Counts the formatters built, `Intl`'s own otherwise.
      Reflect.set(
        Intl,
        "DurationFormat",
        class extends original {
          constructor(...args: ConstructorParameters<typeof Intl.DurationFormat>) {
            super(...args);
            built++;
          }
        }
      );
    });

    afterEach(() => {
      Reflect.set(Intl, "DurationFormat", original);
    });

    it("Should cache a formatter per locale and options", () => {
      const one = yuga.duration(5_400_000).locale("de");

      one.toLocaleString(undefined, { style: "narrow", fractionalDigits: 3 });
      one.toLocaleString(undefined, { style: "narrow", fractionalDigits: 3 });
      one.clone().toLocaleString(undefined, { style: "narrow", fractionalDigits: 3 });
      expect(built).toBe(1);

      one.toLocaleString(undefined, { style: "narrow", fractionalDigits: 4 });
      one.locale("fr").toLocaleString(undefined, { style: "narrow", fractionalDigits: 3 });
      expect(built).toBe(3);
    });

    it("Should key the formatters by every option", () => {
      const one = yuga.duration({ hours: 4, minutes: 5, seconds: 6, milliseconds: 7 }).locale("en");
      const pairs: [object, object][] = [
        [{ numberingSystem: "arab" }, { numberingSystem: "latn" }],
        [{ years: "long" }, { years: "narrow" }],
        [{ weeks: "long" }, { weeks: "narrow" }],
        [{ milliseconds: "long" }, { milliseconds: "narrow" }],
        [{ microseconds: "long" }, { microseconds: "narrow" }],
        [{ nanoseconds: "long" }, { nanoseconds: "narrow" }],
      ];

      for (const [first, second] of pairs) {
        built = 0;
        one.toLocaleString(undefined, first);
        one.toLocaleString(undefined, second);
        expect(built).toBe(2);
        expect(one.toLocaleString(undefined, second)).toBe(
          new original("en", <never>second).format({
            hours: 4,
            minutes: 5,
            seconds: 6,
            milliseconds: 7,
          })
        );
      }
    });

    it("Should not key a missing option as the string undefined", () => {
      const one = yuga.duration({ hours: 4, minutes: 5, seconds: 6, milliseconds: 7 }).locale("en");

      one.toLocaleString(undefined, { hours: "numeric" });
      expect(one.toLocaleString(<never>{ style: "undefined", hours: "numeric" })).toBe(
        one.toLocaleString()
      );
    });

    it("Should drop every formatter when the cache is full", () => {
      const one = yuga.duration(1000).locale("de");
      const first = <const>{ style: "long", fractionalDigits: 5 };

      one.toLocaleString(undefined, first);
      one.toLocaleString(undefined, first);
      expect(built).toBe(1);

      // NOTE: 300 other keys, the cache holds 256.
      for (let index = 0; index < 300; index++) {
        const display = (bit: number) => (Math.floor(index / 10) & bit ? "always" : "auto");

        // NOTE: Every index is another combination of the options (10 digits, 32 displays).
        one.toLocaleString(undefined, {
          style: "long",
          fractionalDigits: <0>(index % 10),
          daysDisplay: display(1),
          hoursDisplay: display(2),
          minutesDisplay: display(4),
          secondsDisplay: display(8),
          monthsDisplay: display(16),
        });
      }

      expect(built).toBe(301);
      one.toLocaleString(undefined, first);
      expect(built).toBe(302);
    });

    it("Should key the options by their values, not their JSON", () => {
      // NOTE: A locale no other test formats with, its formatters aren't in the cache already.
      const one = yuga.duration(1500).locale("de-CH");
      const parts = { seconds: 1, milliseconds: 500 };
      const digital = new original("de-CH", { style: "digital" }).format(parts);
      const inherited = Object.create({ style: "digital" });
      const getter = Object.defineProperty({}, "style", {
        get: () => "digital",
      });

      // NOTE: Both are `{}` to `JSON.stringify`.
      expect(one.toLocaleString(undefined, {})).toBe(new original("de-CH").format(parts));
      expect(one.toLocaleString(undefined, inherited)).toBe(digital);
      expect(one.toLocaleString(undefined, getter)).toBe(digital);
      expect(built).toBe(2);

      // NOTE: `JSON.stringify` writes `NaN` and `Infinity` as `null`, `Intl` reads `null` as 0 and
      // rejects the others (the default options instead).
      one.toLocaleString(undefined, { fractionalDigits: <never>null });
      expect(one.toLocaleString(undefined, { fractionalDigits: <never>NaN })).toBe(
        one.toLocaleString()
      );
      expect(one.toLocaleString(undefined, { fractionalDigits: <never>Infinity })).toBe(
        one.toLocaleString()
      );
      // NOTE: The default options' formatter is built once.
      expect(built).toBe(4);

      // NOTE: The order of the keys doesn't matter.
      one.toLocaleString(undefined, { style: "narrow", fractionalDigits: 2 });
      one.toLocaleString(undefined, { fractionalDigits: 2, style: "narrow" });
      expect(built).toBe(5);
    });

    it("Should be format() where Intl.DurationFormat is missing", () => {
      Reflect.deleteProperty(Intl, "DurationFormat");

      expect(yuga.duration(5_400_000).locale("ko").toLocaleString()).toBe("1:30:00");
      expect(yuga.duration(NaN).toLocaleString()).toBe("Invalid Date");
    });
  });
});

// NOTE: Opt-in (`pnpm test:edge-cases`, and the nightly run): how often `durationInput` reaches the
// durations `toLocaleString` handles apart, which the property above reads on its fixed seed.
describe.runIf(stats)("durationInput edge cases (FC_STATS=1)", () => {
  it("Should reach zero, negative, mixed-sign and fractional durations", async () => {
    const counts: Record<string, number> = {};

    const result = await fc.statistics(
      durationInput,
      (input) => {
        const parts = typeof input === "object" ? input : {};
        const ms = yuga.duration(input).asMilliseconds();
        const values = Object.values(parts);
        const labels = [
          typeof input,
          Number.isNaN(ms)
            ? "invalid"
            : ms === 0
              ? `zero (${typeof input})`
              : ms < 0
                ? "negative"
                : "positive",
          values.some((part) => part < 0) && values.some((part) => part > 0) ? "mixed signs" : "",
          Number.isInteger(ms) ? "" : "a fraction of a millisecond",
          Math.abs(ms) >= 864e5 ? "a day or more" : "",
          Object.entries(parts).some(([unit, part]) => Math.abs(part) >= (limits[unit] ?? Infinity))
            ? "a part past its unit (90 minutes)"
            : "",
        ].filter(Boolean);

        for (const label of labels) counts[label] = (counts[label] ?? 0) + 1;

        return labels;
      },
      { numRuns: 1000 }
    );

    fc.logStatistics(result, (line) => console.log(`durationInput: ${line}`));

    for (const label of ["zero (number)", "negative", "mixed signs", "a fraction of a millisecond"])
      expect([label, counts[label] ?? 0]).not.toEqual([label, 0]);
  });
});

// NOTE: Arguments of every invalid kind of the declared types.
type BadArgument =
  | bigint
  | number
  | string
  | null
  | undefined
  | Record<string, never>
  | []
  | yugaType.Duration<"durationFormat" | "duration">;

const badArguments: BadArgument[] = [
  0n,
  10n ** 30n,
  null,
  undefined,
  NaN,
  Infinity,
  -Infinity,
  1e21,
  8.64e15,
  -8.64e15,
  "x".repeat(1e6),
  "P".repeat(1e5),
  {},
  [],
];

/**
 * Every way an argument reaches `format` and `toLocaleString`.
 */
const callsOf = (
  subject: yugaType.Duration<"durationFormat" | "duration">
): ((value: BadArgument) => string)[] => [
  (value) => subject.format(<never>value),
  (value) => subject.format("h", <never>value),
  (value) =>
    subject.format("h", 1, <never>{
      largest: value,
      maxValue: value,
      minValue: value,
    }),
  (value) => subject.format(<never>{ trim: value, stopTrim: value, userLocale: value }),
  (value) => subject.format(<never>{ template: value, precision: value }),
  (value) => subject.toLocaleString(<never>value),
];

describe("duration-format never throws", () => {
  const subjects = [yuga.duration(5_400_000), yuga.duration(NaN), yuga.duration(1e21)];
  const [base] = subjects;

  // NOTE: One test per argument, each in the default timeout. No call throws (`checkRatio`
  // runs each one) or takes much longer than every
  // call with an ordinary argument (`"h"`) on an ordinary duration (90 minutes): a loop as long as
  // the argument or the duration (1e21) takes many times as long. A long string is compared with
  // itself on the ordinary duration (its length is `linear in the length` below).
  it.each(["long", "short", "narrow", "digital"] as const)(
    "should keep Urdu's left-to-right mark before the minus of a %s duration",
    (style) => {
      const negative = yuga.duration({ days: -2, hours: -3 });

      expect(negative.locale("ur").toLocaleString(undefined, { style })).toMatch(/^\u200e-2 /);
    }
  );

  it("should keep the mark before the minus of a pack's narrow Arabic duration", () => {
    const factory = valid(core.with(localesAddon, durationFormat));

    const text = factory
      .locale("ar", [arabic])
      .duration({ days: -2, hours: -3 })
      .toLocaleString(undefined, { style: "narrow" });

    expect(text).toMatch(/^\u200e-2 /);
  });

  it.each([...badArguments, yuga.duration(1, "hour")].map((value, index) => [index, value]))(
    "Should not throw, or take long, for any argument of format and toLocaleString (%i)",
    (_, value) => {
      const ordinary = typeof value === "string" && value.length > 1000 ? value : "h";
      const runs = subjects.flatMap((subject) => callsOf(subject).map((call) => () => call(value)));

      checkRatio(
        runs,
        () => {
          for (const call of callsOf(base!)) call(ordinary);
        },
        5
      );
    }
  );

  // NOTE: One test per call, each in the default timeout.
  it.each(callsOf(yuga.duration(5_400_000)).map((call, index) => [index, call] as const))(
    "Should take time linear in the length of a string argument (call %i)",
    (_, call) => {
      // NOTE: A string 8 times as long takes 8 times as long, a scan from each character 64. A new
      // string each time, a cached template isn't read again.
      for (const unit of ["x", "P"])
        checkRatio(
          (index) => call(unit.repeat(8e3) + index),
          (index) => call(unit.repeat(1e3) + index),
          24
        );
    }
  );

  it("Should write unclosed brackets in linear time, and literals up to 256 characters", () => {
    const one = yuga.duration(5_400_000);

    // NOTE: An unclosed bracket used to scan to the end from every `[`, and trimming from every
    // separator to the end (quadratic, about 30 s here, 150 ms now): 8 times the template took 64
    // times as long. A new template each time, a cached one isn't read again. A literal is up to
    // 256 characters, the core's bound: the 257 below fail without it, whatever the machine's load.
    for (const template of <((length: number) => string)[]>[
      (length) => "[a".repeat(length),
      (length) => `h${", ".repeat(length)}[x]`,
    ])
      checkRatio(
        (index) => one.format(`${index}${template(1.6e4)}`),
        (index) => one.format(`${index}${template(2e3)}`),
        24
      );

    expect(one.format("[a".repeat(2e5))).toBe("[a".repeat(2e5));
    expect(one.format(`h${", ".repeat(1e5)}[x]`)).toBe(`1${", ".repeat(1e5)}x`);
    expect(one.format(`[${"a".repeat(256)}] h`)).toBe(`${"a".repeat(256)} 1`);
    expect(one.format(`[${"a".repeat(257)}] h`)).toBe(`[${"a".repeat(257)}] 1`);
    expect(one.format(`[${"h".repeat(257)}]`)).toBe(`[${"1".padStart(21, "0")}]`);
    // NOTE: moment-duration-format's literals: the shortest, `]` can be the first character.
    expect(one.format("[]]h [[h]] [a][b]h [] [h]*h")).toBe("]1 [h] ab1 ] [h1");
  });

  it("Should read runs of text, unclosed brackets and stars in linear time", () => {
    const one = yuga.duration(5_400_000);
    // NOTE: New templates each time, a cached one isn't read again.
    const formats = (size: number, times: number, unit: string) => (index: number) => {
      for (let time = 0; time < times; time++)
        one.format(`${unit.repeat(size / unit.length)}${index}:${time}`);
    };

    for (const unit of ["x", "[", "[x", "*", "[*", "x*"]) {
      const text = unit.repeat(1e5 / unit.length);

      // NOTE: A match and a token per character, and a scan of 256 characters per `[`, took 65 to
      // 370 ms for a million characters here (170 to 500 ms under coverage), about 1 ms now.
      expect(one.format(text)).toBe(text);
      // NOTE: 16 templates of 12,500 characters take about as long as one of 200,000 in linear
      // time, a sixteenth of it in quadratic time.
      checkRatio(formats(2e5, 1, unit), formats(12_500, 16, unit), 8);
    }

    // NOTE: A run ends at what may start a token, a literal or a `*` before a token.
    expect(one.format("ax h, bz*m [c]z")).toBe("ax 1, bz30 cz");
    expect(one.format("a[b*c**h")).toBe("a[b*c*1");
    expect(one.format(`${"[".repeat(300)}]h [h] ${"[x".repeat(200)}]`)).toBe(
      `${"[".repeat(299)}1 h ${"[x".repeat(72)}x${"[x".repeat(127)}`
    );
    expect(one.format("[hours]: h, [minutes]: m", { useLeftUnits: true })).toBe(
      "hour: 1, minutes: 30"
    );
  });

  it("Should read the rest of a template as text when the engine gives up on it", () => {
    const one = yuga.duration(5_400_000);
    const exec = RegExp.prototype.exec;
    // NOTE: The sticky expressions are the parser's, JavaScriptCore gives `null` on a group repeated
    // a million times.
    const spy = vi.spyOn(RegExp.prototype, "exec").mockImplementation(function (
      this: RegExp,
      text: string
    ) {
      return this.sticky ? null : exec.call(this, text);
    });

    try {
      expect(one.format("h [hrs] (gave up)")).toBe("h [hrs] (gave up)");
      expect(one.format(`[${"a".repeat(300)}] h (gave up)`)).toBe(
        `[${"a".repeat(300)}] h (gave up)`
      );
    } finally {
      spy.mockRestore();
    }
  });

  it("Should keep the line terminators of a template", () => {
    const one = yuga.duration(5_400_000);

    // NOTE: `.` matches none of them, they used to be dropped, and to end a literal.
    expect(one.format("h\nmm")).toBe("1\n30");
    expect(one.format("h\r\n\u2028\u2029m")).toBe("1\r\n\u2028\u202930");
    expect(one.format("[a\nb] h")).toBe("a\nb 1");
    expect(one.format("[\n]h")).toBe("\n1");
  });

  it("Should be the default options for options Intl rejects", () => {
    const one = yuga.duration(5_400_000);
    const fallback = one.toLocaleString();

    for (const options of [{ style: "bogus" }, { fractionalDigits: Infinity }]) {
      expect(one.toLocaleString(<never>options)).toBe(fallback);
    }

    expect(yuga.duration(1e21).toLocaleString()).toBe("Invalid Date");
  });

  it("Should take a precision of 0 to 9 only", () => {
    const one = yuga.duration(5_400_000);

    expect(one.format("h", 9)).toBe("1.500000000");
    expect(one.format("h", 0)).toBe("1");
    // NOTE: Only an integer from 0 to 9 is a precision, anything else is the default.
    for (const precision of [10, 101, 366, -1, -366, 1.5, Number.NaN, Infinity, -Infinity, 1e21])
      expect(one.format("h", precision)).toBe(one.format("h"));

    expect(one.format("h".repeat(30))).toBe("1".padStart(21, "0"));
  });
});

const ninety = () => yuga.duration(5_400_000);

/**
 * The hours of 1234.5, as `Intl.NumberFormat` writes them (cut to the places).
 */
const hours = (locale: string, places: number, grouping: boolean, pad = 1) =>
  new Intl.NumberFormat(locale, {
    minimumIntegerDigits: pad,
    minimumFractionDigits: places,
    maximumFractionDigits: places,
    roundingMode: "trunc",
    useGrouping: grouping,
  }).format(1234.5);

const hourFormat = (locale: string, places: number, grouping: boolean, pad = 1) =>
  yuga.duration(1234.5 * 36e5).format("h".repeat(pad), {
    precision: places,
    userLocale: locale,
    useGrouping: grouping,
  });

const minutes = (locale: string, places: number) =>
  new Intl.NumberFormat(locale, {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(30);

describe("duration-format mutation gaps", () => {
  describe("caches", () => {
    // NOTE: The caches (parsed templates, number formats, `Intl.DurationFormat`s) only save time, so
    // these check what they could get wrong: the output of a key's every part, in an order that
    // returns a stale string when one is left out of the key, and after the caches are full (they
    // drop everything). `Intl` is the oracle.
    const locales = ["en", "de", "sv", "fi", "fr", "ar-EG", "hi", "th", "ja", "ru"];

    it("Should keep the number format of each locale, precision and grouping apart", () => {
      const keys = [
        ["en", 0, true],
        ["de", 0, true],
        ["de", 2, true],
        ["de", 2, false],
        ["en", 2, false],
        ["ar-EG", 2, true],
        ["hi", 1, true],
        ["th", 1, false],
      ] as const;

      // NOTE: Twice, in the order and reversed: a key that leaves a part out gives a stale string.
      for (const list of [keys, keys.toReversed(), keys])
        for (const [locale, places, grouping] of list)
          expect(hourFormat(locale, places, grouping)).toBe(hours(locale, places, grouping));
    });

    it("Should keep the same template apart by its settings", () => {
      const one = ninety();
      const calls = [
        () => one.format("h m", { precision: 1, userLocale: "de" }),
        () => one.format("h m", { precision: 1, userLocale: "en" }),
        () => one.format("h m", { precision: 3, userLocale: "de" }),
        () => one.format("h m", { precision: 1, userLocale: "de", useLeftUnits: true }),
        () => one.format("h m", { precision: 1, userLocale: "de", trim: false }),
      ];
      const first = calls.map((call) => call());

      expect(new Set(first).size).toBeGreaterThan(2);
      expect(first[0]).toBe(`1 ${minutes("de", 1)}`);
      expect(first[1]).toBe(`1 ${minutes("en", 1)}`);
      expect(first[2]).toBe(`1 ${minutes("de", 3)}`);

      for (const call of calls.toReversed().concat(calls)) {
        const index = calls.indexOf(call);

        expect(call()).toBe(first[index]);
      }
    });

    it("Should keep a template's output after many others are parsed", () => {
      const one = ninety();
      const early = ["h [first] m", ">h m", "s [x]"];
      const expected = early.map((template) => one.format(template));

      for (let i = 0; i < 600; i++) expect(one.format(`h [t${i}] m`)).toBe(`1 t${i} 30`);

      expect(early.map((template) => one.format(template))).toEqual(expected);
      expect(expected).toEqual(["1 first 30", ">1 30", "5,400 x"]);
    });

    it("Should keep the number formats after many others are built", () => {
      const keys: [string, number, boolean, number][] = [];

      for (const locale of locales)
        for (let places = 0; places < 10; places++)
          for (const grouping of [true, false])
            for (const pad of [1, 2, 3]) keys.push([locale, places, grouping, pad]);

      expect(keys.length).toBeGreaterThan(300);

      for (const [locale, places, grouping, pad] of keys)
        expect(hourFormat(locale, places, grouping, pad)).toBe(
          hours(locale, places, grouping, pad)
        );

      // NOTE: The early ones again, after the cache was full and dropped.
      for (const [locale, places, grouping, pad] of keys.slice(0, 40))
        expect(hourFormat(locale, places, grouping, pad)).toBe(
          hours(locale, places, grouping, pad)
        );
    });

    it("Should keep each locale, style and numbering system of toLocaleString apart", () => {
      const one = ninety();
      const styles = ["long", "short", "narrow", "digital"] as const;
      const systems = ["latn", "thai", "hanidec", "arab", "deva", "beng", "mymr", "tibt"];
      const keys: [string, (typeof styles)[number], string][] = [];

      // NOTE: Locales Apple's data writes as CLDR's do.
      for (const locale of ["en", "ko", "nl", "th", "el", "bg", "af", "am", "et", "lt", "lv", "sl"])
        for (const style of styles) for (const nu of systems) keys.push([locale, style, nu]);

      const expected = ([locale, style, numberingSystem]: (typeof keys)[number]) =>
        // NOTE: Apple's data (Safari on macOS) wraps the parts of other numbering systems in
        // isolates, CLDR's text has none.
        new Intl.DurationFormat(locale, { style, numberingSystem })
          .format({
            hours: 1,
            minutes: 30,
          })
          .replace(/[\u2068\u2069]/g, "");
      const actual = ([locale, style, numberingSystem]: (typeof keys)[number]) =>
        one.locale(locale).toLocaleString(undefined, { style, numberingSystem });

      expect(keys.length).toBeGreaterThan(300);

      // NOTE: Interleaved first (the same locale in other styles and systems), then past the cap,
      // then the early ones again.
      for (const key of [keys[0]!, keys[1]!, keys[0]!, keys[8]!, keys[0]!])
        expect(actual(key)).toBe(expected(key));

      for (const key of keys) expect(actual(key)).toBe(expected(key));
      for (const key of keys.slice(0, 40)) expect(actual(key)).toBe(expected(key));
    });

    it("Should not mix the templates of units on the left and on the right", () => {
      const one = ninety();

      // NOTE: The same text is a template of either side, it parses differently.
      expect(one.format("h")).toBe("1");
      expect(one.format(">h", { useLeftUnits: true })).toBe(">1");
      expect(one.format(">h")).toBe(">1");
      expect(one.format("[a]h m", { useLeftUnits: true })).toBe("a1 30");
      expect(one.format("[a]h m")).toBe("a1 30");
    });
  });

  describe("settings", () => {
    it("Should read a list of strings, the rest of it is left out", () => {
      const one = yuga.duration(1000);

      // NOTE: A list is its strings, in `stopTrim` and in `trim` (joined with spaces).
      expect(one.format("h m s", { trim: "large", stopTrim: "m" })).toBe("0 1");
      expect(one.format("h m s", { trim: "large", stopTrim: ["h", "m"] })).toBe("0 0 1");
      expect(ninety().format("h m s", { trim: <never>["m", "all"] })).toBe("1 30");
      expect(ninety().format("h m s", { trim: <never>"mall" })).toBe("1 30 0");
      expect(ninety().format("h m s", { trim: <never>["large", "small"] })).toBe("1 30");
    });

    it("Should read the template of a function that doesn't return a string as the default", () => {
      const one = ninety();

      for (const returned of [undefined, null])
        expect(one.format(<never>(() => returned))).toBe(one.format());

      expect(one.format(() => "h")).toBe("1");
    });

    it("Should use the locale of the duration without a user locale", () => {
      const one = ninety().locale("de");

      expect(one.format("h", 1, { userLocale: undefined })).toBe("1,5");
      expect(one.format("h", 1, { userLocale: "en" })).toBe("1.5");
    });

    it("Should write the default template of one month or one year, as a unit", () => {
      // NOTE: A month and a year are the duration's (`2628e6`, `31536e6` ms), not Moment.js's calendar.
      expect(yuga.duration(5256e6).format({ precision: 1 })).toBe("2.0 months");
      expect(yuga.duration(63072e6).format({ precision: 1 })).toBe("2.0 years");
      expect(yuga.duration(5256e6).format({ precision: 1, useLeftUnits: true })).toBe("2.0 __");
      expect(yuga.duration(63072e6).format({ precision: 1, useLeftUnits: true })).toBe("2.0 __");
      expect(yuga.duration(5256e6).format({ trim: false })).toBe("2 months");
      expect(yuga.duration(63072e6).format({ trim: false })).toBe("2 years");
    });

    it("Should not pad a unit before a unit that was written when the length isn't forced", () => {
      // NOTE: moment-duration-format's.
      expect(yuga.duration(5000).format("mm:ss", { forceLength: false })).toBe("5");
      expect(yuga.duration(5000).format("mm:ss", { trim: false })).toBe("00:05");
      expect(yuga.duration(0.4).format("h:mm", { trim: "mid", forceLength: false })).toBe("0:0");
    });
  });

  describe("rounding and limits", () => {
    it("Should cut the milliseconds of two digits from the rounded value", () => {
      // NOTE: moment-duration-format's rounds (`"halfExpand"`), the default cuts.
      expect(yuga.duration(999.6).format("SS")).toBe("99");
      expect(yuga.duration(999.6).format("SS", { roundingMode: "halfExpand" })).toBe("10");
      expect(yuga.duration(59_999.6).format("SS")).toBe("59");
      expect(yuga.duration(59_999.6).format("SS", { roundingMode: "halfExpand" })).toBe("60");
      expect(yuga.duration(1059.6).format("mm:ss.SS", { forceLength: true })).toBe("01.05");
    });

    it("Should mark a duration under the minimum or over the maximum, even at zero", () => {
      // NOTE: moment-duration-format's.
      expect(yuga.duration(0).format("h", { trim: "small final", minValue: 0.1 })).toBe("< 0");
      expect(yuga.duration(0).format("d [days]", { trim: "small final", minValue: 0.1 })).toBe(
        "< 0 days"
      );
      expect(yuga.duration(-12_000).format("M d h", { largest: 1, minValue: 0.5 })).toBe("> 0");
      expect(yuga.duration(0).format("h m s S", { largest: 2, maxValue: 59, minValue: 0.5 })).toBe(
        "< 0"
      );
    });

    it("Should drop the last unit that is nothing with the `final` trim", () => {
      expect(yuga.duration(0).format("s", { trim: "final" })).toBe("");
      expect(yuga.duration(0).format("SS", { trim: "final", roundingMode: "halfCeil" })).toBe("");
      expect(yuga.duration(0).format("ssss", { trim: "final", roundingMode: "halfExpand" })).toBe(
        ""
      );
      expect(yuga.duration(1800000).format("h", { trim: "final" })).toBe("");
      expect(yuga.duration(5_400_000).format("h", { trim: "final" })).toBe("1");
      // NOTE: Only one unit left is dropped, a zero before another is kept.
      expect(yuga.duration(1_800_000).format("h m", { trim: "final" })).toBe("0 30");
      expect(yuga.duration(0).format("s")).toBe("0");
    });

    it("Should be Invalid Duration for an invalid duration, whatever the arguments", () => {
      const modes = [
        "ceil",
        "floor",
        "expand",
        "trunc",
        "halfCeil",
        "halfFloor",
        "halfExpand",
        "halfTrunc",
        "halfEven",
      ] as const;

      // NOTE: The same text as the plain `format` and `toISOString`, not the locale's `invalidDate`
      // (`toLocaleString`'s), and not a zero: an invalid duration has no size.
      for (const invalid of [
        yuga.duration(NaN),
        yuga.duration("nonsense"),
        yuga.duration({ hours: NaN }),
        yuga.duration(Infinity),
        yuga.duration(1, <never>"fortnight"),
      ]) {
        expect(invalid.format()).toBe("Invalid Duration");
        expect(invalid.format("h [hrs], m [min]")).toBe("Invalid Duration");
        expect(invalid.format("s", 2, { trim: false })).toBe("Invalid Duration");
        expect(invalid.format({ largest: 2, minValue: 1, maxValue: 5 })).toBe("Invalid Duration");
        expect(invalid.format(() => "s")).toBe("Invalid Duration");
        expect(invalid.format("s", { userLocale: "fr" })).toBe("Invalid Duration");

        for (const roundingMode of modes) {
          expect(invalid.format("s", { trim: "final", minValue: 1, roundingMode })).toBe(
            "Invalid Duration"
          );
        }
      }

      expect(yuga.duration(NaN).locale("fr").format("s")).toBe("Invalid Duration");
      // NOTE: A valid zero is a size, under the minimum.
      expect(yuga.duration(0).format("s", { trim: "final", minValue: 1 })).toBe("< 1");
      expect(yuga.duration(0).format("s", { trim: false })).toBe("0");
    });
  });
});

const text = (value: object): string =>
  (<{ toLocaleString(locale: string): string }>value).toLocaleString("en");

describe("durationFormat isolation between factories", () => {
  it("leaves the durations of an earlier factory and of the root unformatted", () => {
    const earlier = valid(core.with(duration));
    const formatted = valid(earlier.with(durationFormat));
    const other = valid(core.with([duration, <never>undefined]));
    const input = 5_400_000;

    expect(text(formatted.duration(input))).toBe("1 hr, 30 min");
    expect(formatted.duration(input).format("h:mm")).toBe("1:30");
    expect(earlier.duration(input).format).not.toBe(formatted.duration(input).format);
    expect(other.duration(input).format).not.toBe(formatted.duration(input).format);
    expect(earlier.duration(input).toLocaleString).not.toBe(
      formatted.duration(input).toLocaleString
    );
    expect("format" in core.with(duration).duration(input)).toBe(
      "format" in earlier.duration(input)
    );
  });

  it("keeps the formatting on the durations a formatted duration makes", () => {
    const formatted = valid(core.with(durationFormat));
    const made = formatted.duration(3_600_000).add(1_800_000);

    expect(made.format("h:mm")).toBe("1:30");
    expect(made.clone().format("h:mm")).toBe("1:30");
    expect(made.subtract(1_800_000).locale("en").format("h:mm")).toBe("1:00");
  });
});

// cspell:disable
// NOTE: The packs (`yugajs/locale/duration/de`), each for the locale of its file.
const packs = (<
  ImportMeta & {
    glob<T>(pattern: string, options: { eager: true }): Record<string, T>;
  }
>import.meta).glob<{ default: yugaType.DurationFormatPack }>("../../src/locale/duration/*.ts", { eager: true });
const packed = valid(core.with(localesAddon, durationFormat));

const names = Object.entries(packs).map(
  ([file, pack]) => [file.replace(/^.*\/(.*)\.ts$/, "$1"), pack.default] as const
);

describe("toLocaleString without a pack", () => {
  // NOTE: Without a pack the engine's own text (Apple's in Safari), nothing is missing or empty.
  // Only Arabic's digits are always Latin, as in CLDR: WebKit on Linux writes Arabic ones.
  const input = { years: 2, months: 3, days: 4, hours: 5, minutes: 6, seconds: 7 };
  const raw = (locale: string, style: "long" | "short" | "narrow" | "digital") =>
    new Intl.DurationFormat(locale === "ar" ? "ar-u-nu-latn" : locale, { style })
      .format(input)
      .replace(/[\u2068\u2069]/g, "");

  it.each(["de", "fr", "ja", "he", "ar", "tr", "ko", "en", "ru", "es"])(
    "Should write %s as the engine does with no pack",
    (locale) => {
      for (const style of <const>["long", "short", "narrow", "digital"])
        expect(yuga.duration(input).locale(locale).toLocaleString(undefined, { style })).toBe(
          raw(locale, style)
        );
    }
  );

  it("Should leave the other locales as the engine writes them when a pack is loaded for one", () => {
    const one = valid(core.with(localesAddon, durationFormat));

    one.define({ locales: { de: <never>packs["../../src/locale/duration/de.ts"]!.default } });

    for (const locale of ["fr", "ja", "he", "en"])
      for (const style of <const>["long", "short", "narrow", "digital"])
        expect(one.duration(input).locale(locale).toLocaleString(undefined, { style })).toBe(
          raw(locale, style)
        );

    expect(one.duration(input).locale("de").toLocaleString(undefined, { style: "narrow" })).toBe(
      "2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek."
    );
  });
});

describe("toLocaleString in CLDR's words", () => {
  // NOTE: The registry of locales is shared, the packs stay loaded after these tests.
  beforeAll(() => {
    packed.define({ locales: <Record<string, never>>Object.fromEntries(names) });
  });

  // NOTE: Chromium, Firefox, Node.js and Safari (Apple's data differs in these locales: unit words,
  // list joiners and numbering systems) print the same text. A is 2 years, 3 months, 4 days, 5
  // hours, 6 minutes and 7 seconds, B is 2.5 seconds.
  const durations: Record<string, Record<string, number>> = {
    A: { years: 2, months: 3, days: 4, hours: 5, minutes: 6, seconds: 7 },
    B: { seconds: 2, milliseconds: 500 },
  };
  const cases: [
    locale: string,
    style: "long" | "short" | "narrow" | "digital",
    duration: string,
    text: string,
  ][] = [
    ["de", "long", "A", "2 Jahre, 3 Monate, 4 Tage, 5 Stunden, 6 Minuten und 7 Sekunden"],
    ["de", "short", "A", "2 J, 3 Mon., 4 Tg., 5 Std., 6 Min. und 7 Sek."],
    ["de", "narrow", "A", "2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek."],
    ["de", "digital", "A", "2 J, 3 Mon., 4 Tg. und 5:06:07"],
    ["de", "narrow", "B", "2 Sek., 500 ms"],
    ["fr", "long", "A", "2 ans, 3 mois, 4 jours, 5 heures, 6 minutes et 7 secondes"],
    ["fr", "short", "A", "2 ans, 3 m., 4 j, 5 h, 6 min et 7 s"],
    ["fr", "narrow", "A", "2a 3m. 4j 5h 6min 7s"],
    ["fr", "digital", "A", "2 ans, 3 m., 4 j et 5:06:07"],
    ["fr", "narrow", "B", "2s 500ms"],
    ["ja", "long", "A", "2 年 3 か月 4 日 5 時間 6 分 7 秒"],
    ["ja", "short", "A", "2 年 3 か月 4 日 5 時間 6 分 7 秒"],
    ["ja", "narrow", "A", "2y3m4d5h6m7s"],
    ["ja", "digital", "A", "2 年 3 か月 4 日 5:06:07"],
    ["ja", "narrow", "B", "2s500ms"],
    ["zh-TW", "long", "A", "2 年 3 個月 4 天 5 小時 6 分鐘 7 秒"],
    ["zh-TW", "short", "A", "2 年 3 個月 4 天 5 小時 6 分鐘 7 秒"],
    ["zh-TW", "narrow", "A", "2 年3 個月4 天5 小時6 分鐘7 秒"],
    ["zh-TW", "digital", "A", "2 年 3 個月 4 天 5:06:07"],
    ["zh-TW", "narrow", "B", "2 秒500 毫秒"],
    ["he", "long", "A", "2 שנים, 3 חודשים, 4 ימים, 5 שעות, 6 דקות ו-7 שניות"],
    ["he", "short", "A", "2 שנים, 3 ח׳, 4 ימ׳, 5 שע׳, 6 דק׳, 7 שנ׳"],
    ["he", "narrow", "A", "2 ש′ 3 ח׳ 4 י׳ 5 שע׳ 6 דק׳ 7 שנ׳"],
    ["he", "digital", "A", "2 שנים, 3 ח׳, 4 ימ׳, 5:06:07"],
    ["he", "narrow", "B", "2 שנ׳ 500 ms"],
    ["ar", "long", "A", "سنتان، و3 أشهر، و4 أيام، و5 ساعات، و6 دقائق، و7 ثوان"],
    ["ar", "short", "A", "سنتان، و3 أشهر، و4 أيام، و5 س، و6 د، و7 ث"],
    ["ar", "narrow", "A", "2 سنة و3 أشهر و4 ي و5 س و6 د و7 ث"],
    ["ar", "digital", "A", "سنتان، و3 أشهر، و4 أيام، و5:06:07"],
    ["ar", "narrow", "B", "2 ث و500 ملي ث"],
    ["hi", "long", "A", "2 वर्ष, 3 महीने, 4 दिन, 5 घंटे, 6 मिनट, और 7 सेकंड"],
    ["hi", "short", "A", "2 वर्ष, 3 माह, 4 दिन, 5 घं॰, 6 मि॰, 7 से॰"],
    ["hi", "narrow", "A", "2 व, 3 माह, 4 दि, 5 घं, 6 मि 7 से"],
    ["hi", "digital", "A", "2 वर्ष, 3 माह, 4 दिन, 5:06:07"],
    ["hi", "narrow", "B", "2 से 500 मि॰से॰"],
    ["bn", "long", "A", "২ বছর, ৩ মাস, ৪ দিন, ৫ ঘণ্টা, ৬ মিনিট, ৭ সেকেন্ড"],
    ["bn", "short", "A", "২ বছর, ৩ মাস, ৪ দিন, ৫ ঘণ্টা, ৬ মিনিট, ৭ সেকেন্ড"],
    ["bn", "narrow", "A", "২ বছর, ৩ মাস, ৪ দিন, ৫ ঘঃ, ৬ মিঃ, ৭ সেঃ"],
    ["bn", "digital", "A", "২ বছর, ৩ মাস, ৪ দিন, ৫:০৬:০৭"],
    ["bn", "narrow", "B", "২ সেঃ, ৫০০ ms"],
    ["ru", "long", "A", "2 года 3 месяца 4 дня 5 часов 6 минут 7 секунд"],
    ["ru", "short", "A", "2 г. 3 мес. 4 дн. 5 ч 6 мин 7 с"],
    ["ru", "narrow", "A", "2 г. 3 м. 4 д. 5 ч 6 мин 7 с"],
    ["ru", "digital", "A", "2 г. 3 мес. 4 дн. 5:06:07"],
    ["ru", "narrow", "B", "2 с 500 мс"],
    ["tr", "long", "A", "2 yıl 3 ay 4 gün 5 saat 6 dakika 7 saniye"],
    ["tr", "short", "A", "2 yıl 3 ay 4 gün 5 sa. 6 dk. 7 sn."],
    ["tr", "narrow", "A", "2y 3a 4g 5s 6d 7sn"],
    ["tr", "digital", "A", "2 yıl 3 ay 4 gün 5:06:07"],
    ["tr", "narrow", "B", "2sn 500msn"],
    ["sv", "long", "A", "2 år, 3 månader, 4 dygn, 5 timmar, 6 minuter, 7 sekunder"],
    ["sv", "short", "A", "2 år, 3 mån, 4 d, 5 tim, 6 min, 7 s"],
    ["sv", "narrow", "A", "2å 3m 4d 5h 6m 7s"],
    ["sv", "digital", "A", "2 år, 3 mån, 4 d, 5:06:07"],
    ["sv", "narrow", "B", "2s 500ms"],
    ["nb", "long", "A", "2 år, 3 måneder, 4 døgn, 5 timer, 6 minutter og 7 sekunder"],
    ["nb", "short", "A", "2 år, 3 md., 4 d, 5 t, 6 min, 7 sek"],
    ["nb", "narrow", "A", "2å, 3 m, 4d, 5t, 6m, 7s"],
    ["nb", "digital", "A", "2 år, 3 md., 4 d, 5:06:07"],
    ["nb", "narrow", "B", "2s, 500ms"],
    ["pl", "long", "A", "2 lata, 3 miesiące, 4 dni, 5 godzin, 6 minut i 7 sekund"],
    ["pl", "short", "A", "2 lata, 3 mies., 4 dni, 5 godz., 6 min i 7 sek."],
    ["pl", "narrow", "A", "2 l., 3 m-ce, 4 d., 5 h, 6 min i 7 s"],
    ["pl", "digital", "A", "2 lata, 3 mies., 4 dni i 5:06:07"],
    ["pl", "narrow", "B", "2 s i 500 ms"],
    ["es", "long", "A", "2 años, 3 meses, 4 días, 5 horas, 6 minutos y 7 segundos"],
    ["es", "short", "A", "2 a, 3 m., 4 d, 5 h, 6 min, 7 s"],
    ["es", "narrow", "A", "2a 3m 4d 5h 6min 7s"],
    ["es", "digital", "A", "2 a, 3 m., 4 d, 5:06:07"],
    ["es", "narrow", "B", "2s 500ms"],
    ["fi", "long", "A", "2 vuotta, 3 kuukautta, 4 päivää, 5 tuntia, 6 minuuttia ja 7 sekuntia"],
    ["fi", "short", "A", "2 v, 3 kk, 4 pv, 5 t, 6 min, 7 s"],
    ["fi", "narrow", "A", "2v 3kk 4pv 5t 6min 7s"],
    ["fi", "digital", "A", "2 v, 3 kk, 4 pv, 5.06.07"],
    ["fi", "narrow", "B", "2s 500ms"],
    ["uk", "long", "A", "2 роки, 3 місяці, 4 дні, 5 годин, 6 хвилин і 7 секунд"],
    ["uk", "short", "A", "2 р., 3 міс., 4 дн., 5 год, 6 хв і 7 с"],
    ["uk", "narrow", "A", "2р, 3м, 4д, 5г, 6х і 7с"],
    ["uk", "digital", "A", "2 р., 3 міс., 4 дн. і 5:06:07"],
    ["uk", "narrow", "B", "2с і 500мс"],
    ["ca", "long", "A", "2 anys, 3 mesos, 4 dies, 5 hores, 6 minuts i 7 segons"],
    ["ca", "short", "A", "2 anys, 3 m, 4 dies, 5 h, 6 min i 7 s"],
    ["ca", "narrow", "A", "2 anys, 3 m, 4 d, 5 h, 6 min i 7 s"],
    ["ca", "digital", "A", "2 anys, 3 m, 4 dies i 5:06:07"],
    ["ca", "narrow", "B", "2 s i 500 ms"],
    ["da", "long", "A", "2 år, 3 måneder, 4 dage, 5 timer, 6 minutter og 7 sekunder"],
    ["da", "short", "A", "2 år, 3 mdr., 4 dage, 5 t., 6 min. og 7 sek."],
    ["da", "narrow", "A", "2 år, 3 m, 4 d, 5 t, 6 m og 7 s"],
    ["da", "digital", "A", "2 år, 3 mdr., 4 dage og 5.06.07"],
    ["da", "narrow", "B", "2 s og 500 ms"],
    ["hu", "long", "A", "2 év, 3 hónap, 4 nap, 5 óra, 6 perc és 7 másodperc"],
    ["hu", "short", "A", "2 év, 3 hónap, 4 nap, 5 ó, 6 p és 7 mp"],
    ["hu", "narrow", "A", "2 év, 3 h., 4 nap, 5 ó, 6 p és 7 mp"],
    ["hu", "digital", "A", "2 év, 3 hónap, 4 nap és 5:06:07"],
    ["hu", "narrow", "B", "2 mp és 500 ms"],
    ["id", "long", "A", "2 tahun, 3 bulan, 4 hari, 5 jam, 6 menit, 7 detik"],
    ["id", "short", "A", "2 thn, 3 bln, 4 hr, 5 j, 6 mnt, 7 dtk"],
    ["id", "narrow", "A", "2 thn, 3 bln, 4 hr, 5 j, 6 mnt, 7 dtk"],
    ["id", "digital", "A", "2 thn, 3 bln, 4 hr, 5.06.07"],
    ["id", "narrow", "B", "2 dtk, 500 md"],
    ["it", "long", "A", "2 anni, 3 mesi, 4 giorni, 5 ore, 6 minuti e 7 secondi"],
    ["it", "short", "A", "2 anni, 3 mesi, 4 giorni, 5 h, 6 min e 7 s"],
    ["it", "narrow", "A", "2anni 3 mesi 4gg 5h 6min 7s"],
    ["it", "digital", "A", "2 anni, 3 mesi, 4 giorni e 5:06:07"],
    ["it", "narrow", "B", "2s 500ms"],
    ["pt", "long", "A", "2 anos, 3 meses, 4 dias, 5 horas, 6 minutos e 7 segundos"],
    ["pt", "short", "A", "2 anos, 3 meses, 4 dias, 5 h, 6 min e 7 s"],
    ["pt", "narrow", "A", "2 anos 3 meses 4 dias 5 h 6 min 7 s"],
    ["pt", "digital", "A", "2 anos, 3 meses, 4 dias e 5:06:07"],
    ["pt", "narrow", "B", "2 s 500 ms"],
    ["pt-PT", "long", "A", "2 anos, 3 meses, 4 dias, 5 horas, 6 minutos e 7 segundos"],
    ["pt-PT", "short", "A", "2 anos, 3 meses, 4 dias, 5 h, 6 min e 7 s"],
    ["pt-PT", "narrow", "A", "2 anos, 3 meses, 4 dias, 5 h, 6 min e 7 s"],
    ["pt-PT", "digital", "A", "2 anos, 3 meses, 4 dias e 5:06:07"],
    ["pt-PT", "narrow", "B", "2 s e 500 ms"],
    ["ro", "long", "A", "2 ani, 3 luni, 4 zile, 5 ore, 6 minute, 7 secunde"],
    ["ro", "short", "A", "2 ani, 3 luni, 4 zile, 5 ore, 6 min., 7 s"],
    ["ro", "narrow", "A", "2 a, 3 l, 4 z, 5 h, 6 m, 7 s"],
    ["ro", "digital", "A", "2 ani, 3 luni, 4 zile, 5:06:07"],
    ["ro", "narrow", "B", "2 s, 500 ms"],
    ["sk", "long", "A", "2 roky, 3 mesiace, 4 dni, 5 hodín, 6 minút, 7 sekúnd"],
    ["sk", "short", "A", "2 r., 3 mes., 4 dni, 5 h, 6 min, 7 s"],
    ["sk", "narrow", "A", "2 r., 3 m., 4 d., 5 h, 6 min, 7 s"],
    ["sk", "digital", "A", "2 r., 3 mes., 4 dni, 5:06:07"],
    ["sk", "narrow", "B", "2 s, 500 ms"],
    ["cs", "long", "A", "2 roky, 3 měsíce, 4 dny, 5 hodin, 6 minut a 7 sekund"],
    ["cs", "short", "A", "2 roky, 3 měs., 4 dny, 5 h, 6 min a 7 s"],
    ["cs", "narrow", "A", "2 r. 3 m. 4 d. 5 h 6 m 7 s"],
    ["cs", "digital", "A", "2 roky, 3 měs., 4 dny a 5:06:07"],
    ["cs", "narrow", "B", "2 s 500 ms"],
    ["ms", "long", "A", "2 tahun, 3 bulan, 4 hari, 5 jam, 6 minit, 7 saat"],
    ["ms", "short", "A", "2 thn, 3 bln, 4 hari, 5 j, 6 min dan 7 saat"],
    ["ms", "narrow", "A", "2 thn 3 bln 4 h 5 j 6 min 7 s"],
    ["ms", "digital", "A", "2 thn, 3 bln, 4 hari dan 5:06:07"],
    ["ms", "narrow", "B", "2 s 500 ms"],
    ["ta", "long", "A", "2 ஆண்டுகள், 3 மாதங்கள், 4 நாட்கள், 5 ம., 6 நிமிடங்கள், 7 விநாடிகள்"],
    ["ta", "short", "A", "2 ஆண்டு., 3 மாத., 4 நாட்கள், 5 ம., 6 நிமி., 7 விநாடி"],
    ["ta", "narrow", "A", "2 ஆ 3 மா 4 நா 5 ம.நே. 6 நிமி. 7 வி."],
    ["ta", "digital", "A", "2 ஆண்டு., 3 மாத., 4 நாட்கள், 5:06:07"],
    ["ta", "narrow", "B", "2 வி. 500 மி.வி."],
    ["vi", "long", "A", "2 năm, 3 tháng, 4 ngày, 5 giờ, 6 phút, 7 giây"],
    ["vi", "short", "A", "2 năm, 3 tháng, 4 ngày, 5 giờ, 6 phút, 7 giây"],
    ["vi", "narrow", "A", "2 năm 3 tháng 4 ngày 5 giờ 6 phút 7 giây"],
    ["vi", "digital", "A", "2 năm, 3 tháng, 4 ngày, 5:06:07"],
    ["vi", "narrow", "B", "2 giây 500 mili giây"],
    ["mr", "long", "A", "२ वर्षे, ३ महिने, ४ दिवस, ५ तास, ६ मिनिटे, ७ सेकंद"],
    ["mr", "short", "A", "२ वर्षे, ३ महिने, ४ दिवस, ५ ता, ६ मिनि, ७ से"],
    ["mr", "narrow", "A", "२व ३म ४दि ५ता ६मि ७से"],
    ["mr", "digital", "A", "२ वर्षे, ३ महिने, ४ दिवस, ५:०६:०७"],
    ["mr", "narrow", "B", "२से ५०० मिलिसे"],
    ["ur", "long", "A", "2 سال, 3 مہینے, 4 دن, 5 گھنٹے, 6 منٹ، اور 7 سیکنڈ"],
    ["ur", "short", "A", "2 سال، 3 مہینے، 4 دن، 5 گھنٹے، 6 منٹ، اور 7 سیکنڈ"],
    ["ur", "narrow", "A", "2 سال، 3 مہینے، 4 دن، 5 گھنٹے، 6 منٹ، اور 7 سیکنڈ"],
    ["ur", "digital", "A", "2 سال، 3 مہینے، 4 دن، اور 5:06:07"],
    ["ur", "narrow", "B", "2 سیکنڈ اور 500 ms"],
    ["fa", "long", "A", "۲ سال،‏ ۳ ماه،‏ ۴ روز،‏ ۵ ساعت،‏ ۶ دقیقه، و ۷ ثانیه"],
    ["fa", "short", "A", "۲ سال،‏ ۳ ماه،‏ ۴ روز،‏ ۵ ساعت،‏ ۶ دقیقه، و ۷ ثانیه"],
    ["fa", "narrow", "A", "۲ سال ۳ ماه ۴ روز ۵h ۶m ۷s"],
    ["fa", "digital", "A", "۲ سال،‏ ۳ ماه،‏ ۴ روز، و ۵:۰۶:۰۷"],
    ["fa", "narrow", "B", "۲s ۵۰۰ms"],
    ["hr", "long", "A", "2 godine, 3 mjeseca, 4 dana, 5 sati, 6 minuta i 7 sekundi"],
    ["hr", "short", "A", "2 g., 3 mj., 4 dana, 5 h, 6 min i 7 s"],
    ["hr", "narrow", "A", "2 g. 3 mj. 4 d. 5 h 6 m 7 s"],
    ["hr", "digital", "A", "2 g., 3 mj., 4 dana i 5:06:07"],
    ["hr", "narrow", "B", "2 s 500 ms"],
    ["en", "long", "A", "2 years, 3 months, 4 days, 5 hours, 6 minutes, 7 seconds"],
    ["en", "short", "A", "2 yrs, 3 mths, 4 days, 5 hr, 6 min, 7 sec"],
    ["en", "narrow", "A", "2y 3m 4d 5h 6m 7s"],
    ["en", "digital", "A", "2 yrs, 3 mths, 4 days, 5:06:07"],
    ["en", "narrow", "B", "2s 500ms"],
    ["en-GB", "long", "A", "2 years, 3 months, 4 days, 5 hours, 6 minutes, 7 seconds"],
    ["en-GB", "short", "A", "2 yrs, 3 mths, 4 days, 5 hrs, 6 mins, 7 secs"],
    ["en-GB", "narrow", "A", "2y 3m 4d 5h 6m 7s"],
    ["en-GB", "digital", "A", "2 yrs, 3 mths, 4 days, 5:06:07"],
    ["en-GB", "narrow", "B", "2s 500ms"],
    ["en-AU", "long", "A", "2 years, 3 months, 4 days, 5 hours, 6 minutes, 7 seconds"],
    ["en-AU", "short", "A", "2 yrs, 3 mths, 4 days, 5 hrs, 6 mins, 7 secs"],
    ["en-AU", "narrow", "A", "2y 3m 4d 5h 6m 7s"],
    ["en-AU", "digital", "A", "2 yrs, 3 mths, 4 days, 5:06:07"],
    ["en-AU", "narrow", "B", "2s 500ms"],
    ["en-IL", "short", "A", "2 yrs, 3 mths, 4 days, 5 hrs, 6 mins, 7 secs"],
    ["en-TT", "short", "A", "2 yrs, 3 mths, 4 days, 5 hrs, 6 mins, 7 secs"],
    ["hi-Latn", "short", "A", "2 yrs, 3 mths, 4 din, 5 hrs, 6 mins, 7 secs"],
    ["de-AT", "long", "A", "2 Jahre, 3 Monate, 4 Tage, 5 Stunden, 6 Minuten und 7 Sekunden"],
    ["de-AT", "short", "A", "2 J, 3 Mon., 4 Tg., 5 Std., 6 Min. und 7 Sek."],
    ["de-AT", "narrow", "A", "2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek."],
    ["de-AT", "digital", "A", "2 J, 3 Mon., 4 Tg. und 5:06:07"],
    ["de-AT", "narrow", "B", "2 Sek., 500 ms"],
    ["fr-CA", "long", "A", "2 ans, 3 mois, 4 jours, 5 heures, 6 minutes et 7 secondes"],
    ["fr-CA", "short", "A", "2 ans, 3 m., 4 j, 5 h, 6 min et 7 s"],
    ["fr-CA", "narrow", "A", "2a 3m 4j 5h 6m 7s"],
    ["fr-CA", "digital", "A", "2 ans, 3 m., 4 j et 5:06:07"],
    ["fr-CA", "narrow", "B", "2s 500ms"],
  ];

  it("Should write a negative duration, a zero one and numeric units in CLDR's words", () => {
    const de = (ms: number, options: Intl.DurationFormatOptions) =>
      packed.duration(ms).locale("de").toLocaleString(undefined, options);

    expect(de(-5_400_000, { style: "long" })).toBe("-1 Stunde, 30 Minuten");
    expect(de(0, { style: "long" })).toBe("");
    expect(de(5_525_000, { style: "long", minutes: "numeric", seconds: "numeric" })).toBe(
      "1 Stunde, 32:05"
    );
    expect(
      packed.duration(5_400_000).locale("he").toLocaleString(undefined, { style: "long" })
    ).toBe("1 שעה, 30 דקות");
    expect(
      packed.duration({ years: 1 }).locale("he").toLocaleString(undefined, { style: "long" })
    ).toBe("1 שנה");
    expect(
      packed.duration(5_400_000).locale("ja").toLocaleString(undefined, { style: "narrow" })
    ).toBe("1h30m");
  });

  it("Should read the parts of an engine that gives a sign and a fraction no unit", () => {
    const real = Intl.DurationFormat.prototype.formatToParts;

    // NOTE: Chromium, Firefox and Safari's parts of a sign and a fraction have no `unit`.
    Intl.DurationFormat.prototype.formatToParts = function (this: Intl.DurationFormat, value) {
      return <Intl.DurationFormatPart[]>(
        real
          .call(this, value)
          .map((part) =>
            ["minusSign", "decimal", "fraction"].includes(part.type)
              ? { type: part.type, value: part.value }
              : part
          )
      );
    };

    try {
      expect(
        packed.duration(-5_400_000).locale("de").toLocaleString(undefined, { style: "long" })
      ).toBe("-1 Stunde, 30 Minuten");
      expect(
        packed.duration(2500).locale("de").toLocaleString(undefined, { style: "digital" })
      ).toBe("0:00:02,5");
    } finally {
      Intl.DurationFormat.prototype.formatToParts = real;
    }
  });

  it("Should write the count of a unit the engine wrote without one", () => {
    const real = Intl.DurationFormat.prototype.formatToParts;

    // NOTE: Safari's Hebrew has no number for a single year ("שנה").
    Intl.DurationFormat.prototype.formatToParts = function (this: Intl.DurationFormat, value) {
      return real
        .call(this, value)
        .filter((part) => part.type !== "integer" && part.type !== "literal");
    };

    try {
      expect(
        packed.duration({ years: 1 }).locale("he").toLocaleString(undefined, { style: "long" })
      ).toBe("1 שנה");
    } finally {
      Intl.DurationFormat.prototype.formatToParts = real;
    }
  });

  it.each(cases)("%s %s %s is %s", (locale, style, which, written) => {
    expect(
      packed.duration(durations[which]).locale(locale).toLocaleString(undefined, { style })
    ).toBe(written);
  });

  it("Should keep the numbering system asked for where a pack writes Latin digits", () => {
    const time = packed.duration({ hours: 5, minutes: 6 });

    expect(time.locale("ar").toLocaleString(undefined, { style: "short" })).toBe("5 س و6 د");
    expect(
      time.locale("ar").toLocaleString(undefined, { style: "short", numberingSystem: "arab" })
    ).toBe("٥ س و٦ د");

    // NOTE: A name with a numbering system of its own.
    packed.define({
      locales: { "ar-u-nu-arab": <never>packs["../../src/locale/duration/ar.ts"]!.default },
    });

    expect(time.locale("ar-u-nu-arab").toLocaleString(undefined, { style: "short" })).toBe(
      "٥ س و٦ د"
    );
  });

  it("Should write Latin digits and separators where the engine's data has Arabic-Indic ones", () => {
    const own = valid(core.with(localesAddon, durationFormat));

    // NOTE: Saudi Arabia's digits are Arabic-Indic in every engine, a pack that writes Latin ones changes them.
    own.define({ locales: { "ar-SA": <never>{ duration: build({}, true) } } });

    const written = own
      .duration({ hours: 5, minutes: 6, seconds: 7, milliseconds: 500 })
      .locale("ar-SA")
      .toLocaleString(undefined, { style: "digital" });

    expect(written).toBe("5:06:07.5");
    expect(written).not.toMatch(/[\u0660-\u0669]/);
  });

  it("Should write the colon between the numbers of Urdu's digital style in every engine", () => {
    const own = valid(core.with(localesAddon, durationFormat));

    own.define({ locales: { "ur-IN": <never>{ duration: build({}) } } });

    expect(
      own
        .duration({ hours: 1, minutes: 30 })
        .locale("ur-IN")
        .toLocaleString(undefined, { style: "digital" })
    ).toBe("\u06f1:\u06f3\u06f0:\u06f0\u06f0");
  });

  it("Should write the word of the plural `other` for a plural a pack doesn't have", () => {
    const own = valid(core.with(localesAddon, durationFormat));

    own.define({
      locales: { "de-ch": <never>{ duration: build({ l: { d: { other: "{0} dd" } } }) } },
    });

    for (const days of [1, 3])
      expect(
        own.duration({ days }).locale("de-ch").toLocaleString(undefined, { style: "long" })
      ).toBe(`${days} dd`);
  });
});
// cspell:enable

// cspell:disable
describe("numbers of the same text in every engine", () => {
  it.each([
    ["bn", "১ h ৩০.৫ m"],
    ["mr", "१ h ३०.५ m"],
    ["ur-IN", "۱ h ۳۰٫۵ m"],
    ["fr-CH", "1 h 30,5 m"],
    ["fr", "1 h 30,5 m"],
  ])("should write the digits and the decimal separator of %s in a template", (name, expected) => {
    expect(yuga.duration(5430500).locale(name).format("h [h] m [m]", 1)).toBe(expected);
  });

  // NOTE: Not Urdu (India): Firefox writes the colons of its clock as "٫" (its own bug, #444).
  it.each([
    ["bn", "১:৩০:৩০.৫"],
    ["mr", "१:३०:३०.५"],
    ["fr-CH", "1:30:30,5"],
    ["fr", "1:30:30,5"],
  ])("should write the digits and the decimal separator of %s in a clock", (name, expected) => {
    expect(
      yuga
        .duration(5430500)
        .locale(name)
        .toLocaleString(undefined, { style: "digital", fractionalDigits: 1 })
    ).toBe(expected);
  });
});
// cspell:enable

describe("yuga.locale and the duration packs", () => {
  const input = { years: 2, months: 3, days: 4, hours: 5, minutes: 6, seconds: 7 };
  it.each(["de-AT", "de-Latn-AT", "de-AT-u-ca-gregory"])(
    "should load the pack of %s and format with it afterwards",
    (tag) => {
      const pack = packs["../../src/locale/duration/de-AT.ts"]!.default;
      const one = core.with(localesAddon, durationFormat).locale(tag, [pack]);

      expect(one.locales["de-at"]).toMatchObject({ duration: expect.any(Function) });
      expect(
        read(one.duration(input)).locale("de-AT").toLocaleString(undefined, { style: "narrow" })
      ).toBe("2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek.");
      expect(pack.duration).toBeTypeOf("function");
      expect(one.locales["de-at"]!["duration"]).toBe(pack.duration);
    }
  );

  // cspell:disable
  it.each(["AE", "EG", "MA", "SA"])(
    "should write the narrow days of the pack of ar-%s as one letter after a space",
    (region) => {
      const own = valid(core.with(localesAddon, durationFormat));
      const pack = packs[`../../src/locale/duration/ar-${region}.ts`]!.default;

      own.define({ locales: { [`ar-${region}`]: <never>{ duration: pack.duration } } });

      const written = own
        .duration({ days: 2, hours: 3 })
        .locale(`ar-${region}`)
        .toLocaleString(undefined, { style: "narrow" });

      // NOTE: The digits are the engine's (Latin or Arabic-Indic), the words are CLDR's.
      expect(written.replace(/[\d\u0660-\u0669]+/g, "N")).toBe("N ي وN س");
    }
  );
  // cspell:enable

  it("should load the pack of the language for a region without its own", () => {
    const one = core
      .with(localesAddon, durationFormat)
      .locale("de-DE", [packs["../../src/locale/duration/de.ts"]!.default]);

    expect(one.locales["de"]!["duration"]).toBe(
      packs["../../src/locale/duration/de.ts"]!.default.duration
    );
    expect(
      read(one.duration(input)).locale("de").toLocaleString(undefined, { style: "narrow" })
    ).toBe("2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek.");
  });

  it.each(["de-AT-1996", "de-AT-u-ca-gregory", "de-AT-x-foo"])(
    "should load the pack of the region for %s, a variant or extension doesn't block it",
    (tag) => {
      const one = core
        .with(localesAddon, durationFormat)
        .locale(tag, [packs["../../src/locale/duration/de-AT.ts"]!.default]);

      expect(one.locales["de-at"]!["duration"]).toBe(
        packs["../../src/locale/duration/de-AT.ts"]!.default.duration
      );
    }
  );

  it("should load the pack of the script and region for a tag with an extension", () => {
    const one = core
      .with(localesAddon, durationFormat)
      .locale("zh-Hant-TW-x-foo", [packs["../../src/locale/duration/zh-TW.ts"]!.default]);

    expect(one.locales["zh-tw"]!["duration"]).toBe(
      packs["../../src/locale/duration/zh-TW.ts"]!.default.duration
    );
  });

  it("should load the pack of the region and not the one of the language", () => {
    const base = valid(core.with(localesAddon, durationFormat));

    for (const [tag, file, name] of [
      ["zh-TW", "zh-TW", "zh-tw"],
      ["ar-EG", "ar-EG", "ar-eg"],
      ["no", "no", "no"],
      ["es-419", "es-419", "es-419"],
    ] as const) {
      const pack = packs[`../../src/locale/duration/${file}.ts`]!.default;

      expect(base.locale(tag, [pack]).locales[name]!["duration"]).toBe(pack.duration);
    }
  });

  it("should leave a locale of a language without a pack as the engine writes it", () => {
    const base = valid(core.with(localesAddon, durationFormat));
    const one = base.locale("xx");

    expect(typeof base.locale("not a tag")).toBe("function");
    expect(one.duration(input).locale("xx").toLocaleString()).toBe(
      new Intl.DurationFormat("en").format(input).replace(/[⁨⁩]/g, "")
    );
  });

  it("should keep the pack imported and passed by hand working", () => {
    const one = valid(core.with(localesAddon, durationFormat));

    one.define({ locales: { de: <never>packs["../../src/locale/duration/de.ts"]!.default } });

    expect(one.duration(input).locale("de").toLocaleString(undefined, { style: "narrow" })).toBe(
      "2 J, 3 M, 4 T, 5h, 6 Min. und 7 Sek."
    );
  });
});

describe("the packs of the engine comparison (#444)", () => {
  const base = valid(core.with(localesAddon, durationFormat));

  // cspell:disable
  it("should write CLDR's words of Kannada's long units", () => {
    const one = base.locale("kn", [packs["../../src/locale/duration/kn.ts"]!.default]);

    expect(
      one
        .duration({ hours: 1, minutes: 30 })
        .locale("kn")
        .toLocaleString(undefined, { style: "long" })
    ).toBe("1 ಗಂಟೆ, 30 ನಿಮಿಷಗಳು");
    expect(
      one.duration({ years: 1 }).locale("kn").toLocaleString(undefined, { style: "long" })
    ).toBe("1 ವರ್ಷ");
  });
  // cspell:enable

  it("should give the regions whose CLDR text is Portugal's the pack of pt-PT", () => {
    const one = base.locale("pt-CH", [packs["../../src/locale/duration/pt-PT.ts"]!.default]);

    expect(one.locales["pt-ch"]!["duration"]).toBe(
      packs["../../src/locale/duration/pt-PT.ts"]!.default.duration
    );
  });
});

describe("a duration in a locale name that nothing registered", () => {
  it("should format with the engine's text and not throw", () => {
    const own = valid(core.with(localesAddon, durationFormat, preciseDiff));
    const start = (<yugaType.YugaClass<"locales" | "preciseDiff">>(
      own("2024-05-15").constructor
    )).create(0, "UTC", "zz-unregistered");
    const span = start.preciseDiff(start.add(90, "minute"));

    expect(() => span.toLocaleString()).not.toThrow();
    expect(typeof span.toLocaleString()).toBe("string");
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should write toLocaleString as the parent does", () => {
    inOlder(["ja-jp"], () => {
      const factory = olderCore
        .with(olderDurationFormat)
        .locale("en-VG", [parentPack("ja-JP", "en-VG")]);

      expect(factory.duration(5_400_000).toLocaleString(undefined, { style: "long" })).toContain(
        "時間"
      );
    });
  });
});

describe("duration-format under a frozen Object.prototype (SES)", () => {
  it("should install while the inherited toLocaleString is read-only", () => {
    const original = Object.getOwnPropertyDescriptor(Object.prototype, "toLocaleString")!;

    // oxlint-disable-next-line eslint/no-extend-native -- what lockdown() does, restored below.
    Object.defineProperty(Object.prototype, "toLocaleString", { writable: false });

    try {
      const factory = valid(core.with(duration, localesAddon, durationFormat));

      expect(factory.duration(1000).toLocaleString()).toBe("1 sec");
    } finally {
      // oxlint-disable-next-line eslint/no-extend-native -- restores the original.
      Object.defineProperty(Object.prototype, "toLocaleString", original);
    }
  });
});

describe("duration toLocaleString of a list of locales or an Intl.Locale", () => {
  const span = { hours: 2 };

  it.each<[Intl.LocalesArgument, string]>([
    [["de", "fr"], "de"],
    [new Intl.Locale("de"), "de"],
    [[new Intl.Locale("fr")], "fr"],
    [["zz", "de"], "de"],
    [[], "en"],
  ])("should read %s as Intl does", (requested, tag) => {
    expect(yuga.duration(span).toLocaleString(requested)).toBe(
      yuga.duration(span).toLocaleString(tag)
    );
  });
});

describe("duration toLocaleString of a locale not read before", () => {
  it("should write the words of the factory's pack", () => {
    const pack: yugaType.DurationFormatPack = {
      kind: "duration",
      tag: "nl",
      duration: () => "packed",
    };
    const factory = valid(core.with(duration, durationFormat)).locale("nl", [pack]).locale("en");

    for (const requested of ["nl-NL", ["nl-NL"]])
      expect(factory.duration({ hours: 2 }).toLocaleString(requested)).toBe("packed");
  });
});
