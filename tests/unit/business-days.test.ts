import { businessDays } from "@/extension/business-days/index.js";
import { yuga } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import moment from "moment-business-days";
import { beforeAll, describe, expect, it } from "vitest";
import * as arb from "./arbitraries.js";

// NOTE: The extension's own config is a holiday for every locale without its own: Christmas 2024,
// given as a string and as an instance (the instance keeps its own calendar day).
beforeAll(() => {
  yuga.extend(businessDays, {
    holidays: ["2024-12-25", yuga.tz("2024-12-26T23:30", "Asia/Tokyo")],
  });
});

let names = 0;

/**
 * A locale of its own (`locale.businessDays`), so every property has its own config. Its name isn't
 * a tag, a weekend isn't read from it.
 */
const withConfig = (config: yuga.Locale["businessDays"]): yuga.Locale => ({
  name: `bd-${names++}`,
  months: [],
  weekdays: [],
  ordinal: String,
  businessDays: config,
});

const day = 864e5;
const iso = (days: number): string => new Date(days * day).toISOString().slice(0, 10);

/**
 * Days between 1990 and 2060, as day numbers.
 */
const days = fc.integer({ min: 7305, max: 32873 });
const holidays = fc.array(days, { maxLength: 40 });
// NOTE: Up to a few years apart, what a day at a time can check.
const near = fc.integer({ min: -900, max: 900 });
const hours = fc.integer({ min: 0, max: day - 1 });
const weekdays = fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { minLength: 1 });

/**
 * The same instant and the same config in both libraries, the weekend Saturday and Sunday.
 */
const both = (epoch: number, holidayDays: number[]) => {
  moment.updateLocale("bdm", {
    holidays: holidayDays.map(iso),
    holidayFormat: "YYYY-MM-DD",
    workingWeekdays: [1, 2, 3, 4, 5],
  });

  return [
    yuga.utc(epoch).locale(
      withConfig({
        workingDays: [1, 2, 3, 4, 5],
        holidays: holidayDays.map(iso),
      })
    ),
    moment.utc(epoch).locale("bdm"),
  ] as const;
};

const make = (
  config: { workingDays: number[]; holidays: number[] },
  at: number,
  time: number,
  zoneName: string | undefined
) =>
  yuga
    .tz(at * day + time, zoneName ?? "UTC")
    .locale(withConfig({ workingDays: config.workingDays, holidays: config.holidays.map(iso) }));

const fourthThursday = (instance: yuga.Yuga) =>
  instance.month() === 10 && instance.day() === 4 && Math.ceil(instance.date() / 7) === 4;

/**
 * The month's working weeks of a date in a locale, as the days of the month.
 */
const week = (tag: string, date: string) =>
  yuga
    .utc(date)
    .locale(tag)
    .monthBusinessWeeks()
    .map((value) => value.map((at) => at.format("D")).join(" "));

/**
 * Moment.js's `businessDiff`, its second argument (a signed result) isn't in its types.
 */
const momentDiff = (from: moment.Moment, to: moment.Moment, relative: boolean): number =>
  (<(that: moment.Moment, relative: boolean) => number>(<unknown>from.businessDiff)).call(
    from,
    to,
    relative
  );

