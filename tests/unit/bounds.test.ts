import { bounds } from "@/addons/bounds/index.js";
import { format } from "@/addons/format/index.js";
import { isBetween } from "@/addons/is-between/index.js";
import { yuga as base } from "@/index.js";
import { unreadableValues } from "./helpers.js";
import { describe, expect, it } from "vitest";

const yuga = base.with(bounds, format);

const methods = [
  "startOf",
  "endOf",
  "isBefore",
  "isAfter",
  "isSame",
  "isSameOrBefore",
  "isSameOrAfter",
] as const;

describe("The bounds addon", () => {
  it("should be absent from a factory without it", () => {
    for (const method of methods) {
      expect(method in base("2024-05-15")).toBe(false);
      expect(method in yuga("2024-05-15")).toBe(true);
    }
  });

  it("should be installed by an addon that needs it, without a second install", () => {
    const factory = base.with(isBetween, format);

    expect(factory("2024-05-15").startOf("month").format()).toBe(
      yuga("2024-05-15").startOf("month").format()
    );
    expect(factory("2024-05-15").isBetween("2024-05-01", "2024-06-01", "day")).toBe(true);
    expect(factory.with(bounds)("2024-05-15").isSame("2024-05-15", "day")).toBe(true);
  });

  it("should keep the time zone and the locale of the instance", () => {
    const start = yuga.tz("2024-05-15 10:20", "Asia/Tokyo").startOf("day");

    expect(start.format("YYYY-MM-DD HH:mm Z")).toBe("2024-05-15 00:00 +09:00");
    expect(yuga.utc("2024-05-15T10:20:30").endOf("month").toISOString()).toBe(
      "2024-05-31T23:59:59.999Z"
    );
  });

  it("should start the week by the locale unless the unit is isoWeek", () => {
    expect(yuga.utc("2024-05-15").startOf("week").format("YYYY-MM-DD")).toBe("2024-05-12");
    expect(yuga.utc("2024-05-15").startOf("isoWeek").format("YYYY-MM-DD")).toBe("2024-05-13");
  });

  it("should compare by unit, and an unknown unit never matches", () => {
    const at = yuga.utc("2024-05-15T10:20:30");

    expect(at.isSame("2024-05-15T23:00:00Z", "day")).toBe(true);
    expect(at.isBefore("2024-05-16T00:00:00Z", "day")).toBe(true);
    expect(at.isAfter("2024-05-14T23:59:59Z", "day")).toBe(true);
    expect(at.isAfter("2024-05-15T00:00:00Z", "day")).toBe(false);
    expect(at.isSameOrBefore("2024-05-15T00:00:00Z", "day")).toBe(true);
    expect(at.isSameOrAfter("2024-05-16T00:00:00Z", "day")).toBe(false);
    expect(at.isSame(at, <never>"fortnight")).toBe(false);
    expect(at.startOf(<never>"fortnight").isValid()).toBe(false);
  });
});

describe("The bounds addon with a value that can't be read", () => {
  it("compares false and never throws, whatever the unit", () => {
    const at = yuga("2024-05-15T10:00:00Z");

    for (const value of unreadableValues() as never[]) {
      for (const unit of [undefined, "day", "month"] as const) {
        expect(at.isBefore(value, unit)).toBe(false);
        expect(at.isAfter(value, unit)).toBe(false);
        expect(at.isSame(value, unit)).toBe(false);
        expect(at.isSameOrBefore(value, unit)).toBe(false);
        expect(at.isSameOrAfter(value, unit)).toBe(false);
      }
    }
  });

  it("an unreadable bound makes isBetween false", () => {
    const at = base.with(bounds, isBetween)("2024-05-15T10:00:00Z");

    for (const value of unreadableValues() as never[]) {
      expect(at.isBetween(value, "2024-06-01")).toBe(false);
      expect(at.isBetween("2024-01-01", value)).toBe(false);
    }
  });
});
