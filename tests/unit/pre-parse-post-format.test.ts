import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { yuga } from "@/index.js";
import dayjs from "dayjs";
import preParsePostFormatPlugin from "dayjs/plugin/preParsePostFormat.js";
import { beforeAll, describe, expect, it } from "vitest";

yuga.extend(customParseFormat);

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
  yuga.extend(preParsePostFormat);
  yuga.extend(localizedFormat);
  yuga.locale({ ...dayjsLocale, ordinal: (n: number) => n }, undefined, true);
  dayjs.locale(<Parameters<typeof dayjs.locale>[0]>(<unknown>dayjsLocale), undefined, true);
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

  it("should leave locales without the hooks, and non-strings, alone", () => {
    expect(yuga("2024-05-15").format("YYYY")).toBe("2024");
    expect(yuga("2024-05-15").locale("fr").format("YYYY")).toBe("2024");
    expect(yuga(1715767200000).locale("xx").valueOf()).toBe(1715767200000);
  });

  it("should use the global locale to parse", () => {
    yuga.locale("xx");

    try {
      expect(yuga("٢٠٢٤-٠٥-١٥").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    } finally {
      yuga.locale("en");
    }
  });

  it("should apply postformat once when a token formats again (localized formats)", () => {
    yuga.locale(
      {
        ...dayjsLocale,
        ordinal: (n: number) => n,
        name: "wrap",
        postformat: (output) => `(${output})`,
      },
      undefined,
      true
    );

    for (const template of ["LT", "L", "LLL", "LT [and] L"]) {
      const result = yuga("2024-05-15T10:20:30").locale("wrap").format(template);

      expect(result.startsWith("(") && result.endsWith(")")).toBe(true);
      expect(result.slice(1, -1)).not.toMatch(/[()]/);
    }
  });
});
