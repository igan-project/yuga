import { iso } from "@/addons/iso/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(lenientParse));

describe("The lenientParse addon", () => {
  it.each([
    "20240515",
    "2024-5-5",
    "2024/05/15",
    // NOTE: A fraction of 1 or 2 digits isn't one of these, Day.js reads it as milliseconds.
    "2024/05/15 10:20:30.500",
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

  it.each([
    "2024/05/15",
    "202405",
    "2024-5-5",
    "12345",
    "May 15, 2024",
    "2024 May 15",
    "2024-05-15Z",
    "2024-05-15T10:00 +01:00",
    "May 15, 2024 10:00 +01:00",
    "2024/05/15 10:00Z",
    "Wed, 15 May 2024 10:20:30 +0200",
  ])("should leave %s to the addon, core never hands text to Date", (value) => {
    expect(base(value).isValid()).toBe(false);
  });

  it("should read what Date reads with it, offset as written", () => {
    expect(yuga("May 15, 2024 10:00 +01:00").valueOf()).toBe(
      Date.parse("May 15, 2024 10:00 +01:00")
    );
    expect(yuga("2024/05/15 10:00Z").valueOf()).toBe(Date.parse("2024/05/15 10:00Z"));
    expect(yuga("May").isValid()).toBe(false);
  });

  it.each([
    "202405",
    "199912",
    "202311T10:20:30",
    "202411 10:20-08:00",
    "20240515 10:20:30.500",
    "20240515",
    "2024/05/15",
  ])("should read %s the same as Day.js with the iso addon, in either order", (value) => {
    const expected = dayjs(value).valueOf();

    expect(base.with(lenientParse, iso)(value).valueOf()).toBe(expected);
    expect(base.with(iso, lenientParse)(value).valueOf()).toBe(expected);
  });

  it.each([
    ["2024/05/15 10:20:30.5", 500],
    ["20240515 10:20:30.12", 120],
    ["20240515T102030.5", 500],
    ["2024-5-15 10:20:30.1234567", 123],
  ])("should read the fraction of %s as a fraction of a second", (value, millisecond) => {
    expect(yuga(value).millisecond).toBe(millisecond);
  });

  it("should read no fraction from text that only Date reads", () => {
    expect(yuga.utc("May 15 2024 10:00:00 (10:00:00.123456)").microsecond).toBe(0);
  });

  it("should read the loose forms passed to map", () => {
    const values = ["20240101", "2024-2-2", "2024/03/03"];

    expect(values.map(yuga).map(Number)).toEqual(values.map((value) => dayjs(value).valueOf()));
  });
});

describe("Reasons of lenient-parse (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { lenientParse: addon } = await import("@/addons/lenient-parse/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[[factory("garbage"), "unreadable"]])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
