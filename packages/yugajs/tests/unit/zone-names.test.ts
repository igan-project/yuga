import { locales } from "@/addons/locales/index.js";
import { zoneNames } from "@/addons/zone-names/index.js";
import { yuga as base } from "@/index.js";
import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone.js";
import utc from "dayjs/plugin/utc.js";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

// NOTE: `locales` is for the case that the name is in en-US whatever the locale.
const yuga = valid(base.with(zoneNames, locales));

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * The name of the system's time zone at an instant, in `Intl`'s en-US.
 */
const systemName = (value: string, timeZoneName: "short" | "long"): string | undefined =>
  new Intl.DateTimeFormat("en-US", { timeZoneName })
    .formatToParts(new Date(value))
    .find(({ type }) => type === "timeZoneName")?.value;

describe("offsetName(type?)", () => {
  it.each([
    ["2024-05-15T10:00:00Z", "America/New_York"],
    ["2024-01-15T10:00:00Z", "America/New_York"],
    ["2024-05-15T10:00:00Z", "Europe/Paris"],
    ["2024-01-15T10:00:00Z", "Asia/Tokyo"],
    ["2024-05-15T10:00:00Z", "Australia/Sydney"],
    ["2024-05-15T10:00:00Z", "Asia/Kolkata"],
  ])("should match Day.js for %s in %s", (value, zone) => {
    const mine = yuga(value).tz(zone);
    const theirs = dayjs(value).tz(zone);

    expect(read(mine).offsetName()).toBe(theirs.offsetName());
    expect(read(mine).offsetName("short")).toBe(theirs.offsetName("short"));
    expect(read(mine).offsetName("long")).toBe(theirs.offsetName("long"));
  });

  it("should always match Intl, names can change without a transition", () => {
    for (const zone of [
      "Africa/Casablanca",
      "America/Chihuahua",
      "America/Adak",
      "Europe/Dublin",
    ]) {
      for (let epoch = -1; epoch < 4e12; epoch += 1e11) {
        for (const timeZoneName of ["short", "long"] as const) {
          expect(yuga(epoch, { zone }).offsetName(timeZoneName)).toBe(
            new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName })
              .formatToParts(epoch)
              .find(({ type }) => type === "timeZoneName")?.value
          );
        }
      }
    }
  });

  it("should name the system's time zone", () => {
    expect(yuga("2024-05-15T10:00:00Z").offsetName()).toBe(
      systemName("2024-05-15T10:00:00Z", "short")
    );
    expect(yuga("2024-01-15T10:00:00Z").offsetName("long")).toBe(
      systemName("2024-01-15T10:00:00Z", "long")
    );
  });

  it("should be in en-US whatever the locale", () => {
    expect(yuga("2024-05-15T10:00:00Z", { locale: "fr" }).offsetName("long")).toBe(
      systemName("2024-05-15T10:00:00Z", "long")
    );
    expect(
      yuga.tz("2024-05-15T10:00:00Z", "America/New_York").locale("fr").offsetName("long")
    ).toBe("Eastern Daylight Time");
  });

  it("should name UTC", () => {
    expect(yuga("2024-05-15T10:00:00Z").utc().offsetName()).toBe("UTC");
    expect(yuga("2024-05-15T10:00:00Z").utc().offsetName("long")).toBe(
      "Coordinated Universal Time"
    );
  });

  it("should be Invalid Date when invalid (Day.js throws)", () => {
    expect(yuga(NaN).offsetName()).toBe("Invalid Date");
    expect(yuga(NaN).offsetName("long")).toBe("Invalid Date");
  });
});

describe("the time zone name in toString()", () => {
  it("should end with the name of a named time zone with the addon", () => {
    expect(yuga.tz("2026-12-21 10:00", "Asia/Jerusalem").toString()).toBe(
      "Mon Dec 21 2026 10:00:00 GMT+0200 (Israel Standard Time)"
    );
    expect(yuga.tz("2024-05-15 12:00", "America/New_York").toString()).toBe(
      "Wed May 15 2024 12:00:00 GMT-0400 (Eastern Daylight Time)"
    );
  });

  it("should end at the offset without the addon, in every engine", () => {
    expect(String(base.tz("2026-12-21 10:00", "Asia/Jerusalem"))).toBe(
      "Mon Dec 21 2026 10:00:00 GMT+0200"
    );
    expect(String(base.tz("2024-05-15 12:00", "America/New_York"))).toBe(
      "Wed May 15 2024 12:00:00 GMT-0400"
    );
  });

  it("should end at +0000 for UTC without the addon", () => {
    expect(String(read(base("2026-12-21T10:00:00Z")).utc())).toBe(
      "Mon Dec 21 2026 10:00:00 GMT+0000"
    );
  });

  it("should be Invalid Date when invalid, with and without the addon", () => {
    expect(String(base(NaN))).toBe("Invalid Date");
    expect(yuga(NaN).toString()).toBe("Invalid Date");
  });

  it("should be the string of Date in the system's time zone with the addon, the offset only without", () => {
    const date = new Date(2024, 4, 15, 12);

    expect(String(base(date))).toBe(date.toString().replace(/ \(.*\)$/, ""));
    expect(yuga(date).toString()).toBe(date.toString());
  });

  it("should leave toUTCString() as it is", () => {
    const epoch = Date.UTC(2026, 11, 21, 8);

    expect("toUTCString" in base.tz(epoch, "Asia/Jerusalem")).toBe(false);
    expect(yuga.tz(epoch, "Asia/Jerusalem").toUTCString()).toBe(new Date(epoch).toUTCString());
  });
});

describe("zoneNames", () => {
  it("should add offsetName only to the factory that has it", () => {
    expect("offsetName" in base(0)).toBe(false);
    expect("offsetName" in yuga(0)).toBe(true);
    expect("offsetName" in base.with(locales)(0)).toBe(false);
  });
});

describe("toString() with names and toUTCString() are the addon's", () => {
  const epochs = [0, Date.UTC(2024, 4, 15, 10, 20, 30), Date.UTC(2026, 11, 21), -62198755200000];

  it("should write toUTCString() the same as Date, in any zone", () => {
    for (const epoch of epochs) {
      expect(yuga.tz(epoch, "Asia/Tokyo").toUTCString()).toBe(new Date(epoch).toUTCString());
    }

    expect(yuga(NaN).toUTCString()).toBe("Invalid Date");
  });

  it("should write toString() the same as Date up to the name, in a named zone", () => {
    for (const epoch of epochs) {
      expect(yuga.tz(epoch, "UTC").toString()).toMatch(
        new RegExp(`^${new Date(epoch).toUTCString().slice(0, 3)} `)
      );
    }

    expect(yuga.tz(Date.UTC(-1, 0, 1), "UTC").toString()).toBe(
      "Fri Jan 01 -0001 00:00:00 GMT+0000 (Coordinated Universal Time)"
    );
  });

  it("should not have toUTCString or the name without the addon", () => {
    const plain = base.utc("2024-05-15");

    expect("toUTCString" in plain).toBe(false);
    expect(String(plain)).toBe("Wed May 15 2024 00:00:00 GMT+0000");
  });
});
