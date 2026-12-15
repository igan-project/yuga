import { isDST } from "@/extension/is-dst/index.js";
import { yuga } from "@/index.js";
import { forgetSystemZone } from "@/internal.js";
import { parseZone } from "@/plugin/parse-zone/index.js";
import moment from "moment";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";

yuga.plug(parseZone);

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime.

/**
 * Node.js's environment, typed here since the project doesn't load Node.js's types. Setting `TZ`
 * changes the system's time zone of `Date`, `Intl` and `Temporal.Now` at runtime.
 */
const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process;
const zone = env["TZ"];

describe("System time zone", () => {
  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;

    yuga.tz.setDefault();
  });

  it("should keep a default time zone set to the system's when TZ changes", () => {
    env["TZ"] = "America/New_York";
    yuga.tz.setDefault("America/New_York");
    env["TZ"] = "Asia/Tokyo";

    const instance = yuga("2024-05-15 10:00");

    expect(instance.tz()).toBe("America/New_York");
    expect(instance.format()).toBe("2024-05-15T10:00:00-04:00");
    expect(yuga(Date.UTC(2024, 4, 15, 14)).hour()).toBe(10);

    // NOTE: No default follows the system's time zone.
    yuga.tz.setDefault();

    expect(yuga("2024-05-15 10:00").format()).toBe("2024-05-15T10:00:00+09:00");
  });

  it("should follow runtime changes to TZ", () => {
    const epoch = Date.UTC(2024, 4, 15, 10);

    env["TZ"] = "America/New_York";

    const before = yuga(epoch);

    expect(before.offsetName()).toBe("EDT");
    expect(before.offsetName("long")).toBe("Eastern Daylight Time");
    expect(before.toString()).toBe("Wed May 15 2024 06:00:00 GMT-0400 (Eastern Daylight Time)");
    expect(before.toTemporal()!.timeZoneId).toBe("America/New_York");

    env["TZ"] = "Asia/Tokyo";

    const after = yuga(epoch);

    expect(after.offsetName()).toBe("GMT+9");
    expect(after.offsetName("long")).toBe("Japan Standard Time");
    expect(after.toString()).toBe("Wed May 15 2024 19:00:00 GMT+0900 (Japan Standard Time)");
    expect(after.toTemporal()!.timeZoneId).toBe("Asia/Tokyo");
    expect(after.tz()).toBe("Asia/Tokyo");
    // NOTE: The names and the string of an existing instance aren't cached either.
    expect(before.offsetName("long")).toBe("Japan Standard Time");
  });

  it("should read a wall clock at the new offset after TZ changes to another", () => {
    env["TZ"] = "America/New_York";
    // NOTE: Arithmetic reads the id again when the cached one's offset is another (any earlier test's).
    yuga(Date.UTC(2024, 4, 15)).add(1, "day");

    expect(yuga("2024-05-15 10:30").toISOString()).toBe("2024-05-15T14:30:00.000Z");

    // NOTE: The cached id is still New York's, `Date` has another offset for the wall clock.
    env["TZ"] = "Asia/Kolkata";

    expect(yuga("2024-05-15 10:30").toISOString()).toBe("2024-05-15T05:00:00.000Z");
    expect(yuga("2024-05-15 10:30").utcOffset()).toBe(330);
  });

  // NOTE: The cached id of the system's time zone is UTC's, which has London's offset at that
  // instant: `Date` a day and a half before has another. https://github.com/igan-project/yuga/issues/264
  it("should read a repeated wall clock after TZ changes to a zone with the same offset", () => {
    env["TZ"] = "UTC";
    // NOTE: Arithmetic reads the id again when the cached one's offset is another (any earlier test's).
    yuga(Date.UTC(1971, 9, 30)).add(1, "day");
    env["TZ"] = "Europe/London";

    // NOTE: 02:00 happened twice, the earlier one is BST's (`Date` and Temporal's "compatible").
    expect(yuga("1971-10-31 02:00").toISOString()).toBe("1971-10-31T01:00:00.000Z");
    expect(new Date(1971, 9, 31, 2).toISOString()).toBe("1971-10-31T01:00:00.000Z");
  });

  it("should check the epochs against Date when the cached id is another zone's", () => {
    env["TZ"] = "UTC";
    // NOTE: The cached id is UTC's, which has London's offset at the instance but not a day before.
    yuga(Date.UTC(1971, 9, 31, 5)).add(1, "day");
    env["TZ"] = "Europe/London";

    // NOTE: The start of the day is still BST's (`+01:00`), UTC's window doesn't have it.
    expect(
      yuga(Date.UTC(1971, 9, 31, 5))
        .startOf("day")
        .toISOString()
    ).toBe("1971-10-30T23:00:00.000Z");
    expect(new Date(1971, 9, 31).toISOString()).toBe("1971-10-30T23:00:00.000Z");
  });

  it("should read a repeated wall clock after TZ changes once the cached id is forgotten", () => {
    // NOTE: The steps of the `it.fails` above, with the cached id forgotten (what `useSystemZone`
    // does in the tests).
    env["TZ"] = "UTC";
    yuga(Date.UTC(1971, 9, 30)).add(1, "day");
    env["TZ"] = "Europe/London";
    forgetSystemZone();

    expect(yuga("1971-10-31 02:00").toISOString()).toBe("1971-10-31T01:00:00.000Z");
  });

  it("should read a parseZone wall clock only Date reads in UTC, whatever the system's zone", () => {
    // NOTE: Moment.js falls back to `Date` for these, and warns about it once. The fallback is what
    // the test compares against, the warning is only noise.
    const { suppressDeprecationWarnings } = moment;

    moment.suppressDeprecationWarnings = true;
    onTestFinished(() => {
      moment.suppressDeprecationWarnings = suppressDeprecationWarnings;
    });

    for (const timeZone of ["America/New_York", "Asia/Jerusalem", "Asia/Kolkata"]) {
      env["TZ"] = timeZone;

      for (const input of ["May 15 2024 10:00", "Mon, 01 Jan 2024 10:00:00"]) {
        const instance = yuga.parseZone(input);

        expect([timeZone, input, instance.format(), instance.isUTC()]).toEqual([
          timeZone,
          input,
          moment.parseZone(input).format(),
          true,
        ]);
      }
      expect(yuga.parseZone("May 15 2024 10:00").format()).toBe("2024-05-15T10:00:00Z");
      expect(yuga.parseZone("May 15 2024 10:00 GMT+0530").format()).toBe(
        "2024-05-15T10:00:00+05:30"
      );
    }
  });

  it("should follow runtime changes to TZ in isDST", () => {
    yuga.extend(isDST);
    env["TZ"] = "America/New_York";

    expect(yuga("2024-07-01T12:00").isDST()).toBe(true);
    expect(yuga("2024-01-15T12:00").isDST()).toBe(false);

    // NOTE: The standard offsets are cached by the id of the system's time zone, not by `undefined`.
    env["TZ"] = "Australia/Sydney";

    expect(yuga("2024-07-01T12:00").isDST()).toBe(false);
    expect(yuga("2024-01-15T12:00").isDST()).toBe(true);
  });
});
