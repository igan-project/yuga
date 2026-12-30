// cspell:ignore gener nothing tháng marzo
// cspell:ignore pagi siang malam
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { locales } from "@/addons/locales/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { yuga as plain, type yuga as yugaType } from "@/index.js";
import { test } from "@fast-check/vitest";
import dayjs from "dayjs";
import dayjsCustomParseFormat from "dayjs/plugin/customParseFormat.js";
import * as fc from "fast-check";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { stubSystemZone } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

dayjs.extend(dayjsCustomParseFormat);

// NOTE: Every other test file that parses formats installs the addon. This one starts with
// core only, the later blocks use a factory with the addon ("Names that don't match" a second
// one too, the oracle of the names before they were bounded).

/**
 * An instance read in full: valid, its epoch and its default format.
 */
const read = (instance: yugaType.Yuga<"format">) => [
  instance.isValid(),
  instance.valueOf(),
  instance.format(),
];

// NOTE: Typed with the addon, it is what this block calls without: the types only take a format
// with it, and the runtime is core's.
const formatted = valid(plain.with(formatAddon));
const base = <yugaType.Factory<"format" | "customParseFormat"> & typeof formatted>formatted;

describe("core without custom-parse-format", () => {
  // NOTE: Each instance is read in full while the file is collected, before any test runs.
  const invalid = [
    () => base("15/05/2024", "DD/MM/YYYY"),
    () => base("15 mai 2024", "D MMMM YYYY", "fr"),
    () => base("2024-05-15", "YYYY-MM-DD", true),
    () => base("2024-05-15", "YYYY-MM-DD", "fr", true),
    () => base("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]),
    () => base("2024-05-15", []),
    () => base("2024-05-15", { format: "YYYY-MM-DD" }),
    () => base.utc("2024-05-15", "YYYY-MM-DD"),
    () => base.tz("2024-05-15 10:20", "YYYY-MM-DD HH:mm", "Asia/Tokyo"),
    // NOTE: The ISO format is a format too, it doesn't fall back to format-less parsing.
    () => base("2024-05-15T10:20:30Z", "YYYY-MM-DDTHH:mm:ssZ"),
  ].map((create) => read(checked(create())));
  const texts = [
    base.with(locales)("15 mai 2024", "D MMMM YYYY", "fr"),
    base.utc("2024-05-15", "YYYY-MM-DD"),
    base.tz("2024-05-15", "YYYY-MM-DD", "Asia/Tokyo"),
  ].flatMap((date) => [date.isValid(), checked(date).localeName, checked(date).timeZoneId]);
  const api = {
    parseFormatted: base.$.parseFormatted,
    parseTokens: base.$.parseTokens,
    tokensMap: "tokensMap" in base.$,
    parseTwoDigitYear: "parseTwoDigitYear" in base.$,
  };
  const formatLess = [
    base("2024-05-15").valueOf(),
    base("2024-05-15 10:20:30.5").valueOf(),
    base("2024-05-15T10:20:30Z").valueOf(),
    base("2024-05-15T10:20:30+02:00").valueOf(),
    base("Wed, 15 May 2024 10:20:30 GMT").valueOf(),
    base("2024-05-15", { utc: true }).valueOf(),
    base.tz("2024-05-15 10:20", "Asia/Tokyo").valueOf(),
    checked(base("2024-05-15")).format("DD/MM/YYYY"),
  ];
  const notStrings = [base(0, "YYYY").valueOf(), base(new Date(5), "YYYY").valueOf()];

  // NOTE: localized-format without custom-parse-format.
  const withLocalized = valid(base.with(localizedFormat));
  const localized = [
    withLocalized("05/15/2024", "L").isValid(),
    withLocalized("2024-05-15").format("L"),
  ];

  it("should make strings with a format invalid, never throw", () => {
    for (const values of invalid) expect(values).toEqual([false, NaN, "Invalid Date"]);
  });

  it("should have no texts for an invalid instance", () => {
    expect(texts).toEqual(Array.from({ length: 3 }, () => [false, null, null]).flat());
  });

  it("should leave the format API off base.$", () => {
    expect(api.parseFormatted).toBeUndefined();
    expect(api.parseTokens).toBeUndefined();
    expect(api.tokensMap).toBe(false);
    expect(api.parseTwoDigitYear).toBe(false);
  });

  it("should keep format-less parsing in core", () => {
    expect(formatLess).toEqual([
      new Date(2024, 4, 15).getTime(),
      new Date(2024, 4, 15, 10, 20, 30, 500).getTime(),
      Date.UTC(2024, 4, 15, 10, 20, 30),
      Date.UTC(2024, 4, 15, 8, 20, 30),
      NaN, // RFC 2822 parses only with the rfc2822 addon
      Date.UTC(2024, 4, 15),
      Date.UTC(2024, 4, 15, 1, 20),
      "15/05/2024",
    ]);
  });

  it("should ignore the format of values that aren't strings", () => {
    expect(notStrings).toEqual([0, 5]);
  });

  it("should keep localized formats invalid when parsing, and formatting them", () => {
    expect(localized).toEqual([false, "05/15/2024"]);
  });
});

const yuga = valid(base.with(customParseFormat, locales));

/**
 * A parse token of a week of `length` digits, counted from January 1st.
 */
const week = (length: number): NonNullable<typeof yuga.$.parseTokens>[string] => [
  `(\\d{${length}})`,
  (wall, raw) => {
    wall[2]! += (+raw - 1) * 7;
  },
];

describe("core with custom-parse-format", () => {
  it("should read the same strings once installed", () => {
    expect(yuga("15/05/2024", "DD/MM/YYYY").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    expect(yuga("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]).valueOf()).toBe(
      new Date(2024, 4, 15).getTime()
    );
    expect(yuga("2024-02-30", "YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15", "YYYY-MM-DD").valueOf()).toBe(Date.UTC(2024, 4, 15));
    expect(yuga.tz("2024-05-15 10:20", "YYYY-MM-DD HH:mm", "Asia/Tokyo").valueOf()).toBe(
      Date.UTC(2024, 4, 15, 1, 20)
    );
    // NOTE: localized-format's `parseFormat` applies to the formats of the factory.
    expect(yuga.with(localizedFormat)("05/15/2024", "L").valueOf()).toBe(
      new Date(2024, 4, 15).getTime()
    );
    expect(yuga.$.tokensMap["YYYY"]).toBe("([+-]\\d{6}|\\d{4})");
    expect(yuga.$.parseTwoDigitYear("69")).toBe(1969);
  });

  it("should read tokens that addons add with parseTokens", () => {
    (yuga.$.parseTokens ??= {})["QQ"] = [
      "(\\d{2})",
      (wall, raw) => {
        wall[1] = (+raw - 1) * 3;
      },
    ];

    expect(yuga("2024 03", "YYYY QQ").valueOf()).toBe(new Date(2024, 6, 1).getTime());

    // NOTE: They don't replace the built-in tokens.
    yuga.$.parseTokens["MM"] = ["(x)", () => {}];

    expect(yuga("2024/05", "YYYY/MM").month).toBe(5);
    delete yuga.$.parseTokens["MM"];
  });

  it("should not let a custom token replace a built-in one in a format of its own", () => {
    const parseTokens = (yuga.$.parseTokens ??= {});

    // NOTE: A format no other test has used, formats are compiled once.
    parseTokens["MM"] = ["(x)", () => {}];
    parseTokens["DD"] = [
      "(x)",
      (wall) => {
        wall[2] = 28;
      },
    ];

    try {
      const day = yuga("11~2024~09 built-in", "MM~YYYY~DD [built-in]");

      expect(day.month).toBe(11);
      expect(day.day).toBe(9);
    } finally {
      delete parseTokens["MM"];
      delete parseTokens["DD"];
    }
  });

  it("should read text in brackets as text, even when a token has the same name with the brackets", () => {
    const tokensMap = <Record<string, string>>yuga.$.tokensMap;

    tokensMap["[Rb]"] = "(\\d)";

    try {
      expect(yuga("2024 Rb 3", "YYYY [Rb] M").valueOf()).toBe(new Date(2024, 2, 1).getTime());
    } finally {
      delete tokensMap["[Rb]"];
    }
  });

  it("should read a custom token that has a pattern and nothing to apply", () => {
    const parseTokens = (yuga.$.parseTokens ??= {});

    parseTokens["RR"] = <never>["(\\d)"];

    try {
      // NOTE: Matched and read as nothing, the month is the one before it.
      expect(yuga("2024 3 5", "YYYY M RR").valueOf()).toBe(new Date(2024, 2, 1).getTime());
    } finally {
      delete parseTokens["RR"];
    }
  });

  it("should read the right format after many others were used", () => {
    const day = new Date(2024, 4, 15).getTime();

    // NOTE: More formats than are kept, in turn with two that are used all along. 2100 must stay
    // above the cache cap, or nothing is ever evicted.
    for (let index = 0; index < 2100; index++) {
      expect(yuga("2024-05-15", "YYYY-MM-DD").valueOf()).toBe(day);
      expect(yuga(`15 ${index}`, `DD [${index}]`).day).toBe(15);
      expect(yuga("15/05/2024", "DD/MM/YYYY").valueOf()).toBe(day);
    }
  });

  it("should match a token added to tokensMap and read nothing out of it", () => {
    const tokensMap = <Record<string, string>>yuga.$.tokensMap;

    tokensMap["R"] = "(\\d)";

    // NOTE: The text is matched, no field is written (the same as `ddd`'s date).
    expect(yuga("2024 5 3", "YYYY R M").valueOf()).toBe(new Date(2024, 2, 1).getTime());

    delete tokensMap["R"];
  });

  it("should read longer tokens first, whatever order they were added in", () => {
    const expected = new Date(2024, 0, 1 + 14 * 7).getTime();
    const parseTokens = (yuga.$.parseTokens ??= {});

    // NOTE: A format of its own for each order, formats are compiled once.
    parseTokens["E"] = week(1);
    parseTokens["EE"] = week(2);

    expect(yuga("2024 15", "YYYY EE").valueOf()).toBe(expected);
    expect(yuga("2024 3", "YYYY E").valueOf()).toBe(new Date(2024, 0, 15).getTime());

    delete parseTokens["E"];
    delete parseTokens["EE"];
    parseTokens["EE"] = week(2);
    parseTokens["E"] = week(1);

    expect(yuga("2024-15", "YYYY-EE").valueOf()).toBe(expected);
    expect(yuga("2024-3", "YYYY-E").valueOf()).toBe(new Date(2024, 0, 15).getTime());

    delete parseTokens["E"];
    delete parseTokens["EE"];
  });

  it("should read a built-in token before a shorter custom one that shares its prefix", () => {
    const parseTokens = (yuga.$.parseTokens ??= {});

    parseTokens["YYY"] = [
      "(\\d{3})",
      (wall, raw) => {
        wall[0] = 2000 + +raw;
      },
    ];
    parseTokens["DD"] = ["(x)", () => {}];
    parseTokens[""] = ["()", () => {}];

    expect(yuga("2024|05", "YYYY|MM").valueOf()).toBe(new Date(2024, 4, 1).getTime());
    expect(yuga("024|05", "YYY|MM").valueOf()).toBe(new Date(2024, 4, 1).getTime());
    // NOTE: The built-in tokens still win, and an empty name is ignored.
    expect(yuga("2024-05-15", "YYYY-MM-DD").valueOf()).toBe(new Date(2024, 4, 15).getTime());

    delete parseTokens["YYY"];
    delete parseTokens["DD"];
    delete parseTokens[""];
  });

  it("should match the names of tokens with regex characters as written", () => {
    const quarter: NonNullable<typeof yuga.$.parseTokens>[string] = [
      "(\\d)",
      (wall, raw) => {
        wall[1] = (+raw - 1) * 3;
      },
    ];

    for (const name of ["+", "(", "*q", "q.", "q|"]) {
      (yuga.$.parseTokens ??= {})[name] = quarter;

      expect(yuga("2024 3", `YYYY ${name}`).valueOf()).toBe(new Date(2024, 6, 1).getTime());
    }

    // NOTE: `q.` is a `q` and a dot, other text stays literal.
    expect(yuga("2024 q-", "YYYY q-").valueOf()).toBe(new Date(2024, 0, 1).getTime());
    expect(yuga("2024 3-", "YYYY q-").isValid()).toBe(false);

    for (const name of ["+", "(", "*q", "q.", "q|"]) delete yuga.$.parseTokens![name];
  });

  it("should parse more formats than it caches", () => {
    const expected = new Date(2024, 4, 15, 10, 20).getTime();

    // NOTE: 1000 formats are cached, a full cache drops all of them.
    expect(yuga("first 15/05/2024", "[first] DD/MM/YYYY").valueOf()).toBe(expected - 372e5);

    for (let pass = 0; pass < 2; pass += 1) {
      for (let index = 0; index < 2500; index += 1) {
        expect(
          yuga(`order ${index} 2024-05-15 10:20`, `[order ${index}] YYYY-MM-DD HH:mm`).valueOf()
        ).toBe(expected);
        // NOTE: Used while the cache fills, it's dropped and compiled again.
        expect(yuga("15 May 2024 10:20", "D MMMM YYYY HH:mm").valueOf()).toBe(expected);
      }
    }

    expect(yuga("first 15/05/2024", "[first] DD/MM/YYYY").valueOf()).toBe(expected - 372e5);
    expect(yuga("2024-05-15", "YYYY-MM-DD", true).isValid()).toBe(true);
  });

  it("should read the week tokens of weeks, installed after it", () => {
    const withWeeks = valid(yuga.with(weeks));

    expect(withWeeks("2024 W20", "YYYY [W]ww").valueOf()).toBe(new Date(2024, 4, 13).getTime());
    expect(withWeeks("2024 20", "YYYY w", "en-gb").format("YYYY-MM-DD")).toBe("2024-05-13");
  });
});

describe("Bad input", () => {
  it("should be invalid for a format too long to compile", () => {
    expect(yuga("2024", "Y".repeat(1e6)).isValid()).toBe(false);
    // NOTE: The engine compiles a regex when it first runs it.
    expect(yuga("2020-01-01", "YYYY-MM-DD".repeat(5e4)).isValid()).toBe(false);
  });
});

describe("Names that don't match", () => {
  // NOTE: Unbounded, a format that failed backtracked through every way to share the words between
  // its names: quadratic in the length of the string with two names, cubic with three (a second for
  // 4000 words). These took minutes.
  it("should be invalid at once for many words", () => {
    expect(yuga("a ".repeat(1e5), "dddd A H").isValid()).toBe(false);
    expect(yuga("a ".repeat(1e4), "dddd A dd H").isValid()).toBe(false);
    expect(yuga("a".repeat(1e5), "MMMMMMMM YYYY").isValid()).toBe(false);
    expect(yuga("a".repeat(1e5), "ddddA YYYY").isValid()).toBe(false);
  });

  // NOTE: The names of the locale (`es`'s meridiem is "p. m." in some engines, "p.m." in others).
  // Each format has a date: without one, the date is today's, and strict mode fails when today
  // isn't the day the name says.
  it("should read names of more than one word", () => {
    for (const [locale, format] of [
      ["es", "dddd YYYY-MM-DD h A"],
      ["he", "ddd YYYY-MM-DD"],
    ] as const) {
      const date = yuga("2024-05-12T15:00").locale(locale);

      expect(yuga(date.format(format), format, locale, true).format(format)).toBe(
        date.format(format)
      );
    }
  });

  // NOTE: As in Day.js, a weekday with no date doesn't move the date (Moment moves it to that weekday
  // of the current week): it stays today, and strict mode rejects a weekday that isn't today's.
  it("should keep today's date for a weekday with no date", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 14, 12) });
    onTestFinished(() => {
      vi.useRealTimers();
    });

    // NOTE: The names are the locale's, its meridiem differs between engines (see above).
    const [monday, tuesday] = ["2026-12-14T15:00", "2026-12-15T15:00"].map((date) =>
      yuga(date).locale("es").format("dddd h A")
    );

    expect(yuga(tuesday, "dddd h A", "es").format("YYYY-MM-DD HH:mm")).toBe("2026-12-14 15:00");
    expect(yuga(tuesday, "dddd h A", "es", true).isValid()).toBe(false);
    expect(yuga(monday, "dddd h A", "es", true).format("YYYY-MM-DD HH:mm")).toBe(
      "2026-12-14 15:00"
    );
  });

  it("should ignore text after a name that ends the format", () => {
    expect(yuga("2024-05-15 10:00 PM UTC", "YYYY-MM-DD hh:mm A").format("YYYY-MM-DD HH:mm")).toBe(
      "2024-05-15 22:00"
    );
    expect(yuga("2024-05-13 Monday morning", "YYYY-MM-DD dddd").format("YYYY-MM-DD")).toBe(
      "2024-05-13"
    );
    // NOTE: The 5 words a name reads, the name is the first.
    expect(yuga("2024-05-13 Monday a b c d e", "YYYY-MM-DD dddd").isValid()).toBe(true);
    expect(yuga("10:00 AM UTC", "hh:mm A", true).isValid()).toBe(false);
    expect(yuga("2024-05-13 morning Monday", "YYYY-MM-DD dddd").isValid()).toBe(false);
    // NOTE: Not before a literal of the format.
    expect(yuga("10:00 AM UTC!", "hh:mm A[!]").isValid()).toBe(false);
  });

  /**
   * A word of a name, and the names of a string, before they were bounded (the oracle).
   */
  const letters = "[^\\d\\s\\-_:/,()]";
  const unbounded: Record<string, string> = {
    MMMM: `(\\d?${letters}+)`,
    MMM: `(\\d?${letters}+)`,
    ...Object.fromEntries(
      ["dddd", "ddd", "dd", "A", "a"].map((token) => [token, `(${letters}+(?:\\s${letters}+)*)`])
    ),
  };

  /**
   * A factory of its own with the unbounded names: the formats it compiles are cached apart.
   *
   * NOTE: A tuple: `with(addon)` is cached, and its `$` is shared by every factory made from it.
   */
  const oracle = valid(base.with(<never>[customParseFormat, undefined]));

  Object.assign(oracle.$, { tokensMap: { ...oracle.$.tokensMap, ...unbounded } });

  /**
   * The epoch of a string in a format, with the unbounded names.
   */
  const before = (input: string, format: string, locale: string, strict: boolean) =>
    oracle(input, format, locale, strict).valueOf();

  /**
   * Whether a string is within the bounds: no word past 64 characters, no 6 words in a row.
   */
  const bounded = (input: string) =>
    !RegExp(`${letters}{65}|(?:${letters}+\\s){5}${letters}`).test(input);

  // NOTE: Noise put into a string that a date formats to: names, words of any length and spaces.
  const noise = fc.oneof(
    fc.constantFrom("Monday", "Mon", "sunday", "May", "jan", "AM", "pm", "a. m.", "יום א׳", "שבת"),
    fc.constantFrom("15", " ", " ", "  ", ", ", "-", "\t"),
    fc.string({ unit: fc.constantFrom("a", "Z", "é", ".", "1"), minLength: 1, maxLength: 70 }),
    fc.string({ unit: fc.constantFrom("a", " "), maxLength: 30 })
  );
  const token = fc.constantFrom(
    "dddd",
    "ddd",
    "dd",
    "A",
    "a",
    "MMMM",
    "MMM",
    "YYYY",
    "MM",
    "DD",
    "D",
    "Do",
    "H",
    "h",
    "mm"
  );
  const separator = fc.constantFrom("", " ", " ", ", ", "-", ":", "[de] ");

  // NOTE: Every string reads the same as before when its names are within the bounds, and so does
  // every string that was valid (a name past the bounds was never one of the locale's).
  test.prop(
    [
      fc.array(fc.tuple(token, separator), { minLength: 1, maxLength: 4 }),
      fc.integer({ min: -2e12, max: 4e12 }),
      fc.array(fc.tuple(fc.nat(), noise), { maxLength: 3 }),
      fc.constantFrom("", "", " UTC", " morning", " a b", " x y z", "!"),
      fc.constantFrom("en", "es", "he"),
      fc.boolean(),
    ],
    { numRuns: 1000 }
  )(
    "should read every string the same as before",
    (parts, epoch, noises, after, locale, strict) => {
      // NOTE: The last separator goes half the time, the format ends with a token.
      const format = parts
        .flat()
        .join("")
        .slice(0, epoch % 2 ? undefined : -parts.at(-1)![1].length || undefined);
      let input = yuga(epoch).locale(locale).format(format) + after;

      for (const [at, text] of noises) {
        const index = at % (input.length + 1);

        input = input.slice(0, index) + text + input.slice(index);
      }

      const expected = before(input, format, locale, strict);
      const actual = yuga(input, format, locale, strict).valueOf();

      // NOTE: The oracle has the same code (a name that ends the format reads fewer of its words
      // too), only the patterns differ.
      if (bounded(input) || expected === expected) expect(actual).toBe(expected);
    }
  );

  // NOTE: Every engine's names (`Intl`'s differ), within the bounds.
  it.each(
    "af am ar az be bg bn bs ca cs da de dz el en es et eu fa fi fil fr ga he hi hr hu hy id is it ja ka kk km kn ko ky ln lo lt lv mk ml mn mr ms my nb ne nl pa pl ps pt ro ru si sk sl sq sr sv sw ta te th tr uk ur uz vi zh zh-Hant zu".split(
      " "
    )
  )("should read the names of %s the same as before", (locale) => {
    for (const [format, step, count] of [
      ["dddd YYYY-MM-DD", 864e5, 7],
      ["ddd YYYY-MM-DD", 864e5, 7],
      ["dd YYYY-MM-DD", 864e5, 7],
      ["YYYY-MM-DD hh A", 36e5, 24],
      ["MMMM D YYYY", 2592e6, 12],
      ["MMM D YYYY", 2592e6, 12],
    ] as const) {
      for (let at = 0; at < count; at += 1) {
        const input = yuga(Date.UTC(2024, 0, 1) + at * step)
          .locale(locale)
          .format(format);

        expect([input, yuga(input, format, locale, true).valueOf()]).toEqual([
          input,
          before(input, format, locale, true),
        ]);
      }
    }
  });
});

