import { yuga as core } from "@/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { isDST } from "@/addons/is-dst/index.js";
import { forgetSystemZone, fromWall } from "@/internal.js";
import { parseZone } from "@/addons/parse-zone/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { periods } from "@/addons/periods/index.js";
import moment from "moment";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { utcOffsetOf, stubSystemZone, useDateBackedZone, useSystemZone } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(base.with(parseZone, periods, recurrence, isDST, lenientParse, preciseDiff));

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime.

/**
 * Node.js's environment, typed here since the project doesn't load Node.js's types. Setting `TZ`
 * changes the system's time zone of `Date`, `Intl` and `Temporal.Now` at runtime.
 */
const { env } = (
  globalThis as typeof globalThis & {
    process: { env: Record<string, string | undefined> };
  }
).process;
const zone = env["TZ"];

describe("System time zone", () => {
  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;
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
            instance.year,
            instance.month - 1,
            instance.day,
            instance.hour,
            instance.minute,
            instance.second,
            instance.millisecond,
            instance.dayOfWeek % 7,
            epoch < 0 ? 0 : utcOffsetOf(instance),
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
  // NOTE: The local getters of a fixed offset, core reads the wall clock from them.
  for (const name of ["FullYear", "Month", "Date", "Hours", "Minutes", "Seconds", "Milliseconds"]) {
    vi.spyOn(Date.prototype, <"getDate">`get${name}`).mockImplementation(function (this: Date) {
      return new Date(this.getTime() - offset * 6e4)[<"getUTCDate">`getUTC${name}`]();
    });
  }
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

    expect(instance.hour).toBe(+text.slice(11, 13));
    expect(instance.format()).toBe(text);
    expect(utcOffsetOf(yuga("2024-05-15T10:00"))).toBe(0 - offset);
  });
});

/**
 * Sets the runner's zone to New York's (`Date`, `Intl` and `Temporal.Now`, whatever it is) with the
 * clock at January 2024, and makes `Temporal` give another id: the way a `TZ` with daylight saving
 * time that `Temporal` doesn't read would be, as `Date` still has the rules. `offsetAt` is the
 * offset in 2024 (300 minutes in winter, 240 between March 10th 07:00 UTC and November 3rd 06:00
 * UTC).
 */
const dstDate = (id: string) => {
  const start = Date.UTC(2024, 2, 10, 7);
  const end = Date.UTC(2024, 10, 3, 6);
  const offsetAt = (epoch: number) => (epoch >= start && epoch < end ? 240 : 300);

  useSystemZone("America/New_York");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.UTC(2024, 0, 15, 17));
  vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue(id);

  forgetSystemZone();
  onTestFinished(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    forgetSystemZone();
  });

  return { offsetAt };
};

