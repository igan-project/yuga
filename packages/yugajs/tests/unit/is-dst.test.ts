import { setters } from "@/addons/setters/index.js";
import { isDST } from "@/addons/is-dst/index.js";
import { Yuga, yuga as base } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import moment from "moment-timezone";
import { describe, expect, it, vi } from "vitest";
import * as arb from "./arbitraries.js";
import { useDateBackedZone, useSystemZone } from "./helpers.js";

const yuga = base.with(isDST, setters);

/**
 * The zones of the properties: both hemispheres, zones without DST, negative DST (Dublin,
 * Casablanca), 30-minute DST (Lord Howe), and zones that moved their standard offset during a year
 * (Volgograd in 2018 and 2020, Pyongyang in 2015 and 2018, Moscow in 2011 and 2014).
 */
const zones = [
  ...arb.zones,
  "Australia/Sydney",
  "America/Santiago",
  "Pacific/Auckland",
  "Europe/London",
  "Asia/Tokyo",
  "America/Phoenix",
  "Europe/Volgograd",
  "Asia/Pyongyang",
  "Europe/Moscow",
];

/**
 * Moment.js's instance, a fixed offset (`"+05:30"`) is moment-timezone's `utcOffset`.
 */
const momentOf = (epoch: number, zone: string): moment.Moment =>
  /^[+-]/.test(zone) ? moment.utc(epoch).utcOffset(zone) : moment.tz(epoch, zone);

/**
 * The offset of a zone at noon UTC on the 15th of a month (the reference yugajs uses), in
 * Moment.js.
 */
const middleOf = (year: number, month: number, zone: string): number =>
  momentOf(Date.UTC(year, month, 15, 12), zone).utcOffset();

// NOTE: Node.js only: the system zone can't be changed in a browser.
const node = Boolean(
  (<{ process?: { versions?: { node?: string } } }>globalThis).process?.versions?.node
);

