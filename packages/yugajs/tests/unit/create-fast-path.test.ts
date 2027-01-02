import { bounds } from "@/addons/bounds/index.js";
import { iso } from "@/addons/iso/index.js";
import { defineAddon, yuga } from "@/index.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { read } from "../shared/valid.js";

/**
 * `yuga(number)`, `yuga(Date)`, `yuga()`, `yuga.unix` and `isBefore(Date)` skip the config object
 * while the core's `parse` and `zone` are in place, they must still reach a wrapped one. The string
 * hooks (`zoneOf`) never see them, so an addon that sets one (`iso`) keeps the fast path.
 */
// NOTE: A factory of its own: `with(addon)` is cached and `tz.default` is memoized, so a factory a
// test can put its hooks on is one made with an addon no other call has.
const own = () =>
  yuga.with(
    defineAddon<undefined>({
      id: "own",
      install() {},
    })
  );

describe("creating from a number, a Date or nothing", () => {
  const { parse, zone } = yuga.$;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const creators: [string, (factory: yuga.Factory) => yuga.Yuga][] = [
    ["a number", (factory) => read(factory(1.7e12))],
    ["a Date", (factory) => read(factory(new Date(1.7e12)))],
    ["nothing", (factory) => factory()],
    ["unix seconds", (factory) => read(factory.unix(1.7e9))],
  ];

  it.each(creators)("%s is in the default time zone", (_, create) => {
    expect(create(yuga).offset).toBe(create(yuga).offset);
    expect(create(yuga.tz.default("Asia/Tokyo")).offset).toBe("+09:00");
    expect(create(yuga.tz.default("UTC")).offset).toBe("+00:00");
  });

  it.each(creators)("%s goes through a wrapped yuga.$.parse", (_, create) => {
    const factory = own();

    factory.$.parse = vi.fn<typeof parse>(() => 42);

    expect(create(factory).valueOf()).toBe(42);
    expect(factory.$.parse).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s goes through a wrapped yuga.$.zone", (_, create) => {
    const factory = own();

    factory.$.zone = vi.fn<typeof zone>(() => "Asia/Tokyo");

    expect(create(factory).offset).toBe("+09:00");
    expect(factory.$.zone).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s doesn't reach a zoneOf hook", (_, create) => {
    const factory = yuga.tz.default("Asia/Kolkata").tz.default("Asia/Kolkata");
    const zoneOf = vi.fn<typeof zone>(() => "Asia/Tokyo");

    factory.$.zoneOf = zoneOf;

    expect(create(factory).offset).toBe("+05:30");
    expect(zoneOf).not.toHaveBeenCalled();
  });

  it("a string goes through a zoneOf hook once", () => {
    const factory = yuga.tz.default("Asia/Kolkata");
    const zoneOf = vi.fn<typeof zone>(() => "Asia/Tokyo");

    factory.$.zoneOf = zoneOf;

    expect(read(factory("2024-05-15 10:20")).offset).toBe("+09:00");
    expect(zoneOf).toHaveBeenCalledTimes(1);
    // NOTE: `utc` and a `zone` of the config come first.
    expect(read(factory.utc("2024-05-15 10:20")).offset).toBe("+00:00");
    expect(read(factory("2024-05-15 10:20", { zone: "Europe/Paris" })).offset).toBe("+02:00");
    expect(zoneOf).toHaveBeenCalledTimes(1);
  });

  it.each(creators)("%s follows the default time zone with iso installed", (_, create) => {
    // NOTE: A factory of its own, so the spy sees only this test's calls.
    const base = own().with(iso);
    const zoneOf = vi.spyOn(base.$, "zoneOf");
    const tokyo = base.tz.default("Asia/Tokyo");
    const tokyoZoneOf = vi.spyOn(tokyo.$, "zoneOf");

    expect(create(tokyo).offset).toBe("+09:00");
    expect(create(tokyo).timeZoneId).toBe("Asia/Tokyo");
    expect(create(base).offset).toBe(create(base).local().offset);
    expect(zoneOf).not.toHaveBeenCalled();
    expect(tokyoZoneOf).not.toHaveBeenCalled();
    expect(read(base("2024-05-15T10:20:30+02:00[Europe/Paris]")).timeZoneId).toBe("Europe/Paris");
    expect(zoneOf).toHaveBeenCalledTimes(1);
  });

  it("compares with a Date through a wrapped yuga.$.parse", () => {
    const compare = own().with(bounds);
    const zero = read(compare(0));

    compare.$.parse = vi.fn<typeof parse>(() => 42);

    expect(zero.isBefore(new Date(1e12))).toBe(true);
    expect(zero.isAfter(new Date(1e12))).toBe(false);
    expect(zero.isSame(new Date(1e12))).toBe(false);
    expect(compare.$.parse).toHaveBeenCalled();
  });

  it("gives a wrapped yuga.$.parse the config of unix seconds", () => {
    const factory = own();

    factory.$.parse = (...args) => parse(...args);
    expect(factory.unix(1.7e9).valueOf()).toBe(1.7e12);
  });

  it("keeps the epoch rules of the core", () => {
    expect(yuga(8.64e15 + 1).isValid()).toBe(false);
    expect(yuga(1.5).valueOf()).toBe(1);
    expect(yuga(new Date(NaN)).isValid()).toBe(false);
    expect(yuga.unix(NaN).isValid()).toBe(false);
    vi.useFakeTimers({ now: 1e12 });
    expect(yuga().valueOf()).toBe(1e12);
    expect(read(yuga.with(bounds)(0)).isBefore(new Date(1))).toBe(true);
  });
});
