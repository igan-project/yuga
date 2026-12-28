import { conversions } from "yugajs/addons/conversions";
import { weeks } from "yugajs/addons/weeks";
import { bounds } from "yugajs/addons/bounds";
import { augment } from "yugajs/addons/augment";
import * as module from "yugajs";
import { yuga } from "yugajs";
import { customParseFormat } from "yugajs/addons/custom-parse-format";
import { diff } from "yugajs/addons/diff";
import { format } from "yugajs/addons/format";
import { get } from "yugajs/addons/get";
import { locales } from "yugajs/addons/locales";
import { setters } from "yugajs/addons/setters";
import { zoneNames } from "yugajs/addons/zone-names";
import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { describeSanity } from "../shared/sanity.js";
import { run } from "./helpers.js";

describe("Sanity", () => {
  it("Should be an yuga", () => expect(yuga.isYuga(yuga())).toBeTruthy());

  it("Should equal each other", () => {
    const date = new Date();

    expect(+yuga(date) === +yuga(date)).toBeTruthy();
    expect(yuga(date) === yuga(date)).toBeFalsy();
  });

  it("Should be backed by Temporal", () => {
    expect(yuga().$T).toBeInstanceOf(Temporal.ZonedDateTime);
    expect(yuga(null).$T).toBeNull();
    expect(yuga.with).toBeTypeOf("function");
  });

  it("Should contain time value function (`millisecond()`, `second()`, `minute()` etc..)", () => {
    expect(yuga().millisecond()).toBeDefined();
    expect(yuga().second()).toBeDefined();
    expect(yuga().minute()).toBeDefined();
    expect(yuga().hour()).toBeDefined();
    expect(yuga().day()).toBeDefined();
    expect(yuga().month()).toBeDefined();
    expect(yuga().quarter()).toBeDefined();
    expect(yuga().year()).toBeDefined();
  });
});

describe("Public API", () => {
  it("Should add, subtract, start and end units", () => {
    const instance = yuga.with(bounds)("2024-01-31 10:20");

    expect(instance.add(1, "month").date()).toBe(29);
    expect(instance.subtract(1, "day").date()).toBe(30);
    expect(instance.startOf("month").date()).toBe(1);
    expect(instance.endOf("day").hour()).toBe(23);
    expect(instance.startOf("isoWeek").day()).toBe(1);
  });

  it("Should diff and compare", () => {
    const withDiff = yuga.with(diff);

    expect(withDiff("2024-05-15").diff("2024-01-31", "month", true)).toBeCloseTo(3.48, 2);
    expect(yuga.with(bounds)("2024-05-13").isSame("2024-05-12", "week")).toBe(true);
    expect(yuga.with(bounds)("2024-05-13").isBefore("2024-05-14", "day")).toBe(true);
    expect(yuga.with(bounds)("2024-05-13").isAfter("2024-05-12")).toBe(true);
  });

  it("Should format in locales", () => {
    const formatted = yuga.with(format);

    expect(formatted("2024-05-15 13:00").format("dddd, MMMM Do YYYY h A")).toBe(
      "Wednesday, May 15th 2024 1 PM"
    );
    expect("locale" in yuga("2024-05-15")).toBe(false);

    const anyTag = yuga.with(locales, format);

    expect(anyTag("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(anyTag("2024-05-15", { locale: "de" }).locale()).toBe("de");
    expect(anyTag.locale()).toBe("en");
    expect(anyTag.Ls).toBe(anyTag.locales);
    expect(anyTag.en.name).toBe("en");
  });

  it("Should parse formats, options and time zones", () => {
    // NOTE: Formats need the addon, they're invalid in core.
    expect(yuga("15 mai 2024", "D MMMM YYYY", "fr").isValid()).toBe(false);
    const parsing = yuga.with(customParseFormat, locales);

    expect(+parsing("15 mai 2024", "D MMMM YYYY", "fr")).toBe(+yuga("2024-05-15"));
    expect(+parsing("2024-05-15T10:20:30+02:00", "YYYY-MM-DDTHH:mm:ssZ")).toBe(
      Date.UTC(2024, 4, 15, 8, 20, 30)
    );
    expect(+yuga("2024-05-15 10:20", { utc: true })).toBe(Date.UTC(2024, 4, 15, 10, 20));
    expect(yuga.tz("2024-05-15 10:20", "Asia/Tokyo").toISOString()).toBe(
      "2024-05-15T01:20:00.000Z"
    );
    expect(yuga("2024-05-15T10:00:00Z").tz("Asia/Tokyo").hour()).toBe(19);
    expect(yuga().utc().tz()).toBe("UTC");
    expect(yuga().utc().local().$z).toBeUndefined();
  });

  it("Should convert to Temporal", () => {
    const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20+09:00[Asia/Tokyo]");

    expect(yuga(zoned).toTemporal()!.equals(zoned)).toBe(true);
    expect(yuga.with(conversions)(zoned).toInstant().equals(zoned.toInstant())).toBe(true);
    expect(yuga.with(conversions)(zoned).toPlainDate().equals(zoned.toPlainDate())).toBe(true);
  });

  it("Should inspect readably", () => {
    expect(inspect(yuga.tz("2024-05-15 10:20:30.040", "Asia/Kolkata"))).toBe(
      "Yuga<2024-05-15T10:20:30.040+05:30 Asia/Kolkata>"
    );
  });
});

// NOTE: The same smoke tests as `tests/unit/sanity.test.ts`, against the built bundle.

describeSanity(module, [
  augment,
  bounds,
  conversions,
  diff,
  format,
  get,
  locales,
  setters,
  weeks,
  zoneNames,
]);

describe("Frozen intrinsics", () => {
  it("should install every addon, and read objects with inputs", () => {
    // NOTE: As `SES`'s lockdown: an assignment to an inherited built-in method throws. The other
    // realm is made first, `vm` doesn't start over frozen prototypes.
    const result = run(`
      import { runInNewContext } from "node:vm";

      const foreign = runInNewContext("({ hour: 9 })");

      for (const builtin of [Object, Array, Map, WeakMap, Date, Function, String, RegExp])
        Object.freeze(builtin.prototype);
      Object.freeze(Intl);
      for (const key of Object.getOwnPropertyNames(Intl)) Object.freeze(Intl[key].prototype);

      const { yuga } = await import("yugajs");
      const addons = await import("yugajs/addons");
      const failed = [];

      for (const [name, addon] of Object.entries(addons)) {
        try {
          yuga.with(addon);
        } catch {
          failed.push(name);
        }
      }

      const factory = yuga.with(addons.inputs);
      const start = factory("2024-05-15T00:00:00");
      const bare = Object.assign(Object.create(null), { hour: 9 });
      const hours = [{ hour: 9 }, foreign, bare].flatMap((object) => [
        factory(object).hour(),
        start.set(object).hour(),
        start.add(object).hour(),
      ]);

      console.log(JSON.stringify({ count: Object.keys(addons).length, failed, hours }));
    `);

    expect(result).toEqual({
      count: expect.any(Number),
      failed: [],
      hours: Array(9).fill(9),
    });
    expect(result).not.toHaveProperty("count", 0);
  });
});