let meridiems = 0;

/**
 * A locale with a meridiem of its own, defined under a name of its own (`define` is global).
 */
const loc = (meridiem: NonNullable<yugaType.Locale["meridiem"]>): string => {
  const name = `mx-${meridiems++}`;

  yuga.define({
    locales: { [name]: { name, months: [], weekdays: [], ordinal: String, meridiem } },
  });

  return name;
};
describe("Meridiem and optional-token gaps", () => {
  const mx = loc((hour, _, lower) =>
    lower ? (hour < 12 ? "morn" : "eve") : hour < 12 ? "AM!" : "PM!"
  );

  it("should read the lowercase meridiem the locale writes for the a token", () => {
    expect(yuga("2024-05-15T17:00").locale(mx).format("h a")).toBe("5 eve");
    expect(yuga("5 eve", "h a", mx).isValid()).toBe(true);
    expect(yuga("5 eve", "h a", mx).hour).toBe(17);
    expect(yuga("5 morn", "h a", mx).hour).toBe(5);
  });

  it("should read the meridiem of the A token and keep the two cases apart", () => {
    expect(yuga("5 PM!", "h A", mx).hour).toBe(17);
    expect(yuga("5 eve", "h A", mx).isValid()).toBe(false);
    expect(yuga("5 PM!", "h a", mx).isValid()).toBe(false);
  });

  it("should treat a period that starts at 11 as the afternoon", () => {
    const id = loc((hour) => (hour < 11 ? "pagi" : hour < 15 ? "siang" : "malam"));

    expect(yuga("11 siang", "h A", id).hour).toBe(11);
  });

  it("should read a two-word meridiem followed by more words", () => {
    const es = loc((hour) => (hour < 12 ? "a. m." : "p. m."));

    expect(yuga("5 p. m. foo bar", "h A", es).hour).toBe(17);
  });

  it("should give an optional group of a parse token an empty string", () => {
    const seen: string[] = [];

    (yuga.$.parseTokens ??= {})["EEE"] = ["(\\d)?", (_word, raw) => void seen.push(raw)];
    try {
      expect(yuga("2024-05-15 ", "YYYY-MM-DD EEE").isValid()).toBe(true);
      expect(seen).toEqual([""]);
    } finally {
      delete yuga.$.parseTokens["EEE"];
    }
  });

  it("should drop extra words only after the last token", () => {
    expect(yuga("Monday foo at 5", "dddd [at] H").isValid()).toBe(false);
  });
});

