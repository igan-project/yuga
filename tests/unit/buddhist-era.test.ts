import { buddhistEra } from "@/extension/buddhist-era/index.js";
import { yuga } from "@/index.js";
import dayjs from "dayjs";
import buddhistEraPlugin from "dayjs/plugin/buddhistEra.js";
import { beforeAll, describe, expect, it } from "vitest";

dayjs.extend(buddhistEraPlugin);

beforeAll(() => {
  yuga.extend(buddhistEra);
});

describe("buddhistEra", () => {
  const dates = ["2024-05-15T10:20:30", "1999-12-31", "2457-02-29", "1970-01-01"];
  const templates = [
    "BBBB",
    "BB",
    "BBBB-MM-DD",
    "BB/MM/YY",
    "[BBBB] BBBB",
    "BBBB BB YYYY YY",
    "D MMMM BBBB",
    "BBBBB",
    "BBB",
    "",
  ];

  it.each(dates.flatMap((date) => templates.map((template) => [date, template] as const)))(
    "should format %s with %j like Day.js",
    (date, template) => {
      expect(yuga(date).format(template)).toBe(dayjs(date).format(template));
    }
  );

  it("should format years before the Buddhist Era's start", () => {
    for (const date of ["0100-06-01", "0543-06-01", "0542-06-01"]) {
      expect(yuga(date).format("BBBB BB")).toBe(dayjs(date).format("BBBB BB"));
    }
  });

  it("should stay invalid", () => {
    expect(yuga("nope").format("BBBB")).toBe(dayjs("nope").format("BBBB"));
  });

  it("should pad a one-digit era year of BB and BBBB", () => {
    expect(yuga.utc("-000540-06-01").format("BB BBBB")).toBe("03 0003");
  });
});