describe("A system time zone Date has the rules of", () => {
  it.each(["Etc/Unknown", "UTC", ""])(
    "should read the offset of Date in every epoch, whatever Temporal says (%j)",
    (id) => {
      const { offsetAt } = dstDate(id);

      for (const epoch of [
        Date.UTC(2024, 0, 15, 12),
        Date.UTC(2024, 2, 10, 6, 59, 59, 999),
        Date.UTC(2024, 2, 10, 7),
        Date.UTC(2024, 6, 15, 12),
        Date.UTC(2024, 10, 3, 5, 59, 59, 999),
        Date.UTC(2024, 10, 3, 6),
        Date.UTC(2024, 11, 15, 12),
      ]) {
        const instance = yuga(epoch);
        const wall = new Date(epoch - offsetAt(epoch) * 6e4);

        expect([epoch, instance.hour, instance.day, utcOffsetOf(instance)], `${epoch}`).toEqual([
          epoch,
          wall.getUTCHours(),
          wall.getUTCDate(),
          -offsetAt(epoch),
        ]);
      }
    }
  );

  it("should read the same wall clock in both halves of the year", () => {
    dstDate("Etc/Unknown");

    expect(yuga(Date.UTC(2024, 0, 15, 17)).hour).toBe(12);
    expect(yuga(Date.UTC(2024, 6, 15, 16)).hour).toBe(12);
  });

  it("should convert wall clocks with Date", () => {
    dstDate("Etc/Unknown");

    for (const month of [0, 5]) {
      const instance = yuga(Date.UTC(2024, month, 15, 12));
      const moved = instance.add(1, "month").subtract(1, "month");

      expect(moved.valueOf()).toBe(instance.valueOf());
      expect(moved.hour).toBe(instance.hour);
      expect(instance.startOf("day").hour).toBe(0);
    }
  });

  it("should keep the offset of the instance in a repeated wall clock", () => {
    dstDate("Etc/Unknown");

    // NOTE: 01:30 twice on November 3rd 2024, EDT then EST.
    const first = yuga(Date.UTC(2024, 10, 3, 5, 30));
    const second = yuga(Date.UTC(2024, 10, 3, 6, 30));

    expect(first.set("minute", 0).valueOf()).toBe(Date.UTC(2024, 10, 3, 5));
    expect(second.set("minute", 0).valueOf()).toBe(Date.UTC(2024, 10, 3, 6));
    expect(second.set("minute", 45).valueOf()).toBe(Date.UTC(2024, 10, 3, 6, 45));
  });

  it("should read the exact offset of Date (seconds before 1883), not its whole minutes", () => {
    useSystemZone("America/New_York");
    vi.spyOn(Temporal.Now, "timeZoneId").mockReturnValue("Etc/Unknown");
    forgetSystemZone();
    onTestFinished(() => {
      vi.restoreAllMocks();
      forgetSystemZone();
    });

    // NOTE: New York's local mean time, -4:56:02.
    for (const epoch of [
      Date.UTC(1850, 5, 15, 12, 30, 15, 123),
      Date.UTC(1850, 0, 1, 0, 0, 59, 999),
    ]) {
      const date = new Date(epoch);
      const instance = yuga(epoch);

      expect([instance.hour, instance.minute, instance.second, instance.millisecond]).toEqual([
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
        date.getMilliseconds(),
      ]);
      expect(instance.set("millisecond", instance.millisecond).valueOf()).toBe(epoch);
      expect(instance.set("millisecond", 7).valueOf()).toBe(new Date(date).setMilliseconds(7));
      expect(instance.add(1, "second").valueOf()).toBe(epoch + 1e3);
    }
  });

  it("should truncate a fractional year the same as the UTC path before adding the cycle", () => {
    dstDate("Etc/Unknown");

    expect(fromWall([-0.5, 0, 1, 0, 0, 0, 0], undefined)).toBe(
      fromWall([0, 0, 1, 0, 0, 0, 0], undefined)
    );
  });

  it("should start a day of the shift addon in any month, with Date's offset", () => {
    const { offsetAt } = dstDate("Etc/Unknown");

    for (const month of ["01", "07"]) {
      const start = yuga.periods(`2024-${month}-15T12:00`, { day: "02:30" }).startOf("day");

      expect(start.valueOf()).toBe(
        Date.UTC(2024, Number(month) - 1, 15, 2, 30) +
          offsetAt(Date.UTC(2024, Number(month) - 1, 15, 12)) * 6e4
      );
    }
  });

  it.each(["Etc/Unknown", "America/New_York"])(
    "should start a shifted day a transition skips at the transition (%j)",
    (id) => {
      dstDate(id);

      // NOTE: 02:30 on March 10th 2024 doesn't exist, the day starts at the transition (03:00 EDT).
      expect(yuga.periods("2024-03-10T12:00", { day: "02:30" }).startOf("day").valueOf()).toBe(
        Date.UTC(2024, 2, 10, 7)
      );
      expect(yuga.periods("2024-03-11T12:00", { day: "02:30" }).startOf("day").valueOf()).toBe(
        Date.UTC(2024, 2, 11, 6, 30)
      );
    }
  );

  // NOTE: A walk over one-millisecond windows would hit the test's timeout.
  it("should give no offset window for an empty id, and not walk Date's one-millisecond windows", () => {
    dstDate("Etc/Unknown");

    expect(yuga.$.offsetWindow(Date.UTC(2024, 0, 15), "")).toEqual([NaN, NaN, NaN]);

    const rule = yuga.recurrence(
      {
        frequency: "monthly",
        byDay: ["monday", "tuesday", "wednesday", "thursday", "friday"],
        byPosition: [-1],
      },
      yuga("2024-01-01T09:00")
    );
    const dates = rule.between("2024-01-01", "2025-01-01");

    expect(dates.length).toBe(12);
  });

  it("should keep the standard offset of the system zone apart from an explicit fixed offset", () => {
    dstDate("Etc/Unknown");

    // NOTE: The system zone's `tz()` is "-05:00", the same as the explicit offset below.
    expect(yuga("2024-07-15T12:00").isDST()).toBe(true);
    expect(yuga("2024-07-15T12:00").tz("-05:00").isDST()).toBe(false);
    expect(yuga("2024-07-15T12:00").isDST()).toBe(true);
  });

  it("should read the years 0 to 99 of a wall clock as they are", () => {
    dstDate("Etc/Unknown");

    const instance = yuga(Date.UTC(2024, 0, 15, 12)).set("year", 50);

    expect([instance.year, instance.month, instance.day, instance.hour]).toEqual([50, 1, 15, 7]);
  });

  it("should keep the fixed offset as the id of what builds a Temporal value", () => {
    dstDate("Etc/Unknown");

    expect(yuga.tz.guess()).toBe("-05:00");
    expect(yuga(Date.UTC(2024, 0, 15, 17)).toTemporal()?.hour).toBe(12);
  });

  it("should not trust a valid id whose offsets disagree with Date's (a fixed TZ read as UTC)", () => {
    const { offsetAt } = dstDate("UTC");

    expect(yuga(Date.UTC(2024, 6, 15, 12)).hour).toBe(
      12 - offsetAt(Date.UTC(2024, 6, 15, 12)) / 60
    );
  });

  it("should trust a valid id whose offsets agree with Date's", () => {
    stubSystemZone("America/New_York");

    expect(yuga.tz.guess()).toBe("America/New_York");
  });
});

