import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { weeks } from "@/extension/weeks/index.js";
import { localizedFormat } from "@/extension/localized-format/index.js";
import { yuga } from "@/index.js";
import { beforeAll, describe, expect, it } from "vitest";

// NOTE: Every other test file that parses formats installs the extension. This one starts with
// core only, the last block installs the extension.

describe("core without custom-parse-format", () => {
  it("should make strings with a format invalid, never throw", () => {
    const cases = [
      () => yuga("15/05/2024", "DD/MM/YYYY"),
      () => yuga("15 mai 2024", "D MMMM YYYY", "fr"),
      () => yuga("2024-05-15", "YYYY-MM-DD", true),
      () => yuga("2024-05-15", "YYYY-MM-DD", "fr", true),
      () => yuga("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]),
      () => yuga("2024-05-15", []),
      () => yuga("2024-05-15", { format: "YYYY-MM-DD" }),
      () => yuga.utc("2024-05-15", "YYYY-MM-DD"),
      () => yuga.tz("2024-05-15 10:20", "YYYY-MM-DD HH:mm", "Asia/Tokyo"),
      // NOTE: The ISO format is a format too, it doesn't fall back to format-less parsing.
      () => yuga("2024-05-15T10:20:30Z", "YYYY-MM-DDTHH:mm:ssZ"),
    ];

    for (const create of cases) {
      const instance = create();

      expect(instance.isValid()).toBe(false);
      expect(instance.valueOf()).toBeNaN();
      expect(instance.format()).toBe("Invalid Date");
    }
  });

  it("should keep the locale and time zone of an invalid instance", () => {
    expect(yuga("15 mai 2024", "D MMMM YYYY", "fr").locale()).toBe("fr");
    expect(yuga.utc("2024-05-15", "YYYY-MM-DD").tz()).toBe("UTC");
    expect(yuga.tz("2024-05-15", "YYYY-MM-DD", "Asia/Tokyo").tz()).toBe("Asia/Tokyo");
  });

  it("should leave the format API off yuga.$", () => {
    expect(yuga.$.parseFormatted).toBeUndefined();
    expect(yuga.$.parseTokens).toBeUndefined();
    expect("tokensMap" in yuga.$).toBe(false);
    expect("parseTwoDigitYear" in yuga.$).toBe(false);
  });

  it("should keep format-less parsing in core", () => {
    expect(yuga("2024-05-15").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    expect(yuga("2024-05-15 10:20:30.5").valueOf()).toBe(
      new Date(2024, 4, 15, 10, 20, 30, 5).getTime()
    );
    expect(yuga("2024-05-15T10:20:30Z").valueOf()).toBe(Date.UTC(2024, 4, 15, 10, 20, 30));
    expect(yuga("2024-05-15T10:20:30+02:00").valueOf()).toBe(Date.UTC(2024, 4, 15, 8, 20, 30));
    expect(yuga("Wed, 15 May 2024 10:20:30 GMT").valueOf()).toBe(Date.UTC(2024, 4, 15, 10, 20, 30));
    expect(yuga("2024-05-15", { utc: true }).valueOf()).toBe(Date.UTC(2024, 4, 15));
    expect(yuga.tz("2024-05-15 10:20", "Asia/Tokyo").valueOf()).toBe(Date.UTC(2024, 4, 15, 1, 20));
    expect(yuga("2024-05-15").format("DD/MM/YYYY")).toBe("15/05/2024");
  });

  it("should ignore the format of values that aren't strings", () => {
    expect(yuga(0, "YYYY").valueOf()).toBe(0);
    expect(yuga(new Date(5), "YYYY").valueOf()).toBe(5);
  });

  it("should keep localized formats invalid when parsing, and formatting them", () => {
    yuga.extend(localizedFormat);

    expect(yuga("05/15/2024", "L").isValid()).toBe(false);
    expect(yuga("2024-05-15").format("L")).toBe("05/15/2024");
  });
});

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
    yuga.extend(customParseFormat);

    expect(yuga("15/05/2024", "DD/MM/YYYY").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    expect(yuga("2024-05-15", ["DD/MM/YYYY", "YYYY-MM-DD"]).valueOf()).toBe(
      new Date(2024, 4, 15).getTime()
    );
    expect(yuga("2024-02-30", "YYYY-MM-DD", true).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15", "YYYY-MM-DD").valueOf()).toBe(Date.UTC(2024, 4, 15));
    expect(yuga.tz("2024-05-15 10:20", "YYYY-MM-DD HH:mm", "Asia/Tokyo").valueOf()).toBe(
      Date.UTC(2024, 4, 15, 1, 20)
    );
    // NOTE: localized-format was installed first, its `parseFormat` applies anyway.
    expect(yuga("05/15/2024", "L").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    expect(yuga.$.tokensMap["YYYY"]).toBe("([+-]\\d{6}|\\d{4})");
    expect(yuga.$.parseTwoDigitYear("69")).toBe(1969);
  });

  it("should read tokens that extensions add with parseTokens", () => {
    (yuga.$.parseTokens ??= {})["QQ"] = [
      "(\\d{2})",
      (wall, raw) => {
        wall[1] = (+raw - 1) * 3;
      },
    ];

    expect(yuga("2024 03", "YYYY QQ").valueOf()).toBe(new Date(2024, 6, 1).getTime());

    // NOTE: They don't replace the built-in tokens.
    yuga.$.parseTokens!["MM"] = ["(x)", () => {}];

    expect(yuga("2024/05", "YYYY/MM").month()).toBe(4);
    delete yuga.$.parseTokens!["MM"];
  });

  it("should read longer tokens first, whatever order they were added in", () => {
    const expected = new Date(2024, 0, 1 + 14 * 7).getTime();
    const parseTokens = yuga.$.parseTokens!;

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
    const parseTokens = yuga.$.parseTokens!;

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
      yuga.$.parseTokens![name] = quarter;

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
    yuga.extend(weeks);

    expect(yuga("2024 W20", "YYYY [W]ww").valueOf()).toBe(new Date(2024, 4, 13).getTime());
    expect(yuga("2024 20", "YYYY w", "en-gb").format("YYYY-MM-DD")).toBe("2024-05-13");
  });
});

describe("Bad input", () => {
  beforeAll(() => {
    yuga.extend(customParseFormat);
  });

  it("should be invalid for a format that isn't a string, or a list of them", () => {
    for (const format of [Symbol("s"), 1n, () => 0]) {
      expect(yuga("2024-05-15", <never>format).isValid()).toBe(false);
    }
  });

  it("should skip the items of a list that aren't strings", () => {
    expect(yuga("15/05/2024", <never>[1, null, "DD/MM/YYYY"]).format("YYYY-MM-DD")).toBe(
      "2024-05-15"
    );
  });

  it("should be invalid for a format too long to compile", () => {
    expect(yuga("2024", "Y".repeat(1e6)).isValid()).toBe(false);
    // NOTE: The engine compiles a regex when it first runs it.
    expect(yuga("2020-01-01", "YYYY-MM-DD".repeat(5e4)).isValid()).toBe(false);
  });
});