describe("moment-business-days", () => {
  test.prop([days, hours, holidays], { numRuns: 200 })(
    "isBusinessDay and isHoliday",
    (at, time, list) => {
      const [ours, theirs] = both(at * day + time, list);

      expect(ours.isBusinessDay()).toBe(theirs.isBusinessDay());
      expect(ours.isHoliday()).toBe(theirs.isHoliday());
    }
  );

  test.prop([days, hours, holidays, fc.integer({ min: -400, max: 400 })], { numRuns: 200 })(
    "businessAdd, businessSubtract, nextBusinessDay and prevBusinessDay",
    (at, time, list, count) => {
      const [ours, theirs] = both(at * day + time, list);

      expect(+ours.businessAdd(count)).toBe(+theirs.clone().businessAdd(count));
      expect(+ours.businessSubtract(count)).toBe(+theirs.clone().businessSubtract(count));
      expect(+ours.nextBusinessDay()).toBe(+theirs.clone().nextBusinessDay());
      expect(+ours.prevBusinessDay()).toBe(+theirs.clone().prevBusinessDay());
    }
  );

  // NOTE: From a non-working day a week never lands on a working day (both end at the end of the
  // range, after a long time).
  test.prop([days, hours, holidays, fc.integer({ min: -9, max: 9 })], { numRuns: 100 })(
    "businessAdd of weeks",
    (at, time, list, count) => {
      const [ours, theirs] = both(at * day + time, list);

      fc.pre(ours.isBusinessDay());

      expect(+ours.businessAdd(count, "week")).toBe(+theirs.clone().businessAdd(count, "weeks"));
    }
  );

  // NOTE: Moment.js's compares the times of day as well, the same time of day is what both count.
  test.prop([days, near, hours, holidays], { numRuns: 100 })(
    "businessDiff, of the same time of day",
    (from, away, time, list) => {
      const [ours, theirs] = both(from * day + time, list);
      const [oursEnd, theirsEnd] = both((from + away) * day + time, list);

      expect(Math.abs(ours.businessDiff(oursEnd))).toBe(momentDiff(theirs, theirsEnd, false) + 0);
      expect(ours.businessDiff(oursEnd)).toBe(momentDiff(theirs, theirsEnd, true) + 0);
    }
  );

  test.prop([days, hours], { numRuns: 200 })(
    "businessDaysIntoMonth, monthBusinessDays and monthBusinessWeeks",
    (at, time) => {
      const [ours, theirs] = both(at * day + time, []);
      const into = theirs.clone().businessDaysIntoMonth();

      // NOTE: A day before the first working day of its month is the last one of the month before
      // for Moment.js (0 here).
      if (ours.isBusinessDay() || ours.prevBusinessDay().month() === ours.month())
        expect(ours.businessDaysIntoMonth()).toBe(into);

      expect(ours.monthBusinessDays().map((value) => value.format("YYYY-MM-DD"))).toEqual(
        theirs
          .clone()
          .monthBusinessDays()
          .map((value) => value.format("YYYY-MM-DD"))
      );
      // NOTE: Moment.js's weeks can be empty (a month ending on a Friday), the first of them starts
      // on Monday as ours do in `en`, where weeks start on Sunday.
      expect(
        ours.monthBusinessWeeks().map((group) => group.map((value) => value.format("YYYY-MM-DD")))
      ).toEqual(
        theirs
          .clone()
          .monthBusinessWeeks()
          .filter((group: unknown[]) => group.length)
          .map((group: moment.Moment[]) => group.map((value) => value.format("YYYY-MM-DD")))
      );
    }
  );

  it("should differ in the times of day of businessDiff, and in rounding", () => {
    const [friday, momentFriday] = both(Date.UTC(2024, 4, 17, 12), []);
    const [monday, momentMonday] = both(Date.UTC(2024, 4, 20, 18), []);

    // NOTE: Moment.js counts Friday and Monday 12:00 to 18:00, ours is by calendar day.
    expect(friday.businessDiff(monday)).toBe(-1);
    expect(momentDiff(momentFriday, momentMonday, true)).toBe(-2);
    // NOTE: Moment.js rounds the count, ours truncates it.
    expect(+friday.businessAdd(1.6)).toBe(+friday.businessAdd(1));
    expect(+momentFriday.clone().businessAdd(1.6)).toBe(+momentFriday.clone().businessAdd(2));
  });
});

/**
 * Steps a day at a time, the straightforward answer.
 */
const walk = (start: yuga.Yuga, count: number): yuga.Yuga => {
  // NOTE: From the start each time, a wall clock that doesn't exist on a DST day (02:30) moves
  // forward there only.
  let current = start;

  for (let left = Math.abs(count), at = 0; left;) {
    current = start.add(Math.sign(count) * ++at, "day");

    if (current.isBusinessDay()) left--;
  }

  return current;
};

/**
 * The working days from one instance up to another, a day at a time.
 */
const walkCount = (from: yuga.Yuga, to: yuga.Yuga): number => {
  let total = 0;

  for (let current = from; current.format("YYYY-MM-DD") < to.format("YYYY-MM-DD");) {
    if (current.isBusinessDay()) total++;

    current = current.add(1, "day");
  }

  return total;
};

