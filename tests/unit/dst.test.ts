import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { yuga } from "@/index.js";
import { describe, expect, it } from "vitest";
import { defineDstSuite } from "./dst-checks.js";

yuga.extend(customParseFormat);

// NOTE: The checks against Temporal in time zones other than the system's (`yuga.tz`), the system's
// time zone runs the same ones in `dst-system.test.ts` (Node.js only).

describe("DST in time zones", () => {
  defineDstSuite(
    {
      of: (epoch, zone) => yuga.tz(epoch, zone),
      parse: (text, zone, format) => (format ? yuga.tz(text, format, zone) : yuga.tz(text, zone)),
      back: (instance, zone) => instance.utc().tz(zone),
    },
    () => {}
  );
});

/**
 * An instant written with its offset, in a time zone.
 */
const at = (text: string, zone: string) => yuga.tz(Date.parse(text), zone);
const full = "YYYY-MM-DDTHH:mm:ss.SSSZ";

describe("DST regressions", () => {
  it("should keep the offset when setting a field in a repeated hour", () => {
    const zone = "America/New_York";
    const second = at("2015-11-01T01:29:00-05:00", zone);
    const first = at("2015-11-01T01:29:00-04:00", zone);

    expect(second.set("hour", 1).format()).toBe("2015-11-01T01:29:00-05:00");
    expect(second.set("minute", 0).format()).toBe("2015-11-01T01:00:00-05:00");
    expect(second.minute(0).second(30).format()).toBe("2015-11-01T01:00:30-05:00");
    expect(first.minute(0).format()).toBe("2015-11-01T01:00:00-04:00");
    // NOTE: The offset of the instance when it's valid, otherwise the earlier one.
    expect(at("2015-11-01T03:00:00-05:00", zone).hour(1).format()).toBe(
      "2015-11-01T01:00:00-05:00"
    );
    expect(at("2015-11-01T00:30:00-04:00", zone).hour(1).format()).toBe(
      "2015-11-01T01:30:00-04:00"
    );
    expect(at("2015-11-15T01:30:00-05:00", zone).date(1).format()).toBe(
      "2015-11-01T01:30:00-05:00"
    );
    expect(at("2020-11-01T01:30:00-05:00", zone).year(2015).format()).toBe(
      "2015-11-01T01:30:00-05:00"
    );
    // NOTE: A gap moves forward.
    expect(at("2015-03-08T01:30:00-05:00", zone).hour(2).format()).toBe(
      "2015-03-08T03:30:00-04:00"
    );
  });

  it("should keep the offset when setting a field in the system's time zone", () => {
    // NOTE: The unit and browser projects run in New York.
    const second = yuga(Date.parse("2015-11-01T01:29:00-05:00"));

    expect(second.minute(0).format()).toBe("2015-11-01T01:00:00-05:00");
    expect(yuga(Date.parse("2015-11-01T01:29:00-04:00")).minute(0).format()).toBe(
      "2015-11-01T01:00:00-04:00"
    );
  });

  it("should add the same as Temporal in a repeated hour", () => {
    const zone = "America/New_York";
    const second = at("2015-11-01T01:30:00-05:00", zone);

    // NOTE: Nothing to add is the same instant, a wall clock is the earlier offset.
    expect(second.add(0, "day").format()).toBe("2015-11-01T01:30:00-05:00");
    expect(second.add(0, "month").format()).toBe("2015-11-01T01:30:00-05:00");
    expect(second.add(1, "day").format()).toBe("2015-11-02T01:30:00-05:00");
    expect(at("2015-10-31T01:30:00-04:00", zone).add(1, "day").format()).toBe(
      "2015-11-01T01:30:00-04:00"
    );
    expect(second.diff(at("2015-10-01T01:30:00-04:00", zone), "month")).toBe(1);
  });

  it("should start and end hours on the wall clock across a 30-minute offset change", () => {
    const zone = "Australia/Lord_Howe";
    const instance = at("2015-04-05T01:30:00+10:30", zone);

    expect(instance.startOf("hour").format()).toBe("2015-04-05T01:00:00+11:00");
    expect(instance.endOf("hour").format(full)).toBe("2015-04-05T01:59:59.999+10:30");
    expect(instance.isSame(at("2015-04-05T01:00:00+11:00", zone), "hour")).toBe(true);
    expect(instance.isSame(at("2015-04-05T02:00:00+10:30", zone), "hour")).toBe(false);
    expect(at("2015-04-05T01:15:00+11:00", zone).endOf("hour").format(full)).toBe(
      "2015-04-05T01:59:59.999+10:30"
    );
    expect(at("2015-04-05T01:45:00+10:30", zone).startOf("minute").format()).toBe(
      "2015-04-05T01:45:00+10:30"
    );
    // NOTE: The 30 minutes the time zone skips start the hour at 02:30.
    expect(at("2015-10-04T02:45:00+11:00", zone).startOf("hour").format()).toBe(
      "2015-10-04T02:30:00+11:00"
    );
    expect(at("2015-10-04T01:45:00+10:30", zone).endOf("hour").format(full)).toBe(
      "2015-10-04T01:59:59.999+10:30"
    );
  });

  it("should end the hour at a transition that skips the next hour's start (Creston)", () => {
    // NOTE: America/Creston jumped from 00:01 to 01:01 on 1944-04-01, 01:00 never happened: the hour
    // of 00:00 ends at the jump, where the hour of 01:00 starts.
    const zone = "America/Creston";
    const instance = yuga.tz(Date.parse("1944-04-01T07:00:00.123Z"), zone);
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
    const transition = Date.parse("1891-03-15T23:47:48Z");
    const before = yuga.tz(transition - 1, zone);
    const after = yuga.tz(transition + 30_000, zone);

    // NOTE: Epochs, not strings: `Z` rounds the offsets in seconds (+00:12:12 and +00:09:21).
    expect(before.format("HH:mm:ss.SSS")).toBe("23:59:59.999");
    expect(before.startOf("minute").valueOf()).toBe(transition - 60_000);
    expect(before.endOf("minute").valueOf()).toBe(transition - 1);
    expect(after.format("HH:mm:ss.SSS")).toBe("23:57:39.000");
    expect(after.startOf("minute").valueOf()).toBe(transition);
    // NOTE: The second 23:57 ends 51 seconds after the transition (from 23:57:09).
    expect(after.endOf("minute").valueOf()).toBe(transition + 50_999);
    expect(after.startOf("minute").endOf("minute").valueOf()).toBe(after.endOf("minute").valueOf());
    // NOTE: The hour doesn't change: from 23:00 to the end of the second 23:59, 2 min 51 s longer.
    expect(after.startOf("hour").valueOf()).toBe(transition - 3_600_000);
    expect(after.endOf("hour").valueOf()).toBe(transition + 170_999);
    expect(before.startOf("hour").valueOf()).toBe(after.startOf("hour").valueOf());
  });

  it("should start a unit whose start is skipped at the transition (Abidjan)", () => {
    // NOTE: Africa/Abidjan went from 00:00:00 (LMT, -00:16:08) to 00:16:08 (GMT) on 1912-01-01: the
    // minute and the hour of 00:16:30 start at 00:16:08, not 16 minutes after the instance.
    const zone = "Africa/Abidjan";
    const instance = yuga.tz(Date.parse("1912-01-01T00:16:30.500Z"), zone);
    const before = yuga.tz(Date.parse("1912-01-01T00:15:00Z"), zone);

    expect(instance.startOf("minute").format(full)).toBe("1912-01-01T00:16:08.000+00:00");
    expect(instance.endOf("minute").format(full)).toBe("1912-01-01T00:16:59.999+00:00");
    expect(instance.startOf("hour").format(full)).toBe("1912-01-01T00:16:08.000+00:00");
    expect(instance.endOf("hour").format(full)).toBe("1912-01-01T00:59:59.999+00:00");
    expect(yuga.tz(Date.parse("1912-01-01T00:16:08Z"), zone).startOf("minute").valueOf()).toBe(
      Date.parse("1912-01-01T00:16:08Z")
    );
    expect(before.endOf("hour").valueOf()).toBe(Date.parse("1912-01-01T00:16:07.999Z"));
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
    const havana = at("2015-11-01T00:30:00-05:00", "America/Havana");

    expect(havana.startOf("day").format()).toBe("2015-11-01T00:00:00-04:00");
    expect(havana.minute(0).format()).toBe("2015-11-01T00:00:00-05:00");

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
    expect(at("2015-10-25T01:30:00+00:00", zone).minute(0).format()).toBe(
      "2015-10-25T01:00:00+00:00"
    );
    expect(at("2015-10-25T01:30:00+00:00", zone).startOf("hour").format()).toBe(
      "2015-10-25T01:00:00+00:00"
    );
  });

  it("should follow Troll's 2-hour DST", () => {
    const zone = "Antarctica/Troll";

    expect(yuga.tz("2015-03-29 01:30", zone).format()).toBe("2015-03-29T03:30:00+02:00");
    expect(yuga.tz("2015-10-25 02:00", zone).format()).toBe("2015-10-25T02:00:00+02:00");

    const second = at("2015-10-25T02:30:00+00:00", zone);

    expect(second.minute(0).format()).toBe("2015-10-25T02:00:00+00:00");
    expect(second.startOf("hour").format()).toBe("2015-10-25T02:00:00+00:00");
    expect(at("2015-10-25T02:30:00+02:00", zone).add(1, "hour").format()).toBe(
      "2015-10-25T01:30:00+00:00"
    );
    expect(second.startOf("day").add(1, "day").diff(second.startOf("day"), "hour")).toBe(26);
  });
});
