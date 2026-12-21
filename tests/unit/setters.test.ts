import { weeks } from "@/addons/weeks/index.js";
import { setters } from "@/addons/setters/index.js";
import { duration } from "@/addons/duration/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";

const yuga = base.with(setters, weeks);
const at = (text: string) => yuga.utc(text);

describe("Setters addon", () => {
  it("should set a unit by name", () => {
    expect(at("2024-05-15T10:20:30.040").set("hour", 5).valueOf()).toBe(
      Date.UTC(2024, 4, 15, 5, 20, 30, 40)
    );
    expect(at("2024-01-31").set("month", 1).valueOf()).toBe(Date.UTC(2024, 1, 29));
    expect(at("2024-05-15").set("Years", 2020).valueOf()).toBe(Date.UTC(2020, 4, 15));
  });

  it("should set a unit by its method, the same as set", () => {
    const instance = at("2024-05-15T10:20:30.040");

    expect(instance.millisecond(1).valueOf()).toBe(instance.set("ms", 1).valueOf());
    expect(instance.second(1).valueOf()).toBe(instance.set("s", 1).valueOf());
    expect(instance.minute(1).valueOf()).toBe(instance.set("m", 1).valueOf());
    expect(instance.hour(1).valueOf()).toBe(instance.set("h", 1).valueOf());
    expect(instance.day(1).valueOf()).toBe(instance.set("d", 1).valueOf());
    expect(instance.week(1).valueOf()).toBe(instance.set("w", 1).valueOf());
    expect(instance.date(1).valueOf()).toBe(instance.set("D", 1).valueOf());
    expect(instance.month(1).valueOf()).toBe(instance.set("M", 1).valueOf());
    expect(instance.quarter(1).valueOf()).toBe(instance.set("q", 1).valueOf());
    expect(instance.year(2020).valueOf()).toBe(instance.set("y", 2020).valueOf());
  });

  it("should still read a unit without a value", () => {
    const instance = at("2024-05-15T10:20:30.040");

    expect([
      instance.millisecond(),
      instance.second(),
      instance.minute(),
      instance.hour(),
      instance.date(),
      instance.month(),
      instance.year(),
    ]).toEqual([40, 30, 20, 10, 15, 4, 2024]);
  });

  it("should overflow out of range values like Date", () => {
    expect(at("2024-05-15").hour(25).valueOf()).toBe(Date.UTC(2024, 4, 16, 1));
    expect(at("2024-05-15").date(32).valueOf()).toBe(Date.UTC(2024, 5, 1));
  });

  it("should give an invalid instance for an unknown unit or a value that isn't a number", () => {
    expect(
      at("2024-05-15")
        .set("bogus" as never, 1)
        .isValid()
    ).toBe(false);
    expect(
      at("2024-05-15")
        .hour(Symbol("x") as never)
        .isValid()
    ).toBe(false);
    expect(at("garbage").hour(5).isValid()).toBe(false);
  });

  it("should not exist on a factory without the addon", () => {
    const plain = base.utc("2024-05-15T10:20");

    expect("set" in plain).toBe(false);
    expect(plain.hour()).toBe(10);
    // NOTE: Core's `hour` only reads, a value is ignored.
    expect((plain as unknown as { hour(value: number): number }).hour(5)).toBe(10);
  });

  it("should be installed by the addons that need it", () => {
    const withDuration = base.with(duration).utc("2024-05-15T10:20");

    expect(withDuration.hour(5).hour()).toBe(5);
  });
});

describe("utcOffset setter of the setters addon", () => {
  it("should set a fixed offset, from minutes, hours or a string", () => {
    const instance = yuga.utc("2024-05-15T10:20:30.040");

    expect(instance.utcOffset(-240).format()).toBe("2024-05-15T06:20:30-04:00");
    expect(instance.utcOffset(-4).utcOffset()).toBe(-240);
    expect(instance.utcOffset("+05:30").utcOffset()).toBe(330);
    expect(instance.utcOffset("nonsense")).toBe(instance);
  });

  it("should keep the wall clock with keepLocalTime", () => {
    expect(yuga.utc("2024-05-15T10:20").utcOffset(-240, true).toISOString()).toBe(
      "2024-05-15T14:20:00.000Z"
    );
  });

  it("should be invalid for an offset of a day or more, or one that isn't a number", () => {
    expect(yuga.utc("2024-05-15T10:20").utcOffset(1440).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15T10:20").utcOffset(NaN).isValid()).toBe(false);
  });

  it("should still read the offset without a value", () => {
    expect(yuga.tz("2024-05-15T10:20", "America/New_York").utcOffset()).toBe(-240);
  });

  it("should not have the setter on a factory without the addon", () => {
    const plain = <{ utcOffset(offset?: number): number }>(<unknown>base.utc("2024-05-15T10:20"));

    expect(plain.utcOffset(-240)).toBe(0);
  });
});