describe("Any weekend, holidays and time zone, against a day at a time", () => {
  const weekend = fc.record({ workingDays: weekdays, holidays });
  // NOTE: Apia and Kiritimati skipped a day (2011-12-30, 1994-12-31), a day at a time doesn't see
  // it and the weekday arithmetic does: it counts as a day, and `add` moves past it.
  const zone = fc.option(
    arb.zone.filter((name) => !/Apia|Kiritimati/.test(name)),
    { nil: undefined }
  );
  test.prop([weekend, days, hours, zone, fc.integer({ min: -60, max: 60 })], { numRuns: 200 })(
    "businessAdd, with holidays as dates",
    (config, at, time, zoneName, count) => {
      const start = make(config, at, time, zoneName);

      expect(+start.businessAdd(count)).toBe(+walk(start, count));
    }
  );

  test.prop([weekend, days, hours, zone, fc.integer({ min: -60, max: 60 })], { numRuns: 200 })(
    "businessAdd, with holidays as a function",
    (config, at, time, zoneName, count) => {
      const dates = new Set(config.holidays.map(iso));
      const start = yuga.tz(at * day + time, zoneName ?? "UTC").locale(
        withConfig({
          workingDays: config.workingDays,
          holidays: (instance) => dates.has(instance.format("YYYY-MM-DD")),
        })
      );

      expect(+start.businessAdd(count)).toBe(+walk(start, count));
      expect(start.isHoliday()).toBe(dates.has(start.format("YYYY-MM-DD")));
    }
  );

  test.prop([weekend, days, hours, near, hours, zone], { numRuns: 150 })(
    "businessDiff",
    (config, from, fromTime, away, toTime, zoneName) => {
      const start = make(config, from, fromTime, zoneName);
      const end = make(config, from + away, toTime, zoneName);
      const later = start.format("YYYY-MM-DD") >= end.format("YYYY-MM-DD");

      expect(start.businessDiff(end)).toBe(
        (later ? 1 : -1) * (later ? walkCount(end, start) : walkCount(start, end)) + 0
      );
    }
  );

  // NOTE: `a.businessDiff(b)` is signed like `diff` (positive when `a` is later), so it is
  // subtracted: from a working day, or from a later day, the result is the first working day at or
  // after `b`.
  test.prop([weekend, days, hours, near, hours, zone], { numRuns: 150 })(
    "businessAdd and businessDiff agree",
    (config, from, fromTime, away, toTime, zoneName) => {
      const start = make(config, from, fromTime, zoneName);
      const end = make(config, from + away, toTime, zoneName);

      if (!start.isBusinessDay() && start.format("YYYY-MM-DD") < end.format("YYYY-MM-DD")) return;

      const first = end.isBusinessDay() ? end : end.nextBusinessDay();
      const result = start.businessSubtract(start.businessDiff(end));

      expect(result.format("YYYY-MM-DD")).toBe(
        start.format("YYYY-MM-DD") === end.format("YYYY-MM-DD")
          ? start.format("YYYY-MM-DD")
          : first.format("YYYY-MM-DD")
      );
    }
  );
});

