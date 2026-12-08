import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { weeks } from "@/extension/weeks/index.js";
import { localizedFormat } from "@/extension/localized-format/index.js";
import { yuga } from "@/index.js";
import { describe, expect, it } from "vitest";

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

  it("should read the week tokens of weeks, installed after it", () => {
    yuga.extend(weeks);

    expect(yuga("2024 W20", "YYYY [W]ww").valueOf()).toBe(new Date(2024, 4, 13).getTime());
    expect(yuga("2024 20", "YYYY w", "en-gb").format("YYYY-MM-DD")).toBe("2024-05-13");
  });
});
