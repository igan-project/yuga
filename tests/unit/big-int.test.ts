import { bigIntSupport } from "@/addons/big-int-support/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import bigIntSupportPlugin from "dayjs/plugin/bigIntSupport.js";
import { describe, expect, it } from "vitest";

dayjs.extend(bigIntSupportPlugin);
const yuga = base.with(bigIntSupport);

describe("BigInt support", () => {
  it.each([1715767200000n, 0n, -86400000n, 1715767200123n])("should parse %s ms", (value) => {
    expect(yuga(value).valueOf()).toBe(dayjs(value).valueOf());
    expect(yuga(value).valueOf()).toBe(Number(value));
    expect(yuga(value).format()).toBe(dayjs(value).format());
  });

  it.each([1715767200n, 0n, -86400n])("should parse %s Unix seconds", (value) => {
    expect(yuga.unix(value).valueOf()).toBe(dayjs.unix(value).valueOf());
    expect(yuga.unix(value).unix()).toBe(Number(value));
  });

  it("should be invalid out of range, without throwing", () => {
    expect(yuga(10n ** 30n).isValid()).toBe(false);
    expect(yuga(-(10n ** 30n)).isValid()).toBe(false);
  });

  it("should work with zones, options and comparisons", () => {
    expect(yuga(1715767200000n, { zone: "Asia/Tokyo" }).format("HH")).toBe("19");
    expect(yuga(1715767200000n).isSame(1715767200000n)).toBe(true);
    expect(yuga("2024-05-15").isBefore(1715767200000n)).toBe(
      dayjs("2024-05-15").isBefore(1715767200000)
    );
  });
});