describe("businessAdd", () => {
  it("should move from a non-working day to the next working day, and keep the wall clock", () => {
    const saturday = yuga.tz("2024-05-18T09:30", "Europe/Berlin");

    expect(saturday.businessAdd(1).format()).toBe("2024-05-20T09:30:00+02:00");
    expect(saturday.businessAdd(-1).format()).toBe("2024-05-17T09:30:00+02:00");
    expect(saturday.businessAdd(0).format()).toBe("2024-05-18T09:30:00+02:00");
    expect(saturday.businessAdd(6).format()).toBe("2024-05-27T09:30:00+02:00");
    expect(saturday.businessAdd(1.9).format()).toBe("2024-05-20T09:30:00+02:00");
    expect(saturday.businessSubtract(5).format()).toBe("2024-05-13T09:30:00+02:00");
  });

  it("should count whole weeks, not days", () => {
    expect(yuga.utc("2024-05-15").businessAdd(250).format("YYYY-MM-DD")).toBe("2025-05-02");
    expect(yuga.utc("2024-05-15").businessAdd(-250).format("YYYY-MM-DD")).toBe("2023-05-31");
    expect(yuga.utc("2024-05-15").businessAdd(1e6).format("YYYY-MM-DD")).toBe("5857-06-12");
  });

  it("should skip the holidays of the extension's config, as a string and as an instance", () => {
    expect(yuga.utc("2024-12-24").businessAdd(1).format("YYYY-MM-DD")).toBe("2024-12-27");
    expect(yuga.utc("2024-12-27").businessAdd(-1).format("YYYY-MM-DD")).toBe("2024-12-24");
    // NOTE: Dec 26 is Dec 26 for the Tokyo instance in whatever zone it is asked in.
    expect(yuga.utc("2024-12-26").isHoliday()).toBe(true);
    expect(yuga.utc("2024-12-26").isBusinessDay()).toBe(false);
    expect(yuga.utc("2024-12-27").isBusinessDay()).toBe(true);
  });

  it("should end on a working day when a holiday is the last day", () => {
    const locale = withConfig({ holidays: ["2024-05-17", "2024-05-20"] });

    expect(yuga.utc("2024-05-16").locale(locale).businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-21"
    );
    expect(yuga.utc("2024-05-21").locale(locale).businessAdd(-1).format("YYYY-MM-DD")).toBe(
      "2024-05-16"
    );
  });

  it("should move by another unit, counting the days that land on a working day", () => {
    const monday = yuga.utc("2024-05-13");
    const locale = withConfig({ holidays: ["2024-05-20"] });

    expect(monday.businessAdd(2, "week").format("YYYY-MM-DD")).toBe("2024-05-27");
    expect(monday.locale(locale).businessAdd(2, "weeks").format("YYYY-MM-DD")).toBe("2024-06-03");
    // NOTE: April 13th is a Saturday.
    expect(monday.businessAdd(-1, "month").format("YYYY-MM-DD")).toBe("2024-03-13");
    expect(monday.businessAdd(3, "day").format("YYYY-MM-DD")).toBe("2024-05-16");
  });

  it("should stay invalid, and stop at the end of the range", () => {
    expect(yuga(NaN).businessAdd(1).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").businessAdd(NaN).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").businessAdd(Infinity).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").businessAdd(1e15).isValid()).toBe(false);
    expect(yuga.utc("2024-05-15").businessAdd(1e15, "year").isValid()).toBe(false);
  });

  it("should keep the wall clock on DST days", () => {
    const friday = yuga.tz("2024-03-08T02:30", "America/New_York");

    // NOTE: Monday the 11th is after the spring forward of Sunday the 10th.
    expect(friday.businessAdd(1).format()).toBe("2024-03-11T02:30:00-04:00");
    expect(friday.businessAdd(1).businessSubtract(1).format()).toBe("2024-03-08T02:30:00-05:00");
    expect(yuga.tz("2024-11-01T09:00", "America/New_York").businessAdd(1).format()).toBe(
      "2024-11-04T09:00:00-05:00"
    );
  });
});

describe("The weekend of the locale", () => {
  it("should be Friday and Saturday in he-IL and ar-SA, Saturday and Sunday in en", () => {
    for (const [tag, working] of [
      ["he-IL", [0, 1, 2, 3, 4]],
      ["ar-SA", [0, 1, 2, 3, 4]],
      ["en-US", [1, 2, 3, 4, 5]],
      ["fr", [1, 2, 3, 4, 5]],
    ] as const) {
      // NOTE: May 12th 2024 is a Sunday.
      const open = [0, 1, 2, 3, 4, 5, 6].map((at) =>
        yuga.utc("2024-05-12").add(at, "day").locale(tag).isBusinessDay()
      );

      expect(open.map((is, at) => is && at)).toEqual(
        [0, 1, 2, 3, 4, 5, 6].map((at) => (<readonly number[]>working).includes(at) && at)
      );
    }

    expect(yuga.utc("2024-05-16").locale("he-IL").businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-19"
    );
    expect(yuga.utc("2024-05-16").locale("he-IL").businessDiff("2024-05-12")).toBe(4);
    expect(yuga.utc("2024-05-16").locale("en").businessDiff("2024-05-12")).toBe(3);
    expect(yuga.utc("2024-05-19").locale("he-IL").businessDiff("2024-05-16")).toBe(1);
  });

  it("should be read once per locale", () => {
    const original = Intl.Locale;
    let built = 0;

    Object.defineProperty(Intl, "Locale", {
      configurable: true,
      value: new Proxy(original, {
        construct(target, args) {
          built++;

          return Reflect.construct(target, args);
        },
      }),
    });

    try {
      const date = yuga.utc("2024-05-16").locale("ja");

      date.isBusinessDay();
      date.businessAdd(5);
      date.businessDiff("2024-01-01");

      expect(built).toBe(1);
    } finally {
      Object.defineProperty(Intl, "Locale", { configurable: true, value: original });
    }
  });

  it("should be a custom workingDays, which comes before the weekend", () => {
    const locale = withConfig({ workingDays: [0, 2, 4] });
    const sunday = yuga.utc("2024-05-12").locale(locale);

    expect(sunday.isBusinessDay()).toBe(true);
    expect(sunday.nextBusinessDay().format("YYYY-MM-DD")).toBe("2024-05-14");
    expect(sunday.businessAdd(4).format("YYYY-MM-DD")).toBe("2024-05-21");
    expect(yuga.utc("2024-05-18").locale(locale).businessAdd(-3).format("YYYY-MM-DD")).toBe(
      "2024-05-12"
    );
  });

  it("should have no working days to throw for", () => {
    expect(() =>
      yuga
        .utc("2024-05-12")
        .locale(withConfig({ workingDays: [] }))
        .isBusinessDay()
    ).toThrow(RangeError);
  });

  it("should take the holidays of the locale over the config's", () => {
    // NOTE: `en` has the config's, a locale without `holidays` too.
    expect(yuga.utc("2024-12-25").isHoliday()).toBe(true);
    expect(
      yuga
        .utc("2024-12-25")
        .locale(withConfig({ workingDays: [1] }))
        .isHoliday()
    ).toBe(true);
    expect(
      yuga
        .utc("2024-12-25")
        .locale(withConfig({ holidays: [] }))
        .isHoliday()
    ).toBe(false);
    expect(
      yuga
        .utc("2024-12-25")
        .locale(withConfig({ holidays: [] }))
        .isBusinessDay()
    ).toBe(true);
  });
});

