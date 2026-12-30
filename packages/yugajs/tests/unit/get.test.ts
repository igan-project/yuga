import { weeks } from "@/addons/weeks/index.js";
import { get } from "@/addons/get/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(get, weeks));
const instance = yuga.utc("2024-05-15T10:20:30.040");

describe("Get addon", () => {
  it("should get a unit by name, short or long, in any case", () => {
    expect([
      instance.get("year"),
      instance.get("M"),
      instance.get("day"),
      instance.get("hour"),
      instance.get("minutes"),
      instance.get("SECOND"),
      instance.get("ms"),
      instance.get("dayOfWeek"),
      instance.get("quarter"),
      instance.get("week"),
    ]).toEqual([2024, 5, 15, 10, 20, 30, 40, 3, 2, 20]);
  });

  it("should be NaN for an unknown unit, and for an invalid instance", () => {
    expect(instance.get("bogus" as never)).toBeNaN();
    expect(yuga("garbage").get("year")).toBeNaN();
  });

  it("should get the string of the instance without a unit, with the time zone names", () => {
    const named = base.with(get, zoneNames).tz("2024-05-15 10:20", "Asia/Tokyo");

    expect(read(named).get()).toBe(named.toString());
    expect(read(named).get()).toMatch(/^Wed May 15 2024 10:20:00 GMT\+0900/);
  });

  it("should get NaN for the week without the weeks addon", () => {
    // @ts-expect-error -- the week is a unit of the weeks addon.
    expect(base.with(get).utc("2024-05-15").get("week")).toBeNaN();
    expect(read(base.with(get).utc("2024-05-15")).get("quarter")).toBe(2);
  });

  it("should not exist on a factory without the addon", () => {
    expect("get" in base.utc("2024-05-15")).toBe(false);
  });
});
