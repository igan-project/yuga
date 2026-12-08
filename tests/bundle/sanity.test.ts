import * as module from "yugajs";
import { Yuga, yuga } from "yugajs";
import { defineExtension } from "yugajs/extension";
import { customParseFormat } from "yugajs/extension/custom-parse-format";
import { definePlugin } from "yugajs/plugin";
import { inspect } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { describeSanity } from "../shared/sanity.js";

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
    expect(yuga.plug).toBeTypeOf("function");
  });

  it("Should contain time value function (`millisecond()`, `second()`, `minute()` etc..)", () => {
    expect(yuga().millisecond()).toBeDefined();
    expect(yuga().second()).toBeDefined();
    expect(yuga().minute()).toBeDefined();
    expect(yuga().hour()).toBeDefined();
    expect(yuga().day()).toBeDefined();
    expect(yuga().week()).toBeDefined();
    expect(yuga().month()).toBeDefined();
    expect(yuga().quarter()).toBeDefined();
    expect(yuga().year()).toBeDefined();
  });
});

describe("Public API", () => {
  it("Should add, subtract, start and end units", () => {
    const instance = yuga("2024-01-31 10:20");

    expect(instance.add(1, "month").date()).toBe(29);
    expect(instance.subtract(1, "day").date()).toBe(30);
    expect(instance.startOf("month").date()).toBe(1);
    expect(instance.endOf("day").hour()).toBe(23);
    expect(instance.startOf("isoWeek").day()).toBe(1);
  });

  it("Should diff and compare", () => {
    expect(yuga("2024-05-15").diff("2024-01-31", "month", true)).toBeCloseTo(3.48, 2);
    expect(yuga("2024-02-29").diff("2024-01-31", "month", { exact: true })).toBe(1);
    expect(yuga("2024-05-13").isSame("2024-05-12", "week")).toBe(true);
    expect(yuga("2024-05-13").isBefore("2024-05-14", "day")).toBe(true);
    expect(yuga("2024-05-13").isAfter("2024-05-12")).toBe(true);
  });

  it("Should format in locales", () => {
    expect(yuga("2024-05-15 13:00").format("dddd, MMMM Do YYYY h A")).toBe(
      "Wednesday, May 15th 2024 1 PM"
    );
    expect(yuga("2024-05-15").locale("fr").format("dddd D MMMM")).toBe("mercredi 15 mai");
    expect(yuga("2024-05-15", { locale: "de" }).locale()).toBe("de");
    expect(yuga.locale()).toBe("en");
    expect(yuga.Ls).toBe(yuga.locales);
    expect(yuga.en.name).toBe("en");
  });

  it("Should parse formats, options and time zones", () => {
    // NOTE: Formats need the extension, they're invalid in core.
    expect(yuga("15 mai 2024", "D MMMM YYYY", "fr").isValid()).toBe(false);
    yuga.extend(customParseFormat);

    expect(+yuga("15 mai 2024", "D MMMM YYYY", "fr")).toBe(+yuga("2024-05-15"));
    expect(+yuga("2024-05-15T10:20:30+02:00", "YYYY-MM-DDTHH:mm:ssZ")).toBe(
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

    expect(yuga(zoned).toTemporal()).toBe(zoned);
    expect(yuga(zoned).toInstant().equals(zoned.toInstant())).toBe(true);
    expect(yuga(zoned).toPlainDate().equals(zoned.toPlainDate())).toBe(true);
  });

  it("Should inspect readably", () => {
    expect(inspect(yuga.tz("2024-05-15 10:20:30.040", "Asia/Kolkata"))).toBe(
      "Yuga<2024-05-15T10:20:30.040+05:30 Asia/Kolkata>"
    );
  });
});

// NOTE: The same smoke tests as `tests/unit/sanity.test.ts`, against the built bundle.

describeSanity(module);

describe("Subpath exports", () => {
  it("should export the extension and plugin helpers", () => {
    const extension = vi.fn<(config: number, yugaClass: unknown) => void>();
    const plugin = vi.fn<(config: number, factory: unknown) => void>();

    expect(defineExtension(extension)).toBe(extension);
    expect(definePlugin(plugin)).toBe(plugin);

    yuga.extend(defineExtension(extension), 1);
    yuga.plug(definePlugin(plugin), 2);

    expect(extension).toHaveBeenCalledWith(1, Yuga, yuga);
    expect(plugin).toHaveBeenCalledWith(2, yuga, Yuga);
  });
});