describe("Holidays", () => {
  const thanksgiving = withConfig({ holidays: fourthThursday });

  it("should be a function of the instance, for the days asked about", () => {
    expect(yuga.utc("2024-11-28").locale(thanksgiving).isHoliday()).toBe(true);
    expect(yuga.utc("2024-11-28").locale(thanksgiving).isBusinessDay()).toBe(false);
    expect(yuga.utc("2024-11-21").locale(thanksgiving).isHoliday()).toBe(false);
    expect(yuga.utc("2024-11-27").locale(thanksgiving).businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-11-29"
    );
    expect(yuga.utc("2024-11-01").locale(thanksgiving).businessDiff("2024-12-01")).toBe(-20);
    expect(yuga.utc("2024-11-30").locale(thanksgiving).businessDaysIntoMonth()).toBe(20);
  });

  it("should be called in the time zone and wall clock of the instance", () => {
    const seen: string[] = [];
    const spy = withConfig({
      holidays: (instance) => {
        seen.push(instance.format());

        return false;
      },
    });

    yuga.tz("2024-05-17T10:20", "Asia/Tokyo").locale(spy).businessAdd(1);

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((value) => value.includes("T10:20:00+09:00"))).toBe(true);
  });

  it("should be compared by the calendar day in the time zone of the instance", () => {
    const locale = withConfig({ holidays: ["2024-05-17"] });
    // NOTE: The same instant, May 17th in Tokyo and May 16th in New York.
    const instant = Date.UTC(2024, 4, 17, 2);

    expect(yuga.tz(instant, "Asia/Tokyo").locale(locale).isHoliday()).toBe(true);
    expect(yuga.tz(instant, "America/New_York").locale(locale).isHoliday()).toBe(false);
    expect(yuga.tz(instant, "Asia/Tokyo").locale(locale).businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-20"
    );
    expect(
      yuga.tz(instant, "America/New_York").locale(locale).businessAdd(-1).format("YYYY-MM-DD")
    ).toBe("2024-05-15");
  });

  it("should ignore holidays that aren't dates, and repeats", () => {
    const locale = withConfig({ holidays: ["2024-05-15", "2024-05-15", "nonsense", "2024-05-18"] });

    expect(yuga.utc("2024-05-14").locale(locale).businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-16"
    );
    // NOTE: A holiday on a weekend is a holiday, and doesn't take a working day.
    expect(yuga.utc("2024-05-18").locale(locale).isHoliday()).toBe(true);
    expect(yuga.utc("2024-05-17").locale(locale).businessDiff("2024-05-20")).toBe(-1);
  });
});

