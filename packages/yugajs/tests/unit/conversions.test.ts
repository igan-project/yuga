import { conversions } from "@/addons/conversions/index.js";
import { periods } from "@/addons/periods/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(conversions));

describe("Conversions addon", () => {
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.040+09:00[Asia/Tokyo]");

  it("should get the Unix seconds, floored", () => {
    expect(yuga.utc("2024-05-15T10:20:30.999").unix()).toBe(1715768430);
    expect(yuga(1715767230040).unix()).toBe(Math.floor(1715767230040 / 1e3));
    expect(yuga(-1).unix()).toBe(-1);
  });

  it("should get NaN Unix seconds when invalid", () => {
    expect(yuga(null).unix()).toBeNaN();
  });

  it("should round trip the Unix seconds through yuga.unix", () => {
    expect(yuga.unix(1715767230).unix()).toBe(1715767230);
    expect(yuga.unix(1715767230n).unix()).toBe(1715767230);
  });

  it("should convert to an instant", () => {
    expect(yuga(zoned).toInstant().equals(zoned.toInstant())).toBe(true);
    expect(yuga(1715767230040).toInstant().epochMilliseconds).toBe(1715767230040);
  });

  it("should convert to a plain date in the instance's time zone", () => {
    expect(yuga(zoned).toPlainDate().equals(zoned.toPlainDate())).toBe(true);
    // NOTE: 2024-05-15T01:00Z is still May 14th in New York.
    expect(yuga.tz("2024-05-15T01:00:00Z", "America/New_York").toPlainDate().toString()).toBe(
      "2024-05-14"
    );
    expect(yuga("0050-01-31").toPlainDate().toString()).toBe("0050-01-31");
  });

  it("should convert to null when invalid", () => {
    expect(yuga(null).toInstant()).toBeNull();
    expect(yuga(null).toPlainDate()).toBeNull();
  });

  it.each([
    ["2024-03-15T03:00:00", "06:00", "2024-03-15"],
    ["2024-03-15T05:59:59", "06:00", "2024-03-15"],
    ["2024-03-15T06:00:00", "06:00", "2024-03-15"],
    ["2024-03-01T00:30:00", "06:00", "2024-03-01"],
    ["2024-03-15T03:00:00", "23:00", "2024-03-15"],
    ["2024-03-15T12:00:00", "23:00", "2024-03-15"],
    ["2024-03-15T00:30:00", "23:00", "2024-03-15"],
    ["2024-03-15T23:30:00", "23:00", "2024-03-15"],
  ])("should convert %s with days at %s to the real date %s", (value, day, expected) => {
    for (const lib of [base.with(periods, conversions), base.with(conversions, periods)]) {
      expect(
        read(lib.periods(value, { day }, { zone: "UTC" }))
          .toPlainDate()
          .toString()
      ).toBe(expected);
    }
  });

  it("should convert an instance in another calendar to the real date in it", () => {
    expect(
      read(base.with(chronology, conversions)("2024-03-15T03:00:00", { zone: "UTC" }))
        .chronology("persian")
        .toPlainDate()
        .toString()
    ).toBe("2024-03-15[u-ca=persian]");
  });

  it("should not add its methods to a factory without it", () => {
    const instance = <
      ReturnType<typeof base> & {
        unix?(): number;
        toInstant?(): Temporal.Instant;
        toPlainDate?(): Temporal.PlainDate;
      }
    >base("2024-05-15");

    expect(instance.unix).toBeUndefined();
    expect(instance.toInstant).toBeUndefined();
    expect(instance.toPlainDate).toBeUndefined();
  });
});

describe("nanoseconds in conversions", () => {
  const nano = valid(base.with(conversions));

  it("should give the Temporal.Instant of toTemporal", () => {
    for (const text of ["2024-05-15T10:00:00.123456789Z", "1969-12-31T23:59:59.999999999Z"])
      expect(nano.utc(text).toInstant().toString()).toBe(text);
  });
});
