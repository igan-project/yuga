import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import preParsePostFormatPlugin from "dayjs/plugin/preParsePostFormat.js";
import { beforeAll, describe, expect, it } from "vitest";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(customParseFormat, preParsePostFormat, localizedFormat));

dayjs.extend(preParsePostFormatPlugin);

const arabic = "٠١٢٣٤٥٦٧٨٩";
const toArabic = (text: string) => text.replace(/\d/g, (digit) => arabic[+digit]!);
const toLatin = (text: string) => text.replace(/[٠-٩]/g, (digit) => String(arabic.indexOf(digit)));

const dayjsLocale = {
  name: "xx",
  months:
    "January_February_March_April_May_June_July_August_September_October_November_December".split(
      "_"
    ),
  weekdays: "Sunday_Monday_Tuesday_Wednesday_Thursday_Friday_Saturday".split("_"),
  preparse: toLatin,
  postformat: toArabic,
};

beforeAll(() => {
  yuga.define({ locales: { xx: { ...dayjsLocale, ordinal: (n: number) => n } } });
  // @ts-expect-error Day.js's types want a complete locale
  dayjs.locale(dayjsLocale, undefined, true);
});

describe("preParsePostFormat", () => {
  it("should format through postformat like Day.js", () => {
    for (const template of ["YYYY-MM-DD", "D MMMM YYYY, HH:mm:ss", "", "[Q1] x"]) {
      expect(yuga("2024-05-15T10:20:30").locale("xx").format(template)).toBe(
        dayjs("2024-05-15T10:20:30").locale("xx").format(template)
      );
    }

    expect(yuga("2024-05-15").locale("xx").format("YYYY")).toBe("٢٠٢٤");
  });

  it("should parse through preparse like Day.js", () => {
    const input = "٢٠٢٤-٠٥-١٥ ١٠:٢٠:٣٠";

    expect(yuga(input, { locale: "xx" }).valueOf()).toBe(dayjs(input, { locale: "xx" }).valueOf());
    expect(yuga(input, { locale: "xx" }).format("YYYY-MM-DD")).toBe("٢٠٢٤-٠٥-١٥");
    expect(yuga(input, "YYYY-MM-DD HH:mm:ss", "xx").valueOf()).toBe(
      new Date(2024, 4, 15, 10, 20, 30).getTime()
    );
  });

  it("should read the nanoseconds of what preparse returns", () => {
    const read = (input: string) => yuga(input, { locale: "xx" }).toTemporal()!.epochNanoseconds;
    const nanoseconds = Temporal.Instant.from("2024-05-15T10:20:30.123456789Z").epochNanoseconds;

    expect(read("٢٠٢٤-٠٥-١٥T١٠:٢٠:٣٠.١٢٣٤٥٦٧٨٩Z")).toBe(nanoseconds);
    expect(read("2024-05-15T10:20:30.123456789Z")).toBe(nanoseconds);

    const fixed = {
      ...dayjsLocale,
      ordinal: (n: number) => n,
      name: "fixed",
      preparse: () => "2024-01-01T00:00:00.000000Z",
    };

    yuga.define({ locales: { fixed } });

    expect(
      yuga("2024-05-15T10:20:30.123456789Z", { locale: "fixed" }).toTemporal()!.epochNanoseconds
    ).toBe(Temporal.Instant.from("2024-01-01T00:00:00Z").epochNanoseconds);
  });

  it("should leave locales without the hooks, and non-strings, alone", () => {
    expect(yuga("2024-05-15").format("YYYY")).toBe("2024");
    expect(yuga("2024-05-15").locale("fr").format("YYYY")).toBe("2024");
    expect(yuga(1715767200000).locale("xx").valueOf()).toBe(1715767200000);
  });

  it("should use the factory's default locale to parse", async () => {
    const xx = await yuga.locale("xx");

    expect(xx("٢٠٢٤-٠٥-١٥").valueOf()).toBe(new Date(2024, 4, 15).getTime());
  });

  it("should apply postformat once when a token formats again (localized formats)", () => {
    const wrap = {
      ...dayjsLocale,
      ordinal: (n: number) => n,
      name: "wrap",
      postformat: (output: string) => `(${output})`,
    };

    yuga.define({ locales: { wrap } });

    for (const template of ["LT", "L", "LLL", "LT [and] L"]) {
      const result = yuga("2024-05-15T10:20:30").locale("wrap").format(template);

      expect(result.startsWith("(") && result.endsWith(")")).toBe(true);
      expect(result.slice(1, -1)).not.toMatch(/[()]/);
    }
  });
});
