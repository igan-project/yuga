import { weeks } from "@/addons/weeks/index.js";
import { setters } from "@/addons/setters/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { preciseDiff } from "@/addons/precise-diff/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { yuga as base } from "@/index.js";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { defineDstSuite } from "./dst-checks.js";
import { useSystemZone } from "./helpers.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(
  base.with(bounds, customParseFormat, diff, formatAddon, locales, preciseDiff, setters, weeks)
);

// NOTE: The checks against Temporal in time zones other than the system's (`yuga.tz`), the system's
// time zone runs the same ones in `dst-system.test.ts` (Node.js only).

describe("DST in time zones", () => {
  defineDstSuite(
    {
      of: (epoch, zone) => yuga.tz(epoch, zone),
      parse: (text, zone, format) =>
        read(format ? yuga.tz(text, format, zone) : yuga.tz(text, zone)),
      back: (instance, zone) => instance.utc().tz(zone),
    },
    () => {}
  );
});

const full = "YYYY-MM-DDTHH:mm:ss.SSSZ";

describe("DST regressions", () => {
  it("should keep the offset when setting a field in a repeated hour", () => {
    const zone = "America/New_York";
    const second = yuga.tz("2015-11-01T01:29:00-05:00", zone);
    const first = yuga.tz("2015-11-01T01:29:00-04:00", zone);

    expect(second.set("hour", 1).format()).toBe("2015-11-01T01:29:00-05:00");
    expect(second.set("minute", 0).format()).toBe("2015-11-01T01:00:00-05:00");
    expect(second.set("minute", 0).set("second", 30).format()).toBe("2015-11-01T01:00:30-05:00");
    expect(first.set("minute", 0).format()).toBe("2015-11-01T01:00:00-04:00");
    // NOTE: The offset of the instance when it's valid, otherwise the earlier one.
    expect(yuga.tz("2015-11-01T03:00:00-05:00", zone).set("hour", 1).format()).toBe(
      "2015-11-01T01:00:00-05:00"
    );
    expect(yuga.tz("2015-11-01T00:30:00-04:00", zone).set("hour", 1).format()).toBe(
      "2015-11-01T01:30:00-04:00"
    );
    expect(yuga.tz("2015-11-15T01:30:00-05:00", zone).set("day", 1).format()).toBe(
      "2015-11-01T01:30:00-05:00"
    );
    expect(yuga.tz("2020-11-01T01:30:00-05:00", zone).set("year", 2015).format()).toBe(
      "2015-11-01T01:30:00-05:00"
    );
    // NOTE: A gap moves forward.
    expect(yuga.tz("2015-03-08T01:30:00-05:00", zone).set("hour", 2).format()).toBe(
      "2015-03-08T03:30:00-04:00"
    );
  });

  it("should keep the offset when setting a field in the system's time zone", () => {
    useSystemZone("America/New_York");

    const second = yuga("2015-11-01T01:29:00-05:00");

    expect(second.set("minute", 0).format()).toBe("2015-11-01T01:00:00-05:00");
    expect(yuga("2015-11-01T01:29:00-04:00").set("minute", 0).format()).toBe(
      "2015-11-01T01:00:00-04:00"
    );
  });

  it("should add the same as Temporal in a repeated hour", () => {
    const zone = "America/New_York";
    const second = yuga.tz("2015-11-01T01:30:00-05:00", zone);

    // NOTE: Nothing to add is the same instant, a wall clock is the earlier offset.
    expect(second.add(0, "day").format()).toBe("2015-11-01T01:30:00-05:00");
    expect(second.add(0, "month").format()).toBe("2015-11-01T01:30:00-05:00");
    expect(second.add(1, "day").format()).toBe("2015-11-02T01:30:00-05:00");
    expect(yuga.tz("2015-10-31T01:30:00-04:00", zone).add(1, "day").format()).toBe(
      "2015-11-01T01:30:00-04:00"
    );
    expect(second.diff(yuga.tz("2015-10-01T01:30:00-04:00", zone), "month")).toBe(1);
  });

  it("should start and end hours on the wall clock across a 30-minute offset change", () => {
    const zone = "Australia/Lord_Howe";
    const instance = yuga.tz("2015-04-05T01:30:00+10:30", zone);

    expect(instance.startOf("hour").format()).toBe("2015-04-05T01:00:00+11:00");
    expect(instance.endOf("hour").format(full)).toBe("2015-04-05T01:59:59.999+10:30");
    expect(instance.isSame(yuga.tz("2015-04-05T01:00:00+11:00", zone), "hour")).toBe(true);
    expect(instance.isSame(yuga.tz("2015-04-05T02:00:00+10:30", zone), "hour")).toBe(false);
    expect(yuga.tz("2015-04-05T01:15:00+11:00", zone).endOf("hour").format(full)).toBe(
      "2015-04-05T01:59:59.999+10:30"
    );
    expect(yuga.tz("2015-04-05T01:45:00+10:30", zone).startOf("minute").format()).toBe(
      "2015-04-05T01:45:00+10:30"
    );
    // NOTE: The 30 minutes the time zone skips start the hour at 02:30.
    expect(yuga.tz("2015-10-04T02:45:00+11:00", zone).startOf("hour").format()).toBe(
      "2015-10-04T02:30:00+11:00"
    );
    expect(yuga.tz("2015-10-04T01:45:00+10:30", zone).endOf("hour").format(full)).toBe(
      "2015-10-04T01:59:59.999+10:30"
    );
  });

  it("should bound an hour a gap only partly skips by the transition (Chatham)", () => {
    // NOTE: Moment.js and Day.js floor the wall clock instead, the hour of 02:00 then ends at 03:59.
    const zone = "Pacific/Chatham";
    const end = yuga.tz("2024-09-29 02:00", zone).endOf("hour");
    const start = yuga.tz("2024-09-29 03:50", zone).startOf("hour");

    expect(end.format(full)).toBe("2024-09-29T02:44:59.999+12:45");
    expect(start.format(full)).toBe("2024-09-29T03:45:00.000+13:45");
    expect(end.add(1, "ms").valueOf()).toBe(start.valueOf());
  });

  it("should end the hour at a transition that skips the next hour's start (Creston)", () => {
    // NOTE: America/Creston jumped from 00:01 to 01:01 on 1944-04-01, 01:00 never happened: the hour
    // of 00:00 ends at the jump, where the hour of 01:00 starts.
    const zone = "America/Creston";
    const instance = yuga.tz("1944-04-01T07:00:00.123Z", zone);
    const after = instance.add(30, "minute");

    expect(instance.format(full)).toBe("1944-04-01T00:00:00.123-07:00");
    expect(instance.startOf("hour").format(full)).toBe("1944-04-01T00:00:00.000-07:00");
    expect(instance.endOf("hour").format(full)).toBe("1944-04-01T00:00:59.999-07:00");
    expect(after.format(full)).toBe("1944-04-01T01:30:00.123-06:00");
    expect(after.startOf("hour").format(full)).toBe("1944-04-01T01:01:00.000-06:00");
    expect(after.endOf("hour").format(full)).toBe("1944-04-01T01:59:59.999-06:00");
    expect(instance.isSame(after, "hour")).toBe(false);
  });

  it("should end a unit at a transition back into the middle of another (Algiers)", () => {
    // NOTE: Africa/Algiers went back from 00:00:00 to 23:57:09 on 1891-03-16 (LMT to PMT): the minute
    // of 23:59 ends there, and the minute of 23:57 after it starts there, not at the 23:57:00 before.
    const zone = "Africa/Algiers";
    // NOTE: The transition is at 23:47:48Z.
    const before = yuga.tz("1891-03-15T23:47:47.999Z", zone);
    const after = yuga.tz("1891-03-15T23:48:18Z", zone);

    // NOTE: UTC, not the offsets: `Z` rounds the offsets in seconds (+00:12:12 and +00:09:21).
    expect(before.format("HH:mm:ss.SSS")).toBe("23:59:59.999");
    expect(before.startOf("minute").toISOString()).toBe("1891-03-15T23:46:48.000Z");
    expect(before.endOf("minute").toISOString()).toBe("1891-03-15T23:47:47.999999999Z");
    expect(after.format("HH:mm:ss.SSS")).toBe("23:57:39.000");
    expect(after.startOf("minute").toISOString()).toBe("1891-03-15T23:47:48.000Z");
    // NOTE: The second 23:57 ends 51 seconds after the transition (from 23:57:09).
    expect(after.endOf("minute").toISOString()).toBe("1891-03-15T23:48:38.999999999Z");
    expect(after.startOf("minute").endOf("minute").valueOf()).toBe(after.endOf("minute").valueOf());
    // NOTE: The hour doesn't change: from 23:00 to the end of the second 23:59, 2 min 51 s longer.
    expect(after.startOf("hour").toISOString()).toBe("1891-03-15T22:47:48.000Z");
    expect(after.endOf("hour").toISOString()).toBe("1891-03-15T23:50:38.999999999Z");
    expect(before.startOf("hour").valueOf()).toBe(after.startOf("hour").valueOf());
  });

  it("should start a minute at the transition back from Paris's LMT", () => {
    // NOTE: Europe/Paris went back from 00:00:00 +00:09:21 to 23:50:39 +00:00 on 1911-03-11: the
    // minute of 23:50 after it starts there (not at Temporal's floor, 23:50 LMT, ten minutes before).
    const transition = Date.UTC(1911, 2, 10, 23, 50, 39);
    const after = yuga.tz(transition, "Europe/Paris");

    expect(after.format("HH:mm:ss")).toBe("23:50:39");
    expect(after.startOf("minute").valueOf()).toBe(transition);
    expect(after.endOf("minute").valueOf()).toBe(transition + 20_999);
  });

  it("should start a unit whose start is skipped at the transition (Abidjan)", () => {
    // NOTE: Africa/Abidjan went from 00:00:00 (LMT, -00:16:08) to 00:16:08 (GMT) on 1912-01-01: the
    // minute and the hour of 00:16:30 start at 00:16:08, not 16 minutes after the instance.
    const zone = "Africa/Abidjan";
    const instance = yuga.tz("1912-01-01T00:16:30.500Z", zone);
    const before = yuga.tz("1912-01-01T00:15:00Z", zone);

    expect(instance.startOf("minute").format(full)).toBe("1912-01-01T00:16:08.000+00:00");
    expect(instance.endOf("minute").format(full)).toBe("1912-01-01T00:16:59.999+00:00");
    expect(instance.startOf("hour").format(full)).toBe("1912-01-01T00:16:08.000+00:00");
    expect(instance.endOf("hour").format(full)).toBe("1912-01-01T00:59:59.999+00:00");
    expect(yuga.tz("1912-01-01T00:16:08Z", zone).startOf("minute").toISOString()).toBe(
      "1912-01-01T00:16:08.000Z"
    );
    expect(before.endOf("hour").toISOString()).toBe("1912-01-01T00:16:07.999999999Z");
    expect(instance.isSame(before, "hour")).toBe(false);
  });

  it("should start the day at 01:00 where midnight is skipped (Havana, Santiago)", () => {
    expect(yuga.tz("2015-03-08", "America/Havana").format()).toBe("2015-03-08T01:00:00-04:00");
    expect(yuga.tz("2015-03-08 12:00", "America/Havana").startOf("day").format()).toBe(
      "2015-03-08T01:00:00-04:00"
    );
    expect(yuga.tz("2015-03-07 12:00", "America/Havana").endOf("day").format(full)).toBe(
      "2015-03-07T23:59:59.999-05:00"
    );
    expect(yuga.tz("2016-08-14 12:00", "America/Santiago").startOf("day").format()).toBe(
      "2016-08-14T01:00:00-03:00"
    );
    expect(yuga.tz("2016-08-14 00:30", "America/Santiago").format()).toBe(
      "2016-08-14T01:30:00-03:00"
    );
  });

  it("should start the day at the first midnight where it repeats (Havana, Santiago)", () => {
    const havana = yuga.tz("2015-11-01T00:30:00-05:00", "America/Havana");

    expect(havana.startOf("day").format()).toBe("2015-11-01T00:00:00-04:00");
    expect(havana.set("minute", 0).format()).toBe("2015-11-01T00:00:00-05:00");

    const santiago = yuga.tz("2016-05-14 12:00", "America/Santiago");

    expect(santiago.endOf("day").format(full)).toBe("2016-05-14T23:59:59.999-04:00");
    expect(santiago.endOf("day").diff(santiago.startOf("day"), "hour")).toBe(24);
  });

  it("should follow Dublin's negative DST", () => {
    const zone = "Europe/Dublin";

    expect(yuga.tz("2015-01-15 12:00", zone).format()).toBe("2015-01-15T12:00:00+00:00");
    expect(yuga.tz("2015-07-15 12:00", zone).format()).toBe("2015-07-15T12:00:00+01:00");
    expect(yuga.tz("2015-03-29 01:30", zone).format()).toBe("2015-03-29T02:30:00+01:00");
    expect(yuga.tz("2015-10-25 01:30", zone).format()).toBe("2015-10-25T01:30:00+01:00");
    expect(yuga.tz("2015-10-25T01:30:00+00:00", zone).set("minute", 0).format()).toBe(
      "2015-10-25T01:00:00+00:00"
    );
    expect(yuga.tz("2015-10-25T01:30:00+00:00", zone).startOf("hour").format()).toBe(
      "2015-10-25T01:00:00+00:00"
    );
  });

  it("should follow Troll's 2-hour DST", () => {
    const zone = "Antarctica/Troll";

    expect(yuga.tz("2015-03-29 01:30", zone).format()).toBe("2015-03-29T03:30:00+02:00");
    expect(yuga.tz("2015-10-25 02:00", zone).format()).toBe("2015-10-25T02:00:00+02:00");

    const second = yuga.tz("2015-10-25T02:30:00+00:00", zone);

    expect(second.set("minute", 0).format()).toBe("2015-10-25T02:00:00+00:00");
    expect(second.startOf("hour").format()).toBe("2015-10-25T02:00:00+00:00");
    expect(yuga.tz("2015-10-25T02:30:00+02:00", zone).add(1, "hour").format()).toBe(
      "2015-10-25T01:30:00+00:00"
    );
    expect(second.startOf("day").add(1, "day").diff(second.startOf("day"), "hour")).toBe(26);
  });
});

