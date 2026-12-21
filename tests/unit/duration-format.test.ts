import { locales as localesAddon } from "@/addons/locales/index.js";
// cspell:ignore heure mylocale hanidec mymr tibt
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { durationInput } from "./arbitraries.js";
import { checkRatio, unreadableValues } from "./helpers.js";

// NOTE: Installs the duration addon too.
const yuga = core.with(localesAddon, durationFormat);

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
  // NOTE: The fraction in whole nanoseconds, split by integer division.
  const nanoseconds = Math.round((one.milliseconds() % 1) * 1e6);

  return {
    years: one.years(),
    months: one.months(),
    days: one.days(),
    hours: one.hours(),
    minutes: one.minutes(),
    seconds: one.seconds(),
    milliseconds: Math.trunc(one.milliseconds()),
    microseconds: Math.trunc(nanoseconds / 1e3),
    nanoseconds: nanoseconds % 1e3,
  };
};

describe("duration-format addon", () => {
  it("Should install the duration addon, and format in every factory that has it", () => {
    expect(yuga.isDuration(yuga.duration(1))).toBe(true);
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");

    const other = core.with(duration, durationFormat);

    expect(other.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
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
    [durationInput, fc.constantFrom("en", "fr", "de", "ja", "ar"), fc.constantFrom(...styles)],
    { numRuns: 400 }
  )("Should match Intl.DurationFormat for any duration", (input, locale, style) => {
    // NOTE: The global locale, `duration.locale(name)` balances an object's parts again.
    yuga.locale(locale);

    let one: yugaType.Duration<"durationFormat" | "duration">;

    try {
      one = yuga.duration(input);
    } finally {
      yuga.locale("en");
    }

    const result = expected(input, locale, style);

    expect(one.locale()).toBe(locale);

    expect(one.toLocaleString({ style })).toBe(result);
  });

  it("Should carry the sub-millisecond parts", () => {
    for (const ms of [
      8_572_678.37, 7999.9999999, 59_999.9999996, 999.9999996, 86_399_999.9999996, -4999.9999999,
      1.001, 0.29, 4.35, 59_999.999, 12.345678,
    ]) {
      for (const style of <const>["long", "short", "narrow", "digital"]) {
        expect(yuga.duration(ms).toLocaleString({ style })).toBe(
          new Intl.DurationFormat("en", { style }).format(yuga.duration(ms).toTemporal()!)
        );
      }
    }

    expect(yuga.duration(8_572_678.37).toLocaleString({ style: "long" })).toBe(
      "2 hours, 22 minutes, 52 seconds, 678 milliseconds, 370 microseconds"
    );
  });

  it("Should write the documented examples", () => {
    expect(yuga.duration({ hours: 1, minutes: 30 }).toLocaleString({ style: "long" })).toBe(
      "1 hour, 30 minutes"
    );
    expect(yuga.duration(5_400_000).toLocaleString({ style: "digital" })).toBe("1:30:00");
    expect(yuga.duration(5_400_000).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration(90, "minutes").locale("fr").toLocaleString({ style: "long" })).toBe(
      "1 heure et 30 minutes"
    );
  });

  it("Should pass the options to Intl", () => {
    const one = yuga.duration({ hours: 1, seconds: 1, milliseconds: 500 });
    const options = <const>{
      style: "long",
      hoursDisplay: "always",
      minutes: "numeric",
    };

    expect(one.toLocaleString({ style: "digital", fractionalDigits: 2 })).toBe("1:00:01.50");
    expect(one.toLocaleString(options)).toBe(
      new Intl.DurationFormat("en", options).format({
        hours: 1,
        seconds: 1,
        milliseconds: 500,
      })
    );
    expect(one.toLocaleString({ style: <never>"bogus" })).toBe(one.toLocaleString());
  });

  it("Should write a negative duration with one sign", () => {
    expect(yuga.duration(-5_400_000).toLocaleString({ style: "long" })).toBe("-1 hour, 30 minutes");
    expect(yuga.duration(-5_400_000).toLocaleString({ style: "digital" })).toBe("-1:30:00");
    expect(yuga.duration("-PT1H30M").toLocaleString()).toBe("-1 hr, 30 min");
  });

  it("Should write a zero duration the same as Intl", () => {
    expect(yuga.duration(0).toLocaleString()).toBe("");
    expect(yuga.duration({}).toLocaleString({ style: "long" })).toBe("");
    expect(yuga.duration(0).toLocaleString({ style: "digital" })).toBe("0:00:00");
    expect(yuga.duration(0).toLocaleString({ secondsDisplay: "always" })).toBe("0 sec");
  });

  it("Should write fractions of the time parts in the smaller parts", () => {
    expect(yuga.duration(1.5).toLocaleString()).toBe("1 ms, 500 μs");
    expect(yuga.duration({ hours: 1.5 }).toLocaleString()).toBe("1 hr, 30 min");
    expect(yuga.duration("PT0.5S").toLocaleString({ style: "long" })).toBe("500 milliseconds");
  });

  it("Should balance the parts Temporal can't hold from the milliseconds", () => {
    const long = <const>{ style: "long" };

    // NOTE: `toTemporal` is null for these.
    expect(yuga.duration({ days: 1.5 }).toTemporal()).toBeNull();
    expect(yuga.duration({ days: 1.5 }).toLocaleString(long)).toBe("1 day, 12 hours");
    expect(yuga.duration("P1.5D").toLocaleString(long)).toBe("1 day, 12 hours");
    expect(yuga.duration({ weeks: 1.5 }).toLocaleString(long)).toBe("10 days, 12 hours");
    expect(yuga.duration({ hours: 1, minutes: -30 }).toLocaleString(long)).toBe("30 minutes");
    expect(yuga.duration({ hours: -1, minutes: 30 }).toLocaleString(long)).toBe("-30 minutes");
    expect(yuga.duration({ months: 1.5 }).toLocaleString(long)).toBe(
      new Intl.DurationFormat("en", long).format({
        months: 1,
        days: 15,
        hours: 5,
      })
    );
  });

  it("Should be the locale's invalidDate for a duration out of range", () => {
    const nope = { ...yuga.en, name: "nope-range", invalidDate: "Nope" };

    for (const one of [
      yuga.duration(Infinity),
      yuga.duration(-Infinity),
      yuga.duration(2 ** 32 * 365 * 864e5),
      yuga.duration({ hours: 1e20 }),
      yuga.duration({ days: Infinity }),
    ]) {
      expect(one.toLocaleString()).toBe("Invalid Date");
      expect(one.locale(nope).toLocaleString({ style: "digital" })).toBe("Nope");
    }
  });

  it("Should read string parts as numbers", () => {
    const one = yuga.duration(<never>{ hours: "1", minutes: "30" });

    expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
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
    expect(yuga.duration({ weeks: 2, days: 3 }).toLocaleString({ style: "long" })).toBe(
      "2 weeks, 3 days"
    );
    expect(yuga.duration("P2W").toLocaleString({ style: "long" })).toBe("2 weeks");
    expect(yuga.duration(14, "days").toLocaleString({ style: "long" })).toBe("14 days");
    expect(yuga.duration({ minutes: 90 }).toLocaleString()).toBe("90 min");
  });

  it("Should be the locale's invalidDate for an invalid duration", () => {
    expect(yuga.duration("nonsense").toLocaleString()).toBe("Invalid Date");
    expect(yuga.duration(1, <never>"quarter").toLocaleString()).toBe("Invalid Date");
    expect(
      yuga
        .duration("nonsense")
        .locale({ ...yuga.en, name: "nope", invalidDate: "Nope" })
        .toLocaleString()
    ).toBe("Nope");
  });

  it("Should be Invalid Date when the locale has no invalidDate", () => {
    yuga.locales["zz3"] = { ...yuga.en, name: "zz3", invalidDate: undefined };
    expect(yuga.duration(NaN).locale("zz3").toLocaleString()).toBe("Invalid Date");
  });

  it("Should be Invalid Date when the locale is no longer registered", () => {
    const gone = yuga.duration(NaN).locale({ ...yuga.en, name: "zz-gone", invalidDate: "Gone" });

    expect(gone.toLocaleString()).toBe("Gone");

    delete yuga.locales["zz-gone"];

    expect(gone.toLocaleString()).toBe("Invalid Date");
  });

  it("Should fall back to English for locales Intl can't build", () => {
    const one = yuga.duration(5_400_000).locale({ ...yuga.en, name: "x_duration" });

    expect(one.locale()).toBe("x_duration");
    expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
  });

  it("Should fall back to English, not the host's locale, for tags Intl has no data for", () => {
    const format = Intl.DurationFormat.prototype.format;
    const resolved = Intl.DurationFormat.prototype.resolvedOptions;

    for (const name of ["custom", "mylocale"]) {
      const one = yuga.duration(5_400_000).locale({ ...yuga.en, name });

      expect(Intl.DurationFormat.supportedLocalesOf(name)).toEqual([]);
      expect(one.locale()).toBe(name);
      expect(one.toLocaleString({ style: "long" })).toBe("1 hour, 30 minutes");
    }

    // NOTE: The host's default locale is what `Intl` would use, checked through the formatter.
    const used: string[] = [];

    Intl.DurationFormat.prototype.format = function (this: Intl.DurationFormat, value) {
      used.push(resolved.call(this).locale);

      return format.call(this, value);
    };

    try {
      yuga
        .duration(1000)
        .locale({ ...yuga.en, name: "custom" })
        .toLocaleString({ style: "narrow" });
      yuga.duration(1000).locale("fr").toLocaleString({ style: "narrow" });
    } finally {
      Intl.DurationFormat.prototype.format = format;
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

      one.toLocaleString({ style: "narrow", fractionalDigits: 3 });
      one.toLocaleString({ style: "narrow", fractionalDigits: 3 });
      one.clone().toLocaleString({ style: "narrow", fractionalDigits: 3 });
      expect(built).toBe(1);

      one.toLocaleString({ style: "narrow", fractionalDigits: 4 });
      one.locale("fr").toLocaleString({ style: "narrow", fractionalDigits: 3 });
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
        one.toLocaleString(first);
        one.toLocaleString(second);
        expect(built).toBe(2);
        expect(one.toLocaleString(second)).toBe(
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

      one.toLocaleString({ hours: "numeric" });
      expect(one.toLocaleString(<never>{ style: "undefined", hours: "numeric" })).toBe(
        one.toLocaleString()
      );
    });

    it("Should drop every formatter when the cache is full", () => {
      const one = yuga.duration(1000).locale("de");
      const first = <const>{ style: "long", fractionalDigits: 5 };

      one.toLocaleString(first);
      one.toLocaleString(first);
      expect(built).toBe(1);

      // NOTE: 300 other keys, the cache holds 256.
      for (let index = 0; index < 300; index++) {
        const display = (bit: number) => (Math.floor(index / 10) & bit ? "always" : "auto");

        // NOTE: Every index is another combination of the options (10 digits, 32 displays).
        one.toLocaleString({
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
      one.toLocaleString(first);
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
      expect(one.toLocaleString({})).toBe(new original("de-CH").format(parts));
      expect(one.toLocaleString(inherited)).toBe(digital);
      expect(one.toLocaleString(getter)).toBe(digital);
      expect(built).toBe(2);

      // NOTE: `JSON.stringify` writes `NaN` and `Infinity` as `null`, `Intl` reads `null` as 0 and
      // rejects the others (the default options instead).
      one.toLocaleString({ fractionalDigits: <never>null });
      expect(one.toLocaleString({ fractionalDigits: <never>NaN })).toBe(one.toLocaleString());
      expect(one.toLocaleString({ fractionalDigits: <never>Infinity })).toBe(one.toLocaleString());
      // NOTE: The default options' formatter is built once.
      expect(built).toBe(4);

      // NOTE: The order of the keys doesn't matter.
      one.toLocaleString({ style: "narrow", fractionalDigits: 2 });
      one.toLocaleString({ fractionalDigits: 2, style: "narrow" });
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

// NOTE: Arguments of every kind a caller can pass by mistake.
const badArguments: unknown[] = [
  0n,
  10n ** 30n,
  Symbol("x"),
  Object.create(null),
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
  () => 1,
  {},
  [],
  [{ l: "x" }],
  Temporal.Duration.from({ hours: 1 }),
  Temporal.Now.instant(),
  yuga(),
];

/**
 * Every way an argument reaches `format` and `toLocaleString`.
 */
const callsOf = (
  subject: yugaType.Duration<"durationFormat" | "duration">
): ((value: unknown) => unknown)[] => [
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

    for (const options of [
      one,
      yuga(),
      Temporal.Duration.from({ hours: 1 }),
      1,
      { style: "bogus" },
      { fractionalDigits: Infinity },
    ]) {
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

    expect(one.format(<never>101)).toBe(one.format());
    expect(one.format(<never>0n)).toBe(one.format());
    expect(one.format("h".repeat(30))).toBe("1".padStart(21, "0"));
  });
});

const ninety = () => yuga.duration(5_400_000);

const unit = (name: string) => ({ toString: () => name });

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

      for (const locale of locales)
        for (const style of styles) for (const nu of systems) keys.push([locale, style, nu]);

      const expected = ([locale, style, numberingSystem]: (typeof keys)[number]) =>
        new Intl.DurationFormat(locale, { style, numberingSystem }).format({
          hours: 1,
          minutes: 30,
        });
      const actual = ([locale, style, numberingSystem]: (typeof keys)[number]) =>
        one.locale(locale).toLocaleString({ style, numberingSystem });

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
      expect(one.format("h m s", { trim: "large", stopTrim: ["m", <never>unit("h")] })).toBe("0 1");
      expect(one.format("h m s", { trim: "large", stopTrim: [<never>["h"], "m"] })).toBe("0 1");
      expect(ninety().format("h m s", { trim: <never>["m", "all"] })).toBe("1 30");
      expect(ninety().format("h m s", { trim: <never>"mall" })).toBe("1 30 0");
      expect(ninety().format("h m s", { trim: <never>["large", "small"] })).toBe("1 30");
    });

    it("Should read the template of a function that doesn't return a string as the default", () => {
      const one = ninety();

      for (const returned of [5, null, undefined, {}, ["h"]])
        expect(one.format(<never>(() => returned))).toBe(one.format());

      expect(one.format(() => "h")).toBe("1");
    });

    it("Should take a locale that is a string only", () => {
      const one = ninety().locale("de");

      for (const userLocale of [5, true, {}, ["fr"], null])
        expect(one.format("h", 1, { userLocale: <never>userLocale })).toBe("1,5");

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

    it("Should print nothing for an invalid duration under the minimum, in every rounding mode", () => {
      const invalid = yuga.duration(NaN);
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

      // NOTE: Deliberately not moment-duration-format's, it prints "0" for an invalid duration that
      // isn't cut. An invalid duration has no size: `trim: "final"` drops its only unit.
      for (const roundingMode of modes) {
        expect(invalid.format("s", { trim: "final", minValue: 1, roundingMode })).toBe("");
        // NOTE: A valid zero is under the minimum.
        expect(yuga.duration(0).format("s", { trim: "final", minValue: 1, roundingMode })).toBe(
          "< 1"
        );
      }

      expect(invalid.format("s", { trim: "final", minValue: 1 })).toBe("");
      expect(invalid.format("s", { trim: "final", minValue: 0, roundingMode: "ceil" })).toBe("");
      expect(invalid.format("s", { trim: "final", roundingMode: "ceil" })).toBe("");
      expect(invalid.format("s", { trim: false, minValue: 1 })).toBe("0");
    });
  });
});

const text = (value: object): string =>
  (<{ toLocaleString(locale: string): string }>value).toLocaleString("en");

describe("durationFormat isolation between factories", () => {
  it("leaves the durations of an earlier factory and of the root unformatted", () => {
    const earlier = core.with(duration);
    const formatted = earlier.with(durationFormat);
    const other = core.with(duration);
    const input = 5_400_000;

    expect(text(formatted.duration(input))).toBe("1 hr, 30 min");
    expect(formatted.duration(input).format("h:mm")).toBe("1:30");
    expect(text(earlier.duration(input))).toBe("[object Object]");
    expect(text(other.duration(input))).toBe("[object Object]");
    expect(earlier.duration(input).format).not.toBe(formatted.duration(input).format);
    expect(other.duration(input).format).not.toBe(formatted.duration(input).format);
    expect(text(core.with(duration).duration(input))).toBe("[object Object]");
  });

  it("keeps the formatting on the durations a formatted duration makes", () => {
    const formatted = core.with(durationFormat);
    const made = formatted.duration(3_600_000).add(1_800_000);

    expect(made.format("h:mm")).toBe("1:30");
    expect(made.clone().format("h:mm")).toBe("1:30");
    expect(made.subtract(1_800_000).locale("en").format("h:mm")).toBe("1:00");
  });
});

describe("format arguments that can't be read", () => {
  it("are ignored, and a template function that throws is the default template", () => {
    const hour = yuga.duration({ hours: 1 });

    for (const value of unreadableValues() as never[]) {
      expect(hour.format(<never>value)).toBe(hour.format());
    }

    expect(
      hour.format(() => {
        throw new Error("template");
      })
    ).toBe(hour.format());
  });
});

describe("a trim that can't be read", () => {
  it("is no trim, and settings that throw on a read are none", () => {
    const hour = yuga.duration({ hours: 25 });
    const { proxy, revoke } = Proxy.revocable([], {});

    revoke();

    expect(hour.format({ trim: <never>proxy })).toBe(hour.format());
    expect(() =>
      hour.format({
        trim: <never>new Proxy([], {
          get() {
            throw new Error("trim");
          },
        }),
      })
    ).not.toThrow();
  });
});
