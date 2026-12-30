// cspell:ignore hans hant yue
// NOTE: A date's `toLocaleString` with the `locales` addon (`dateText`): the text of
// `Intl.DateTimeFormat` for the date's zone and calendar, with `Temporal`'s defaults.
import { chronology } from "@/addons/chronology/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it } from "vitest";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(locales, chronology));

const iso = "2024-05-15T14:03:05.123456789Z";
const date = read(yuga(iso).tz("America/New_York"));

const numeric: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
};

// NOTE: The oracle, with narrow no-break spaces as spaces (as core writes them).
const intl = (
  tag: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions,
  timeZone = "America/New_York"
): string =>
  new Intl.DateTimeFormat(tag, { timeZone, ...options })
    .format(date.valueOf())
    .replaceAll("\u202f", " ");

describe("toLocaleString with the locales addon", () => {
  it("writes Intl's patterns where Temporal's of Node.js differ", () => {
    expect(date.toLocaleString("ja", { dateStyle: "long" })).toBe("2024年5月15日");
  });

  it.each(["en-US", "de", "ja", "zh-CN", "fr-CA"])("writes Intl's text in %s", (tag) => {
    const options: Intl.DateTimeFormatOptions[] = [
      { dateStyle: "full", timeStyle: "long" },
      { dateStyle: "medium" },
      { timeStyle: "short", hour12: false },
      { year: "numeric", month: "long" },
      { weekday: "short", hour: "2-digit", hourCycle: "h23" },
      { minute: "2-digit", second: "2-digit", fractionalSecondDigits: 3 },
      { hour: "numeric", timeZoneName: "longOffset" },
      { dayPeriod: "long" },
    ];

    for (const option of options) expect(date.toLocaleString(tag, option)).toBe(intl(tag, option));
  });

  it("keeps Temporal's default text, the date, the time and the zone name", () => {
    expect(date.toLocaleString("en-US")).toBe("5/15/2024, 10:03:05 AM EDT");
    expect(date.toLocaleString("en-US", {})).toBe("5/15/2024, 10:03:05 AM EDT");
    // NOTE: The engine's `Temporal` text, `Intl`'s of the same fields pads the hour otherwise.
    const midnight = read(yuga.utc("2024-03-05"));

    expect(midnight.toLocaleString("de")).toBe(midnight.toTemporal().toLocaleString("de"));
  });

  it("writes them with an hour cycle or an era and no field", () => {
    expect(date.toLocaleString("en-US", { hour12: false })).toBe("5/15/2024, 10:03:05 EDT");
    expect(date.toLocaleString("en-US", { hourCycle: "h23" })).toBe("5/15/2024, 10:03:05 EDT");
    expect(date.toLocaleString("ja", { era: "short" })).toBe(
      intl("ja", { ...numeric, era: "short", timeZoneName: "short" })
    );
    expect(date.toLocaleString("en-US", { year: "numeric" })).toBe("2024");
  });

  it("writes the date's own day before 1582, the hour padded as later", () => {
    const old = read(yuga.utc("1500-05-15T05:06:07Z"));

    // NOTE: Node.js's `Temporal` writes the Julian date here, May the 5th.
    expect(old.toLocaleString("en-US")).toBe("5/15/1500, 5:06:07 AM UTC");
    // NOTE: Padded as the engine's text of a later date (Safari's `de` isn't).
    const later = read(yuga.utc("1900-05-15T05:06:07Z")).toLocaleString("de");

    expect(old.toLocaleString("de")).toBe(later.replace("1900", "1500"));
    expect(old.toLocaleString(["de"], {})).toBe(later.replace("1900", "1500"));
    expect(old.toLocaleString("en-US", { timeZoneName: "long" })).toBe(
      "5/15/1500, 5:06:07 AM Coordinated Universal Time"
    );
    expect(old.chronology("gregory").toLocaleString("en-US")).toContain("5/15/1500, 5:06:07 AM");
    expect(old.toLocaleString("en-US", { timeZone: "UTC" })).toBe(old.toString());
    expect(old.toLocaleString("en-US", <never>null)).toBe(old.toString());
  });

  it("takes a list, an Intl.Locale and the date's own locale", () => {
    const long: Intl.DateTimeFormatOptions = { dateStyle: "long" };

    expect(date.toLocaleString(["xx", "ja"], long)).toBe("2024年5月15日");
    expect(date.toLocaleString(new Intl.Locale("ja"), long)).toBe("2024年5月15日");
    expect(date.locale("ja").toLocaleString(undefined, long)).toBe("2024年5月15日");
  });

  it("writes the host's locale for a list Intl has none of", () => {
    const long: Intl.DateTimeFormatOptions = { dateStyle: "long" };

    expect(date.toLocaleString(["xx"], long)).toBe(intl(["xx"], long));
  });

  it("reads an option each time", () => {
    const options: Intl.DateTimeFormatOptions = { dateStyle: "long" };

    expect(date.toLocaleString("en-US", options)).toBe("May 15, 2024");
    options.dateStyle = "short";
    expect(date.toLocaleString("en-US", options)).toBe("5/15/24");
  });

  it("reads an option that isn't a primitive", () => {
    const option = <never>{ dateStyle: new String("long"), timeStyle: "short" };

    expect(date.toLocaleString("en-US", option)).toBe(
      intl("en-US", { dateStyle: "long", timeStyle: "short" })
    );
  });

  it.each(["+05:30", "-09:45", "UTC", "Pacific/Chatham"])("writes the time in %s", (zone) => {
    const option: Intl.DateTimeFormatOptions = { dateStyle: "long", timeStyle: "long" };

    expect(read(date.tz(zone)).toLocaleString("en-US", option)).toBe(intl("en-US", option, zone));
  });

  it("writes the date's calendar, the locale's own for an ISO date", () => {
    const long: Intl.DateTimeFormatOptions = { dateStyle: "long" };

    expect(date.chronology("hebrew").toLocaleString("en-US", long)).toBe("7 Iyar 5784");
    expect(date.toLocaleString("fa", long)).toBe(intl("fa", long));
  });

  it("keeps Temporal's answer where Intl has none", () => {
    expect(date.toLocaleString("en-US", { timeZone: "UTC" })).toBe(date.toString());
    expect(date.toLocaleString("en-US", { dateStyle: "long", year: "numeric" })).toBe(
      date.toString()
    );
    expect(date.toLocaleString("en-US", <never>null)).toBe(date.toString());
    expect(date.toLocaleString("en-US", { month: <never>"nope" })).toBe(date.toString());
    // NOTE: Options that aren't an object are `Temporal`'s to read.
    expect(date.toLocaleString("en-US", <never>"long")).toBe("5/15/2024, 10:03:05 AM EDT");
    // NOTE: A locale of another calendar than the date's.
    expect(date.chronology("hebrew").toLocaleString("en-US", { calendar: "persian" })).toBe(
      date.chronology("hebrew").toString()
    );
    expect(
      date.chronology("hebrew").toLocaleString("en-US", { calendar: "persian", dateStyle: "long" })
    ).toBe(date.chronology("hebrew").toString());
    expect(yuga.utc("nope").toLocaleString("ja")).toBe("Invalid Date");
  });
});