describe("yuga.$.offsetWindow", () => {
  it("should give the offset of an epoch and the transitions around it", () => {
    const spring = Date.UTC(2024, 2, 10, 7);
    const fall = Date.UTC(2024, 10, 3, 6);

    expect(yuga.$.offsetWindow(Date.UTC(2024, 5, 1), "America/New_York")).toEqual([
      spring,
      fall,
      -4 * 36e5,
    ]);
    expect(yuga.$.offsetWindow(fall, "America/New_York")).toEqual([
      fall,
      Date.UTC(2025, 2, 9, 7),
      -5 * 36e5,
    ]);
    expect(yuga.$.offsetWindow(0, "UTC")).toEqual([-Infinity, Infinity, 0]);
  });

  it("should never throw, every value is NaN for an invalid epoch or time zone", () => {
    expect(yuga.$.offsetWindow(8.64e15 + 1, "Europe/Paris")).toEqual([NaN, NaN, NaN]);
    expect(yuga.$.offsetWindow(NaN, "Europe/Paris")).toEqual([NaN, NaN, NaN]);
    expect(yuga.$.offsetWindow(0, "Mars/Olympus_Mons")).toEqual([NaN, NaN, NaN]);
  });

  it("should read the whole milliseconds of an epoch, the same in a time zone read or not", () => {
    const window = yuga.$.offsetWindow(-0.5, "Asia/Kathmandu");

    expect(window).toEqual(yuga.$.offsetWindow(0, "Asia/Kathmandu"));
    expect(yuga.$.offsetWindow(0.5, "Asia/Kathmandu")).toEqual(window);
    expect(window[2]).toBe(5.5 * 36e5);
  });

  it("should give a copy, core's offsets stay the same", () => {
    const window = yuga.$.offsetWindow(Date.UTC(2024, 5, 1), "Europe/Paris");

    Object.assign(window, { 2: 0 });
    expect(yuga.tz("2024-06-01 12:00", "Europe/Paris").offset).toBe("+02:00");
    expect(yuga.$.offsetWindow(Date.UTC(2024, 5, 1), "Europe/Paris")[2]).toBe(2 * 36e5);
  });

  it("should not keep invalid time zones", () => {
    const set = vi.spyOn(Map.prototype, "set");

    for (let index = 0; index < 10; index++) yuga.$.offsetWindow(0, `Mars/${index}`);
    expect(set.mock.calls.filter(([key]) => String(key).startsWith("Mars/"))).toEqual([]);
    set.mockRestore();
  });
});

// NOTE: The global is gone, as without a polyfill: a stub of `undefined` would give a `TypeError`.
const withoutTemporal = () => {
  const { Temporal: temporal } = globalThis;

  Reflect.deleteProperty(globalThis, "Temporal");
  onTestFinished(() => {
    globalThis.Temporal = temporal;
  });
};

describe("offsetWindow without Temporal", () => {
  it("should throw a ReferenceError for a named time zone", () => {
    withoutTemporal();

    // NOTE: A casing no other test uses, core keeps the time zones it has read by their text.
    expect(() => yuga.$.offsetWindow(0, "aNtArCtIcA/tRoLl")).toThrow(ReferenceError);
  });
});
