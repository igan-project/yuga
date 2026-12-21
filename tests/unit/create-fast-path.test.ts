import { bounds } from "@/addons/bounds/index.js";
import { iso } from "@/addons/iso/index.js";
import { Yuga, yuga } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * `yuga(number)`, `yuga(Date)`, `yuga()`, `yuga.unix` and `isBefore(Date)` skip the config object
 * while the core's `parse` and `zone` are in place, they must still reach a wrapped one. The string
 * hooks (`zoneOf`) never see them, so an addon that sets one (`iso`) keeps the fast path.
 */
describe("creating from a number, a Date or nothing", () => {
  const { parse, zone } = yuga.$;

  afterEach(() => {
    yuga.$.parse = parse;
    yuga.$.zone = zone;
    delete yuga.$.zoneOf;
    delete yuga.$.parseString;
    yuga.tz.setDefault(undefined);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const creators: [string, () => yuga.Yuga][] = [
    ["a number", () => yuga(1.7e12)],
    ["a Date", () => yuga(new Date(1.7e12))],
    ["nothing", () => yuga()],
    ["unix seconds", () => yuga.unix(1.7e9)],
  ];

  it.each(creators)("%s is in the default time zone", (_, create) => {
    expect(create().utcOffset()).toBe(create().utcOffset());
    yuga.tz.setDefault("Asia/Tokyo");
    expect(create().utcOffset()).toBe(540);
    yuga.tz.setDefault("UTC");
    expect(create().utcOffset()).toBe(0);
  });

  it.each(creators)("%s goes through a wrapped yuga.$.parse", (_, create) => {
    yuga.$.parse = vi.fn<typeof parse>(() => 42);

    expect(create().valueOf()).toBe(42);
    expect(yuga.$.parse).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s goes through a wrapped yuga.$.zone", (_, create) => {
    yuga.$.zone = vi.fn<typeof zone>(() => "Asia/Tokyo");

    expect(create().utcOffset()).toBe(540);
    expect(yuga.$.zone).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s doesn't reach a zoneOf hook", (_, create) => {
    yuga.$.zoneOf = vi.fn<typeof zone>(() => "Asia/Tokyo");
    yuga.tz.setDefault("Asia/Kolkata");

    expect(create().utcOffset()).toBe(330);
    expect(yuga.$.zoneOf).not.toHaveBeenCalled();
  });

  it("a string goes through a zoneOf hook once", () => {
    yuga.$.zoneOf = vi.fn<typeof zone>(() => "Asia/Tokyo");
    yuga.tz.setDefault("Asia/Kolkata");

    expect(yuga("2024-05-15 10:20").utcOffset()).toBe(540);
    expect(yuga.$.zoneOf).toHaveBeenCalledTimes(1);
    // NOTE: `utc` and a `zone` of the config come first.
    expect(yuga.utc("2024-05-15 10:20").utcOffset()).toBe(0);
    expect(yuga("2024-05-15 10:20", { zone: "Europe/Paris" }).utcOffset()).toBe(120);
    expect(yuga.$.zoneOf).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s follows the default time zone with iso installed", (_, create) => {
    // NOTE: Called directly on the factory, so every test starts from a factory without the hooks.
    iso(undefined, Yuga, yuga);
    const zoneOf = vi.spyOn(yuga.$, "zoneOf");

    yuga.tz.setDefault("Asia/Tokyo");
    expect(create().utcOffset()).toBe(540);
    expect(create().tz()).toBe("Asia/Tokyo");
    yuga.tz.setDefault(undefined);
    expect(create().utcOffset()).toBe(create().local().utcOffset());
    expect(zoneOf).not.toHaveBeenCalled();
    expect(yuga("2024-05-15T10:20:30+02:00[Europe/Paris]").tz()).toBe("Europe/Paris");
    expect(zoneOf).toHaveBeenCalledTimes(1);
  });

  it("compares with a Date through a wrapped yuga.$.parse", () => {
    const compare = yuga.with(bounds);
    const zero = compare(0);

    compare.$.parse = vi.fn<typeof parse>(() => 42);

    expect(zero.isBefore(new Date(1e12))).toBe(true);
    expect(zero.isAfter(new Date(1e12))).toBe(false);
    expect(zero.isSame(new Date(1e12))).toBe(false);
    expect(compare.$.parse).toHaveBeenCalled();
  });

  it("gives a wrapped yuga.$.parse the config of unix seconds", () => {
    yuga.$.parse = (...args) => parse(...args);
    expect(yuga.unix(1.7e9).valueOf()).toBe(1.7e12);
  });

  it("keeps the epoch rules of the core", () => {
    expect(yuga(8.64e15 + 1).isValid()).toBe(false);
    expect(yuga(1.5).valueOf()).toBe(1);
    expect(yuga(new Date(NaN)).isValid()).toBe(false);
    expect(yuga.unix(NaN).isValid()).toBe(false);
    vi.useFakeTimers({ now: 1e12 });
    expect(yuga().valueOf()).toBe(1e12);
    expect(yuga.with(bounds)(0).isBefore(new Date(1))).toBe(true);
  });
});
