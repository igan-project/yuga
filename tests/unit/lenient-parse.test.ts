import { lenientParse } from "@/addons/lenient-parse/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";

const yuga = base.with(lenientParse);

describe("The lenientParse addon", () => {
  it.each([
    "20240515",
    "2024-5-5",
    "2024/05/15",
    "2024/05/15 10:20:30.5",
    "202405",
    "20240515T102030",
  ])("should read %s the same as Day.js", (value) => {
    expect(yuga(value).valueOf()).toBe(dayjs(value).valueOf());
    expect(yuga(value).isValid()).toBe(true);
  });

  it("should leave the loose forms invalid on a factory without it, and ISO strings alone", () => {
    expect(base("20240515").isValid()).toBe(false);
    expect(base("2024-05-15").valueOf()).toBe(yuga("2024-05-15").valueOf());
    expect(base("2024-05-15T10:20:30.5+02:00").valueOf()).toBe(
      Date.UTC(2024, 4, 15, 8, 20, 30, 500)
    );
    expect(base("2024-05").valueOf()).toBe(dayjs("2024-05").valueOf());
    expect(base("2024").valueOf()).toBe(dayjs("2024").valueOf());
  });
});