describe("businessDiff", () => {
  it("should not count the end, and be signed like diff", () => {
    const friday = yuga.utc("2024-05-17T12:00");
    const monday = yuga.utc("2024-05-20T06:00");

    expect(friday.businessDiff(monday)).toBe(-1);
    expect(monday.businessDiff(friday)).toBe(1);
    expect(friday.businessDiff(friday)).toBe(0);
    expect(friday.businessDiff(friday.add(3, "hour"))).toBe(0);
    expect(monday.businessDiff("2024-05-13T00:00")).toBe(5);
    expect(yuga.utc("2024-05-20").businessDiff("2024-05-18")).toBe(0);
    expect(yuga.utc("2024-05-21").businessDiff("2024-05-18")).toBe(1);
  });

  it("should count the times of day on working days, for a float", () => {
    expect(yuga.utc("2024-05-20T06:00Z").businessDiff("2024-05-17T12:00Z", true)).toBe(0.75);
    expect(yuga.utc("2024-05-17T12:00Z").businessDiff("2024-05-20T06:00Z", true)).toBe(-0.75);
    expect(yuga.utc("2024-05-17T18:00Z").businessDiff("2024-05-17T06:00Z", true)).toBe(0.5);
    expect(yuga.utc("2024-05-18T18:00Z").businessDiff("2024-05-18T06:00Z", true)).toBe(0);
    expect(yuga.utc("2024-05-21T00:00Z").businessDiff("2024-05-18T12:00Z", true)).toBe(1);
    expect(yuga.utc("2024-05-21T12:00Z").businessDiff("2024-05-18T12:00Z", true)).toBe(1.5);
  });

  it("should count in the time zone of the instance, and over many years", () => {
    // NOTE: Monday 02:00 in Tokyo is Sunday in New York.
    const tokyo = yuga.tz("2024-05-20T02:00", "Asia/Tokyo");

    expect(tokyo.businessDiff(yuga.tz("2024-05-17T12:00", "America/New_York"))).toBe(0);
    expect(tokyo.businessDiff("2024-05-17T00:00Z")).toBe(1);
    expect(yuga.utc("2034-05-15").businessDiff("2024-05-15")).toBe(2606);
  });

  it("should be NaN when invalid, as should businessDaysIntoMonth", () => {
    expect(yuga.utc("2024-05-15").businessDiff(NaN)).toBeNaN();
    expect(yuga(NaN).businessDiff("2024-05-15")).toBeNaN();
    expect(yuga(NaN).businessDaysIntoMonth()).toBeNaN();
    expect(yuga(NaN).isBusinessDay()).toBe(false);
    expect(yuga(NaN).isHoliday()).toBe(false);
    expect(yuga(NaN).monthBusinessDays()).toEqual([]);
    expect(yuga(NaN).monthBusinessWeeks()).toEqual([]);
  });

  it("should be now without an argument", () => {
    expect(Math.abs(yuga().businessDiff())).toBeLessThanOrEqual(1);
  });
});

describe("The month", () => {
  it("should count the working days into the month, a day that isn't one counts up to the last", () => {
    expect(yuga.utc("2024-05-01").businessDaysIntoMonth()).toBe(1);
    expect(yuga.utc("2024-05-17").businessDaysIntoMonth()).toBe(13);
    expect(yuga.utc("2024-05-19").businessDaysIntoMonth()).toBe(13);
    expect(yuga.utc("2024-06-01").businessDaysIntoMonth()).toBe(0);
    // NOTE: Two of its 22 working days are the config's holidays.
    expect(yuga.utc("2024-12-31").businessDaysIntoMonth()).toBe(20);
  });

  it("should list the working days of the month, at the start of each day", () => {
    const list = yuga.tz("2024-12-15T10:00", "America/New_York").monthBusinessDays();

    expect(list.map((value) => value.format("D"))).toEqual(
      "2 3 4 5 6 9 10 11 12 13 16 17 18 19 20 23 24 27 30 31".split(" ")
    );
    expect(list[0]!.format()).toBe("2024-12-02T00:00:00-05:00");
  });

  it("should group them by the weeks of the locale, and skip weeks without any", () => {
    expect(week("en", "2024-12-15")).toEqual([
      "2 3 4 5 6",
      "9 10 11 12 13",
      "16 17 18 19 20",
      "23 24 27",
      "30 31",
    ]);
    // NOTE: Weeks start on Monday in `en-gb`, and on Sunday in he-IL where Friday and Saturday aren't working.
    expect(week("en-gb", "2024-09-10")).toEqual([
      "2 3 4 5 6",
      "9 10 11 12 13",
      "16 17 18 19 20",
      "23 24 25 26 27",
      "30",
    ]);
    expect(week("he-IL", "2024-09-10")).toEqual([
      "1 2 3 4 5",
      "8 9 10 11 12",
      "15 16 17 18 19",
      "22 23 24 25 26",
      "29 30",
    ]);
    // NOTE: One working weekday, a week each.
    expect(
      yuga
        .utc("2024-05-15")
        .locale(withConfig({ workingDays: [3] }))
        .monthBusinessWeeks()
        .map((value) => value.length)
    ).toEqual([1, 1, 1, 1, 1]);
  });
});
