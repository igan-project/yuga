import { yuga } from "@/index.js";
import { forgetSystemZone } from "@/internal.js";
import { parseZone } from "@/plugin/parse-zone/index.js";
import moment from "moment";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

yuga.plug(parseZone);

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime.

/**
 * Node.js's environment, typed here since the project doesn't load Node.js's types. Setting `TZ`
 * changes the system's time zone of `Date`, `Intl` and `Temporal.Now` at runtime.
 */
const { env } = (
  globalThis as unknown as {
    process: { env: Record<string, string | undefined> };
  }
).process;
const zone = env["TZ"];

describe("System time zone", () => {
  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;

    yuga.tz.setDefault();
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
});

describe("System time zone fields", () => {
  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;

    forgetSystemZone();
  });

  // NOTE: Epochs around DST transitions, before 1970 (LMT in some zones) and far in the future.
  const epochs = [
    Date.UTC(2024, 2, 10, 6, 59, 59, 999),
    Date.UTC(2024, 2, 10, 7),
    Date.UTC(2024, 2, 10, 8),
    Date.UTC(2024, 10, 3, 5, 59, 59, 999),
    Date.UTC(2024, 10, 3, 6),
    Date.UTC(2024, 10, 3, 7),
    Date.UTC(2024, 3, 6, 15, 29, 59),
    Date.UTC(2024, 9, 5, 15, 30),
    Date.UTC(2024, 3, 6, 2, 45),
    Date.UTC(1969, 11, 31, 23, 59, 59, 999),
    Date.UTC(1900, 0, 1),
    Date.UTC(1883, 10, 18, 17),
    Date.UTC(1500, 5, 15, 12),
    Date.UTC(1971, 9, 31, 1),
    Date.UTC(2500, 6, 1, 12, 34, 56, 789),
    Date.UTC(9999, 11, 31, 23),
    -8.64e15,
    8.64e15,
    0,
  ];

  it("should read the fields of Date in the system's time zone", () => {
    for (const timeZone of [
      "America/New_York",
      "Australia/Lord_Howe",
      "Asia/Kolkata",
      "UTC",
      "Pacific/Chatham",
      "Europe/London",
    ]) {
      env["TZ"] = timeZone;
      forgetSystemZone();

      for (const epoch of epochs) {
        const date = new Date(epoch);
        const instance = yuga(epoch);

        expect(
          [
            timeZone,
            epoch,
            instance.year(),
            instance.month(),
            instance.date(),
            instance.hour(),
            instance.minute(),
            instance.second(),
            instance.millisecond(),
            instance.day(),
            epoch < 0 ? 0 : instance.utcOffset(),
          ],
          `${timeZone} ${epoch}`
        ).toEqual([
          timeZone,
          epoch,
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          date.getHours(),
          date.getMinutes(),
          date.getSeconds(),
          date.getMilliseconds(),
          date.getDay(),
          epoch < 0 ? 0 : Math.trunc(-date.getTimezoneOffset()) + 0,
        ]);
      }
    }
  });
});

const unknown = (id: string | undefined, offset: number) => {
  vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue(<string>id);
  vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(offset);
  forgetSystemZone();
  onTestFinished(() => {
    vi.restoreAllMocks();
    forgetSystemZone();
  });
};

describe("An unknown system time zone", () => {
  it.each([
    ["Etc/Unknown", -330, "+05:30", "2024-05-15T15:30:00+05:30"],
    [undefined, 300, "-05:00", "2024-05-15T05:00:00-05:00"],
    ["Foo/Bar", 0, "UTC", "2024-05-15T10:00:00+00:00"],
    ["", -45, "+00:45", "2024-05-15T10:45:00+00:45"],
  ])("should fall back to a fixed offset for %j", (id, offset, expected, text) => {
    unknown(id, offset);

    expect(yuga.tz.guess()).toBe(expected);

    const instance = yuga(Date.UTC(2024, 4, 15, 10));

    expect(instance.hour()).toBe(+text.slice(11, 13));
    expect(instance.format()).toBe(text);
    expect(yuga("2024-05-15T10:00").utcOffset()).toBe(0 - offset);
  });
});