describe("The cached system time zone", () => {
  it("should default to today's date in the zone core cached, not the live one", () => {
    stubSystemZone("Pacific/Kiritimati");
    vi.useFakeTimers({ now: Date.UTC(2024, 5, 15, 12) });
    onTestFinished(() => {
      vi.useRealTimers();
    });

    // NOTE: It is already June 16th at +14:00.
    expect(yuga("10:00", "HH:mm").format("YYYY-MM-DD HH:mm")).toBe("2024-06-16 10:00");
  });
});

describe("A factory of formats passed to map", () => {
  it("should not read the index as a format", () => {
    const values = ["2024-01-01", "2024-02-02", "2024-03-03"];

    expect(values.map(yuga).map((instance) => checked(instance).format("YYYY-MM-DD"))).toEqual(
      values
    );
    expect(values.map(yuga.utc).map((instance) => checked(instance).format("YYYY-MM-DD"))).toEqual(
      values
    );
  });
});

describe("A zero month or day read by a format", () => {
  const zeros = valid(plain.with(customParseFormat, formatAddon));

  it.each([
    ["2024-00-10", "YYYY-MM-DD"],
    ["2024-05-00", "YYYY-MM-DD"],
    ["1970-00-00", "YYYY-MM-DD"],
    ["2024-0-0", "YYYY-M-D"],
    ["24-00-10", "YY-MM-DD"],
    ["2024 00", "YYYY DD"],
    ["00/10/2024", "MM/DD/YYYY"],
    ["00-10", "MM-DD"],
    ["05-00", "MM-DD"],
    ["00-00", "MM-DD"],
    ["00", "MM"],
    ["00", "DD"],
  ])("should be the first, or today's without a year, for %s as %s, as Day.js", (text, format) => {
    vi.useFakeTimers({ now: new Date(2026, 11, 14, 12) });
    onTestFinished(() => void vi.useRealTimers());

    expect(zeros(text, format).format("YYYY-MM-DD")).toBe(dayjs(text, format).format("YYYY-MM-DD"));
    expect(zeros(text, format, true).isValid()).toBe(false);
  });

  it("should be the first for an ordinal day too", () => {
    expect(zeros("2024 0th", "YYYY Do").format("YYYY-MM-DD")).toBe("2024-01-01");
    expect(zeros("2024 0th", "YYYY Do", true).isValid()).toBe(false);
  });

  it("should read MySQL's empty date as the first day of the year 0", () => {
    const instance = zeros("0000-00-00", "YYYY-MM-DD");

    expect([instance.year, instance.month, instance.day]).toEqual([0, 1, 1]);
    expect(zeros("0000-00-00", "YYYY-MM-DD", true).isValid()).toBe(false);
  });
});

