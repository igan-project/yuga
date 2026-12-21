import { isoString } from "@/addons/iso-string/index.js";
import { interval } from "@/addons/interval/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";

const yuga = base.with(isoString);

describe("IsoString addon", () => {
  it("should write the UTC ISO string with milliseconds", () => {
    expect(yuga.utc("2024-05-15T10:20:30.040").toISOString()).toBe("2024-05-15T10:20:30.040Z");
    expect(yuga.tz("2024-05-15 10:20", "Asia/Tokyo").toISOString()).toBe(
      "2024-05-15T01:20:00.000Z"
    );
    expect(yuga(0).toISOString()).toBe("1970-01-01T00:00:00.000Z");
  });

  it("should write signed, padded years like Date", () => {
    expect(yuga(Date.UTC(-1, 0, 1)).toISOString()).toBe(new Date(Date.UTC(-1, 0, 1)).toISOString());
    expect(yuga(8.64e15).toISOString()).toBe(new Date(8.64e15).toISOString());
    expect(yuga(-8.64e15).toISOString()).toBe(new Date(-8.64e15).toISOString());
  });

  it("should keep the offset with keepOffset", () => {
    expect(yuga.tz("2024-05-15 12:00", "Europe/Paris").toISOString(true)).toBe(
      "2024-05-15T12:00:00.000+02:00"
    );
    expect(yuga.tz("2024-05-15 12:00", "America/New_York").toISOString(true)).toBe(
      "2024-05-15T12:00:00.000-04:00"
    );
  });

  it("should be Invalid Date, not a throw, when invalid", () => {
    expect(yuga("garbage").toISOString()).toBe("Invalid Date");
    expect(yuga("garbage").toISOString(true)).toBe("Invalid Date");
  });

  it("should serialize to JSON, null when invalid", () => {
    expect(JSON.stringify({ at: yuga.utc("2024-05-15") })).toBe(
      '{"at":"2024-05-15T00:00:00.000Z"}'
    );
    expect(yuga("garbage").toJSON()).toBeNull();
    expect(JSON.stringify(yuga("garbage"))).toBe("null");
  });

  it("should not exist on a factory without the addon", () => {
    const plain = base.utc("2024-05-15");

    expect("toISOString" in plain).toBe(false);
    expect("toJSON" in plain).toBe(false);
  });

  it("should be installed by the addons that need it", () => {
    const span = base.with(interval).interval("2024-05-15", "2024-05-16");

    expect(span.toISOString()).toMatch(/^2024-05-1\dT.*\/2024-05-1\dT/);
  });
});