describe("A Date-backed system time zone follows Date's offset at every epoch", () => {
  // NOTE: The epochs and the units of each case: at New York's local mean time (seconds), in both
  // halves of 2024, at its spring forward and fall back, and at Lord Howe's 30-minute changes.
  const cases: [string, string, number[]][] = [
    [
      "America/New_York",
      "at its local mean time",
      [Date.UTC(1850, 5, 15, 12, 30, 15, 123), Date.UTC(1850, 0, 1, 0, 0, 59)],
    ],
    [
      "America/New_York",
      "in both halves of 2024",
      [Date.UTC(2024, 0, 15, 12, 30, 15), Date.UTC(2024, 6, 15, 12, 30, 15)],
    ],
    [
      "America/New_York",
      "at its spring forward and fall back",
      [
        Date.UTC(2024, 2, 10, 6, 59, 59, 999),
        Date.UTC(2024, 2, 10, 7, 0, 0, 1),
        Date.UTC(2024, 2, 10, 7, 30),
        Date.UTC(2024, 10, 3, 6, 15, 30),
        Date.UTC(2024, 10, 3, 6, 59, 59, 999),
        Date.UTC(2024, 10, 3, 7, 0),
      ],
    ],
    [
      "Australia/Lord_Howe",
      "at its 30-minute changes",
      [
        Date.UTC(2024, 0, 15, 2, 45, 12),
        Date.UTC(2024, 6, 15, 2, 45, 12),
        Date.UTC(2024, 3, 6, 14, 29, 59, 999),
        Date.UTC(2024, 3, 6, 14, 30),
        Date.UTC(2024, 3, 6, 14, 45),
        Date.UTC(2024, 3, 6, 15, 29, 59),
        Date.UTC(2024, 3, 6, 15, 30),
        Date.UTC(2024, 9, 5, 15, 29, 59, 999),
        Date.UTC(2024, 9, 5, 15, 30),
        Date.UTC(2024, 9, 5, 16, 0),
        Date.UTC(2024, 9, 5, 16, 30),
      ],
    ],
  ];

  it.each(cases)(
    "should start and end the hour, minute and second like %s %s",
    (id, _when, epochs) => {
      const named = epochs.map((epoch) => read(yuga(epoch).tz(id)));

      useDateBackedZone(id);

      for (const [index, epoch] of epochs.entries()) {
        const instance = yuga(epoch);

        for (const unit of ["hour", "minute", "second"] as const) {
          expect(
            [epoch, unit, instance.startOf(unit).valueOf(), instance.endOf(unit).valueOf()],
            `${id} ${epoch}`
          ).toEqual([
            epoch,
            unit,
            named[index]!.startOf(unit).valueOf(),
            named[index]!.endOf(unit).valueOf(),
          ]);
        }
      }
    }
  );

  it("should fall back to the whole-minute offset at the edges of Date's range", () => {
    useDateBackedZone("America/New_York");

    // NOTE: The edges have no wall clock (it is out of range), so `Date`'s minutes offset is read,
    // the earliest is New York's local mean time (`offset` is exact, `format` rounds it).
    expect([yuga(8.64e15).offset, yuga(-8.64e15).offset]).toEqual(["-04:00", "-04:56"]);
  });

  it("should start the minute of New York's local mean time at its second 0", () => {
    useDateBackedZone("America/New_York");

    const start = yuga(Date.UTC(1850, 5, 15, 12, 30, 15)).startOf("minute");

    expect([start.minute, start.second]).toEqual([34, 0]);
  });

  it("should start the hour of Lord Howe's summer at its 30 minutes", () => {
    useDateBackedZone("Australia/Lord_Howe");

    const instance = yuga(Date.UTC(2024, 0, 15, 2, 45));

    expect(instance.format()).toBe("2024-01-15T13:45:00+11:00");
    expect(instance.startOf("hour").format()).toBe("2024-01-15T13:00:00+11:00");
    expect(instance.endOf("hour").format()).toBe("2024-01-15T13:59:59+11:00");
  });

  it("should name the offset it reads, as utcOffset does", () => {
    useDateBackedZone("America/New_York");

    expect([
      yuga(Date.UTC(2024, 0, 15, 12)).offsetName(),
      yuga(Date.UTC(2024, 6, 15, 12)).offsetName(),
      yuga(Date.UTC(2024, 6, 15, 12)).offsetName("long"),
      yuga(Date.UTC(1850, 5, 15, 12)).offsetName(),
    ]).toEqual(["GMT-5", "GMT-4", "GMT-04:00", "GMT-4:56"]);
  });

  it.each(["day", "week", "month", "quarter", "year"] as const)(
    "should count the %s of an exact diff at the summer offset like New York",
    (unit) => {
      // NOTE: Both in the summer, at 00:00 and 03:15 in New York (the winter offset is the fixed
      // one Date has when the test runs, it puts the first on the day before).
      const a = Date.UTC(2024, 5, 1, 4);
      const b = Date.UTC(2024, 6, 1, 7, 15);
      const named = [yuga(a).tz("America/New_York"), yuga(b).tz("America/New_York")];
      const expected = [
        named[1]!.diff(named[0], unit, { exact: true, float: true }),
        named[0]!.diff(named[1], unit, { exact: true, float: true }),
      ];

      useDateBackedZone("America/New_York");

      expect([
        yuga(b).diff(yuga(a), unit, { exact: true, float: true }),
        yuga(a).diff(yuga(b), unit, { exact: true, float: true }),
      ]).toEqual(expected);
    }
  );

  it("should give Temporal the offset of the instant", () => {
    useDateBackedZone("America/New_York");

    expect(yuga(Date.UTC(2024, 6, 15, 12)).toTemporal()?.hour).toBe(8);
    expect(yuga(Date.UTC(2024, 0, 15, 12)).toTemporal()?.hour).toBe(7);
    expect(yuga(Date.UTC(1850, 5, 15, 12)).toTemporal()?.hour).toBe(7);
  });
});