const isoDay = (instance: yugaType.Yuga<"format">) => instance.format("YYYY-MM-DD");

describe("Names with spaces, digits or a hyphen", () => {
  const named = valid(plain.with(locales, formatAddon, customParseFormat, localizedFormat));

  it.each([
    ["ar-IQ", "D MMMM YYYY"],
    ["ca", "D MMMM YYYY"],
    ["ca", "LLL"],
    ["gd", "LL"],
    ["mn", "LLLL"],
    ["vi", "D MMM YYYY"],
    ["vi", "llll"],
    ["yo", "lll"],
    ["pt", "LLLL"],
    ["ja", "D MMM YYYY"],
    ["ko", "MMM D, YYYY"],
    ["lt", "D MMM YYYY"],
    ["lt", "lll"],
    ["bg", "ll"],
  ])("should read back what %s writes with %s", (tag, format) => {
    const months = Array.from({ length: 12 }, (_, month) =>
      named(new Date(2024, month, 5, 14)).locale(tag)
    );
    expect(months.map((date) => isoDay(named(date.format(format), format, tag, true)))).toEqual(
      months.map(isoDay)
    );
  });

  it("should read them in either case", () => {
    expect(named("5 DE GENER 2024", "D MMMM YYYY", "ca").format("YYYY-MM-DD")).toBe("2024-01-05");
    expect(named("5 tháng 10 2024", "D MMMM YYYY", "vi").format("YYYY-MM-DD")).toBe("2024-10-05");
  });

  it("should check the text in the locale registered under the given key", () => {
    const months = Array.from({ length: 12 }, (_, month) => `Moon ${month + 1}`);
    const format = "D MMMM YYYY";

    named.define({ locales: { mine: { ...named.locales["en"]!, months } } });

    const text = named("2024-09-15").locale("mine").format(format);
    const mine = named.locale("mine");

    expect(text).toBe("15 Moon 9 2024");
    expect(isoDay(named(text, format, "MINE", true))).toBe("2024-09-15");
    expect(isoDay(mine(text, format, true))).toBe("2024-09-15");
    expect(named(text.toLowerCase(), format, "mine", true).isValid()).toBe(false);
    expect(named(text, format, "en", true).isValid()).toBe(false);
  });

  // NOTE: A locale defined again is a new one, with the names of the second definition.
  const readAfterDefining = (name: string) => {
    const months = Array.from({ length: 12 }, (_, month) => `${name} ${month + 1}`);

    named.define({
      locales: {
        "redefined-names": { name: "redefined-names", months, weekdays: [], ordinal: String },
      },
    });

    return ["first moon", "later moon"].map((moon) =>
      named(`5 ${moon} 2 2024`, "D MMMM YYYY", "redefined-names").isValid()
    );
  };

  it("should read the names of a locale defined again", () => {
    expect([readAfterDefining("first moon"), readAfterDefining("later moon")]).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it("should not read a name of no month", () => {
    expect(named("5 de nothing 2024", "D MMMM YYYY", "ca").isValid()).toBe(false);
  });
});

describe("A list of formats and text after a format", () => {
  const listed = valid(plain.with(customParseFormat));
  const show = (input: string, formats: string[], strict = false) =>
    listed(input, formats, strict).format("YYYY-MM-DD HH:mm");
  const date = "M/D/YYYY";
  const both = "M/D/YYYY h:mm A";

  it.each([[[date, both]], [[both, date]]])(
    "prefers the format that reads the whole text: %j",
    (formats) => {
      expect(show("3/4/2026 2:05 PM", formats)).toBe("2026-03-04 14:05");
      expect(show("  ", formats)).toBe("Invalid Date");
    }
  );

  it("takes the first of those that read it whole, else the first that parses", () => {
    expect(show("3/4/2026", ["D/M/YYYY", date])).toBe("2026-04-03 00:00");
    expect(show("3/4/2026 at noon", ["D/M/YYYY", date])).toBe("2026-04-03 00:00");
    expect(show("3/4/2026 2:05 PM", ["D/M/YYYY", date])).toBe("2026-04-03 00:00");
  });

  it("does not count words a meridiem swallows as read", () => {
    const short = "YYYY-MM-DD h:mm A";
    const zoned = `${short} Z`;
    const utc = Date.UTC(2026, 2, 4, 14, 5);

    for (const formats of [
      [short, zoned],
      [zoned, short],
    ]) {
      expect(listed("2026-03-04 2:05 PM Z", formats).valueOf()).toBe(utc);
    }

    expect(listed("10:00 AM UTC", ["hh:mm A", "hh:mm A [UTC]"]).format("HH:mm")).toBe("10:00");
  });

  it("ignores trailing whitespace, leading whitespace doesn't parse", () => {
    expect(show("3/4/2026  \n", ["D/M/YYYY", date])).toBe("2026-04-03 00:00");
    expect(show("  3/4/2026", ["D/M/YYYY", date])).toBe("Invalid Date");
  });

  it.each([
    ["fr", "1er mars 2026"],
    ["es", "1º marzo 2026"],
    ["es", "4º marzo 2026"],
  ])("reads the whole of a %s ordinal: %s", async (tag, text) => {
    const local = await listed.locale(tag);
    const formats = ["Do", "Do MMMM YYYY"];
    const day = text.startsWith("4") ? 4 : 1;

    for (const list of [formats, formats.toReversed()]) {
      expect(local(text, list).valueOf()).toBe(new Date(2026, 2, day).getTime());
    }
  });

  it("passes over a whole match of an invalid date", () => {
    expect(show("15 Foo", ["D MMM", "D"])).toBe(show("15", ["D"]));
  });

  it("keeps the first that parses with strict parsing", () => {
    expect(show("3/4/2026", ["D/M/YYYY", date], true)).toBe("2026-04-03 00:00");
  });

  it("keeps the offset of the format that wins", () => {
    const zoned = listed(
      "2024-01-01 10:00 +05:00 tail",
      ["YYYY-MM-DD HH:mm Z", "YYYY-MM-DD HH:mm"],
      false
    );

    expect(zoned.valueOf()).toBe(Date.UTC(2024, 0, 1, 5));
  });
});

describe("fractions of up to nine digits", () => {
  const nano = valid(plain.with(customParseFormat, formatAddon));

  it.each([4, 5, 6, 7, 8, 9])("should read and write %i digits", (digits) => {
    const fraction = "123456789".slice(0, digits);
    const template = `YYYY-MM-DD HH:mm:ss.${"S".repeat(digits)}`;
    const text = `2024-05-15 10:00:00.${fraction}`;
    const date = nano.utc(text, template, true);

    expect(date.format(template)).toBe(text);
    expect(date.toISOString()).toBe(`2024-05-15T10:00:00.${fraction.replace(/0+$/, "")}Z`);
  });

  it("should keep those of the format that is taken", () => {
    expect(nano.utc("10:00:00.1234", ["HH:mm:ss.SSSS", "HH"]).microsecond).toBe(400);
  });
});

describe("The year -000000", () => {
  it.each([
    ["-000000-01-01", "YYYY-MM-DD"],
    ["-000000-01-01", "Y-MM-DD"],
    ["-0-01-01", "Y-MM-DD"],
  ])("is invalid in %s as %s", (text, format) => {
    expect(yuga.utc(text, format).isValid()).toBe(false);
    expect(yuga.utc(text, format, true).isValid()).toBe(false);
  });
});

describe("Reasons of custom-parse-format (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { customParseFormat: addon } = await import("@/addons/custom-parse-format/index.js");
    const { yuga: fresh } = await import("@/index.js");
    const factory = valid(fresh.with(addon));

    for (const [made, reason] of <const>[
      [factory("nope", "YYYY"), "unreadable"],
      [factory.tz("2024", "YYYY", "No/Zone"), "unknown-zone"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

describe("The reason after more than 3 fraction digits", () => {
  it("should be that of a format with 3", () => {
    const factory = plain.with(customParseFormat);
    const reasonOf = (fraction: string) =>
      Reflect.get(
        factory(
          `2024-02-30 10:00:00.${fraction}`,
          `YYYY-MM-DD HH:mm:ss.${"S".repeat(fraction.length)}`,
          true
        ),
        "reason"
      );

    expect(reasonOf("123456")).toBe(reasonOf("123"));
  });
});
