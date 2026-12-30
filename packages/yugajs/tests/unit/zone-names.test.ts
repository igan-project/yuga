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

describe("toString()", () => {
  it("should be Temporal's text with and without the addon, so it reads back", () => {
    for (const made of [yuga, base]) {
      expect(String(made.tz("2026-12-21 10:00", "Asia/Jerusalem"))).toBe(
        "2026-12-21T10:00:00+02:00[Asia/Jerusalem]"
      );
    }

    expect(yuga(NaN).toString()).toBe("Invalid Date");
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

describe("toUTCString() is the addon's", () => {
  const epochs = [0, Date.UTC(2024, 4, 15, 10, 20, 30), Date.UTC(2026, 11, 21), -62198755200000];

  it("should write toUTCString() the same as Date, in any zone", () => {
    for (const epoch of epochs) {
      expect(yuga.tz(epoch, "Asia/Tokyo").toUTCString()).toBe(new Date(epoch).toUTCString());
    }

    expect(yuga(NaN).toUTCString()).toBe("Invalid Date");
  });

  it("should not have toUTCString without the addon", () => {
    expect("toUTCString" in base.utc("2024-05-15")).toBe(false);
  });
});