describe("isDST", () => {
  it("should be true in summer, in both hemispheres", () => {
    expect(yuga.tz("2024-07-01T12:00", "America/New_York").isDST()).toBe(true);
    expect(yuga.tz("2024-01-01T12:00", "America/New_York").isDST()).toBe(false);
    expect(yuga.tz("2024-01-15T12:00", "Australia/Sydney").isDST()).toBe(true);
    expect(yuga.tz("2024-07-15T12:00", "Australia/Sydney").isDST()).toBe(false);
    expect(yuga.tz("2024-07-15T12:00", "Asia/Tokyo").isDST()).toBe(false);
    expect(yuga.tz("2024-07-15T12:00", "Australia/Lord_Howe").isDST()).toBe(false);
    expect(yuga.tz("2024-01-15T12:00", "Australia/Lord_Howe").isDST()).toBe(true);
  });

  it("should follow the transitions of the system's time zone", () => {
    // NOTE: New York's, 2024-03-10 at 02:00 and 2024-11-03 at 02:00.
    useSystemZone("America/New_York");

    expect(yuga("2024-03-10T01:59:59.999").isDST()).toBe(false);
    expect(yuga("2024-03-10T03:00").isDST()).toBe(true);
    expect(yuga("2024-11-03T01:30").isDST()).toBe(true);
    expect(yuga("2024-11-03T01:30").add(1, "hour").isDST()).toBe(false);
    expect(yuga("2024-07-01").isDST()).toBe(true);
    expect(yuga("2024-01-01").isDST()).toBe(false);
  });

  it("should never be true in UTC and at fixed offsets", () => {
    for (const zone of ["UTC", "+05:00", "-08:00", "+13:45"]) {
      expect(yuga.tz("2024-07-01T12:00", zone).isDST()).toBe(false);
      expect(yuga.tz("2024-01-01T12:00", zone).isDST()).toBe(false);
    }

    expect(yuga.utc("2024-07-01").isDST()).toBe(false);
    expect(yuga.tz("2024-07-01T12:00", "America/New_York").utcOffset(-240).isDST()).toBe(false);
  });

  it("should be false when invalid", () => {
    expect(yuga(null).isDST()).toBe(false);
    expect(yuga("nope").tz("America/New_York").isDST()).toBe(false);
    expect(yuga.tz(Number.NaN, "Australia/Sydney").isDST()).toBe(false);
  });

  it("should follow Moment.js for negative DST and changes of the standard offset", () => {
    // NOTE: Dublin's winter time is the "daylight" one in the tz database, Moment.js (and yugajs) go by
    // the offsets: summer is DST.
    expect(yuga.tz("2024-07-15T12:00", "Europe/Dublin").isDST()).toBe(true);
    expect(yuga.tz("2024-01-15T12:00", "Europe/Dublin").isDST()).toBe(false);
    expect(moment.tz("2024-07-15T12:00", "Europe/Dublin").isDST()).toBe(true);

    // NOTE: Volgograd moved from +03 to +04 on 2018-10-28 (and back on 2020-12-27), without DST: the
    // rest of 2018 is ahead of January and June, so it is DST for both.
    const volgograd = [
      "2018-11-15T12:00",
      "2018-07-15T12:00",
      "2020-12-28T12:00",
      "2019-07-15T12:00",
    ];

    expect(volgograd.map((date) => yuga.tz(date, "Europe/Volgograd").isDST())).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(volgograd.map((date) => moment.tz(date, "Europe/Volgograd").isDST())).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("should take the offsets of January and June in the middle of the month", () => {
    // NOTE: New York started DST on 1974-01-06. Moment.js takes the offset of January on the
    // instance's own day (EST before the 6th, EDT after it), yugajs on the 15th (EDT, so no offset
    // of 1974 is ahead of it): every instance in DST on the 1st to the 5th of its month differs.
    expect(yuga.tz("1974-07-15T12:00", "America/New_York").isDST()).toBe(false);
    expect(moment.tz("1974-07-15T12:00", "America/New_York").isDST()).toBe(false);
    expect(yuga.tz("1974-07-03T12:00", "America/New_York").isDST()).toBe(false);
    expect(moment.tz("1974-07-03T12:00", "America/New_York").isDST()).toBe(true);
  });

  it("should keep the standard offsets of at most 1000 time zones and years", () => {
    const summer = yuga.tz("2024-07-01T12:00", "America/New_York");

    expect(summer.isDST()).toBe(true);

    // NOTE: The offsets of January and June are the only instances `isDST` creates, 2 per computed
    // year.
    const create = vi.spyOn(<typeof Yuga>summer.constructor, "create");

    try {
      expect(summer.isDST()).toBe(true);
      expect(create).not.toHaveBeenCalled();

      // NOTE: 1000 new keys can't all fit with the one above, the cache is cleared on the way.
      const instances = Array.from({ length: 1000 }, (_, index) =>
        yuga.tz(Date.UTC(3000 + index, 6, 1), "UTC")
      );

      create.mockClear();

      expect(instances.some((instance) => instance.isDST())).toBe(false);
      expect(create).toHaveBeenCalledTimes(2000);

      create.mockClear();

      expect(summer.isDST()).toBe(true);
      expect(create).toHaveBeenCalledTimes(2);
    } finally {
      create.mockRestore();
    }
  });

  it("should round offsets to 15 minutes, unlike Moment.js", () => {
    // NOTE: Nairobi left its local mean time (+02:27:16) for +02:30 in 1908. Rounded to 15 minutes
    // (Day.js's `utcOffset`) both are +02:30, a change of standard time is not DST. Moment.js
    // compares the offsets unrounded.
    const instance = yuga.tz("1908-07-01T12:00", "Africa/Nairobi");

    expect(instance.utcOffset()).toBe(150);
    expect(instance.isDST()).toBe(false);
    expect(moment.tz("1908-07-01T12:00", "Africa/Nairobi").isDST()).toBe(true);
  });

  test.prop([arb.epoch({ edges: false }), fc.constantFrom(...zones)], { numRuns: 1000 })(
    "should match Moment.js with moment-timezone",
    (epoch, zone) => {
      const instance = yuga.tz(epoch, zone);
      const expected = momentOf(epoch, zone);

      // NOTE: Only where Moment.js's offsets are the ones of the runtime's ICU (moment-timezone has
      // its own copy of the tz database, a release apart), and where the offsets of January and June
      // are the same on the instance's day as on the 15th (see the test above).
      fc.pre(
        instance.utcOffset() === expected.utcOffset() &&
          [0, 5].every(
            (month) =>
              expected.clone().month(month).utcOffset() ===
                middleOf(expected.year(), month, zone) &&
              yuga.tz(Date.UTC(instance.year(), month, 15, 12), zone).utcOffset() ===
                middleOf(expected.year(), month, zone)
          )
      );

      expect(instance.isDST()).toBe(expected.isDST());
    }
  );

  it("should read a January 15th offset change (Khartoum moved from +2 to +3 on 2000-01-15)", () => {
    expect(yuga.tz("2000-06-01T12:00", "Africa/Khartoum").isDST()).toBe(false);
  });

  it.runIf(node)(
    "should not take a fixed offset's standard offset for the system's, whose zone reads as that offset",
    () => {
      // NOTE: A Date-backed system zone is a fixed offset by `tz()` (the one `Date` has now): Sydney
      // in January, +11:00, standard is +10:00. A year no other test has read.
      useDateBackedZone("Australia/Sydney");
      vi.useFakeTimers({ now: new Date("2025-01-10T00:00:00Z"), toFake: ["Date"] });

      try {
        const fixed = yuga.tz("2043-01-15T12:00", "+11:00");
        const system = yuga("2043-01-15T12:00");

        expect(system.tz()).toBe("+11:00");
        expect(fixed.isDST()).toBe(false);
        expect(system.isDST()).toBe(true);
        expect(fixed.isDST()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    }
  );
});
