import { yuga as olderCore } from "@/index.js";
import { businessDays as olderBusinessDays } from "@/addons/business-days/index.js";
import { inOlder, parentPack } from "./helpers.js";
import { format } from "@/addons/format/index.js";
import { businessDays } from "@/addons/business-days/index.js";
import { plain } from "@/addons/plain/index.js";
import { chronology } from "@/addons/chronology/index.js";
import { diff } from "@/addons/diff/index.js";
import { locales } from "@/addons/locales/index.js";
import { yuga as base, type yuga as yugaType } from "@/index.js";
import { fc, test } from "@fast-check/vitest";
import moment from "moment";
import { Temporal as Oracle } from "temporal-polyfill/implementation";
// @ts-expect-error -- Vite's `?raw` text import has no types here.
import momentBusinessDays from "moment-business-days/index.js?raw";
import { beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import * as arb from "./arbitraries.js";
import { isNode, useSystemZone } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

// NOTE: moment-business-days is a script that `require`s Moment.js (and its `module`). In a browser,
// the `moment` Vite serves has no `fn` for that `require` to find, so the script is run here with
// the Moment.js the tests import, the same as `moment-round` (see `round.test.ts`).
new Function("require", "module", <string>momentBusinessDays)(() => moment);

// NOTE: The addon's own config is a holiday for every locale without its own: Christmas 2024,
// given as a string and as an instance (the instance keeps its own calendar day).
type Instance = yugaType.Yuga<"businessDays">;
type Formatted = yugaType.Yuga<"businessDays" | "format">;
type Locale = yugaType.Locale<"businessDays">;

const configured = valid(
  base.with([
    businessDays,
    {
      holidays: ["2024-12-25", checked(base.tz("2024-12-26T23:30", "Asia/Tokyo"))],
    },
  ])
);
const yuga = valid(configured.with(diff, locales, format));

let names = 0;

/**
 * A locale of its own (`locale.businessDays`), so every property has its own config, defined by
 * name. Its name isn't a tag, a weekend isn't read from it.
 */
const withConfig = (config: Locale["businessDays"], weekStart?: number): string => {
  const name = `bd-${names++}`;

  yuga.define({
    locales: {
      [name]: { name, months: [], weekdays: [], ordinal: String, businessDays: config, weekStart },
    },
  });

  return name;
};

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
const weekdays = fc.uniqueArray(fc.integer({ min: 1, max: 7 }), { minLength: 1 });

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

const fourthThursday = (instance: Instance) =>
  instance.month - 1 === 10 && instance.dayOfWeek % 7 === 4 && Math.ceil(instance.day / 7) === 4;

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
  (<(that: moment.Moment, relative: boolean) => number>from.businessDiff).call(from, to, relative);

type WeekInfo = { firstDay: number; weekend: number[] };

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
    "businessAdd, businessSubtract, nextBusinessDay and previousBusinessDay",
    (at, time, list, count) => {
      const [ours, theirs] = both(at * day + time, list);

      expect(+checked(ours.businessAdd(count))).toBe(+theirs.clone().businessAdd(count));
      expect(+checked(ours.businessSubtract(count))).toBe(+theirs.clone().businessSubtract(count));
      expect(+ours.nextBusinessDay()).toBe(+theirs.clone().nextBusinessDay());
      expect(+ours.previousBusinessDay()).toBe(+theirs.clone().prevBusinessDay());
    }
  );

  // NOTE: From a non-working day a week never lands on a working day (both end at the end of the
  // range, after a long time).
  test.prop([days, hours, holidays, fc.integer({ min: -9, max: 9 })], { numRuns: 100 })(
    "businessAdd of weeks",
    (at, time, list, count) => {
      const [ours, theirs] = both(at * day + time, list);

      fc.pre(ours.isBusinessDay());

      expect(+checked(ours.businessAdd(count, "week"))).toBe(
        +theirs.clone().businessAdd(count, "weeks")
      );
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
      if (ours.isBusinessDay() || ours.previousBusinessDay().month - 1 === ours.month - 1)
        expect(ours.businessDaysIntoMonth).toBe(into);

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
          .filter((group: moment.Moment[]) => group.length)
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
const walk = (start: Instance, count: number): Instance => {
  // NOTE: From the start each time, a wall clock that doesn't exist on a DST day (02:30) moves
  // forward there only.
  let current = start;

  for (let left = Math.abs(count), at = 0; left;) {
    current = checked(start.add(Math.sign(count) * ++at, "day"));

    if (current.isBusinessDay()) left--;
  }

  return current;
};

/**
 * The working days from one instance up to another, a day at a time.
 */
const walkCount = (from: Instance, to: Instance): number => {
  let total = 0;

  for (
    let current = from;
    (<Formatted>current).format("YYYY-MM-DD") < (<Formatted>to).format("YYYY-MM-DD");
  ) {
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

      expect(+checked(start.businessAdd(count))).toBe(+walk(start, count));
    }
  );

  test.prop([weekend, days, hours, zone, fc.integer({ min: -60, max: 60 })], { numRuns: 200 })(
    "businessAdd, with holidays as a function",
    (config, at, time, zoneName, count) => {
      const dates = new Set(config.holidays.map(iso));
      const start = yuga.tz(at * day + time, zoneName ?? "UTC").locale(
        withConfig({
          workingDays: config.workingDays,
          holidays: (instance) => dates.has((<Formatted>instance).format("YYYY-MM-DD")),
        })
      );

      expect(+checked(start.businessAdd(count))).toBe(+walk(start, count));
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
  // after `b`, or `a` itself when no working day comes between them (the difference is 0).
  test.prop([weekend, days, hours, near, hours, zone], {
    numRuns: 150,
    // NOTE: From a Tuesday to the Monday before, Sunday the only working day.
    examples: [[{ workingDays: [7], holidays: [] }, 12_332, 0, -1, 0, undefined]],
  })("businessAdd and businessDiff agree", (config, from, fromTime, away, toTime, zoneName) => {
    const start = make(config, from, fromTime, zoneName);
    const end = make(config, from + away, toTime, zoneName);

    if (!start.isBusinessDay() && start.format("YYYY-MM-DD") < end.format("YYYY-MM-DD")) return;

    const first = (end.isBusinessDay() ? end : end.nextBusinessDay()).format("YYYY-MM-DD");
    const result = checked(start.businessSubtract(start.businessDiff(end)));
    const startDay = start.format("YYYY-MM-DD");
    const endDay = end.format("YYYY-MM-DD");

    expect(result.format("YYYY-MM-DD")).toBe(
      startDay === endDay || (startDay > endDay && first > startDay) ? startDay : first
    );
  });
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

  it("should skip the holidays of the addon's config, as a string and as an instance", () => {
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
    expect(checked(yuga.utc("2024-05-15").businessAdd(NaN)).isValid()).toBe(false);
    expect(checked(yuga.utc("2024-05-15").businessAdd(Infinity)).isValid()).toBe(false);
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
      ["he-IL", [7, 1, 2, 3, 4]],
      ["ar-SA", [7, 1, 2, 3, 4]],
      ["en-US", [1, 2, 3, 4, 5]],
      ["fr", [1, 2, 3, 4, 5]],
    ] as const) {
      // NOTE: May 12th 2024 is a Sunday.
      const open = [1, 2, 3, 4, 5, 6, 7].map((at) =>
        checked(yuga.utc("2024-05-12").add(at, "day")).locale(tag).isBusinessDay()
      );

      expect(open.map((is, index) => is && index + 1)).toEqual(
        [1, 2, 3, 4, 5, 6, 7].map((at) => (<readonly number[]>working).includes(at) && at)
      );
    }

    expect(yuga.utc("2024-05-16").locale("he-IL").businessAdd(1).format("YYYY-MM-DD")).toBe(
      "2024-05-19"
    );
    expect(yuga.utc("2024-05-16").locale("he-IL").businessDiff("2024-05-12T00:00Z")).toBe(4);
    expect(yuga.utc("2024-05-16").locale("en").businessDiff("2024-05-12T00:00Z")).toBe(3);
    expect(yuga.utc("2024-05-19").locale("he-IL").businessDiff("2024-05-16T00:00Z")).toBe(1);
  });

  it("should be read once per locale", () => {
    // NOTE: The development probe of a tag with no packs loaded reads it once too, before the spy.
    yuga.utc("2024-05-16").locale("ja");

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
    const locale = withConfig({ workingDays: [7, 2, 4] });
    const sunday = yuga.utc("2024-05-12").locale(locale);

    expect(sunday.isBusinessDay()).toBe(true);
    expect(sunday.nextBusinessDay().format("YYYY-MM-DD")).toBe("2024-05-14");
    expect(sunday.businessAdd(4).format("YYYY-MM-DD")).toBe("2024-05-21");
    expect(yuga.utc("2024-05-18").locale(locale).businessAdd(-3).format("YYYY-MM-DD")).toBe(
      "2024-05-12"
    );
  });

  it("should have no business day without working days", () => {
    // NOTE: Only integers from 1 to 7 are days of the week.
    for (const workingDays of [[], [-1], [Number.NaN], [0], [8], [1.5], [Infinity]]) {
      const sample = yuga.utc("2024-05-12").locale(withConfig({ workingDays }));

      expect(sample.isBusinessDay()).toBe(false);
      expect(sample.businessAdd(1).isValid()).toBe(false);
      expect(sample.businessAdd(2, "hour").isValid()).toBe(false);
      expect(+sample.businessAdd(0)).toBe(+sample);
      expect(sample.businessDiff(sample.add(30, "day"))).toBe(0);
      expect(sample.monthBusinessDays()).toEqual([]);
    }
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

describe("Mutation gaps of the caps and the fallbacks", () => {
  it("should fall back to a Saturday and Sunday weekend without getWeekInfo", () => {
    const proto = <Intl.Locale & { getWeekInfo?: () => WeekInfo }>Intl.Locale.prototype;
    const saved = proto.getWeekInfo;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    delete proto.getWeekInfo;
    try {
      const locale = withConfig(undefined);
      expect(yuga.utc("2024-05-18").locale(locale).isBusinessDay()).toBe(false);
      expect(yuga.utc("2024-05-17").locale(locale).isBusinessDay()).toBe(true);
    } finally {
      proto.getWeekInfo = saved;
      warn.mockRestore();
    }
  });

  it("should count a span of exactly 1e5 days", () => {
    const locale = withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7], holidays: () => false });
    const start = yuga.utc("2000-01-01").locale(locale);
    expect(start.add(1e5, "day").businessDiff(start)).toBe(1e5);
  });

  it("should land exactly on the step budget", () => {
    expect(yuga.utc("2024-01-06T20:13:20").businessAdd(1, "second").format()).toBe(
      "2024-01-08T00:00:00Z"
    );
    expect(yuga.utc("2024-01-06T20:13:19").businessAdd(1, "second").isValid()).toBe(false);
  });

  it("should allow a later pass to land exactly on the limit", () => {
    const start = yuga.utc("2000-01-01");
    const locale = withConfig({
      workingDays: [1, 2, 3, 4, 5, 6, 7],
      holidays: (date) => {
        const offset = Math.round(
          (<yugaType.Yuga<"businessDays" | "diff">>date).diff(start, "day", true)
        );
        return offset >= 1 && offset <= 100001;
      },
    });
    expect(start.locale(locale).businessAdd(99993).diff(start, "day")).toBe(199994);
  });

  it("should skip days that aren't working days between passes", () => {
    const start = yuga.utc("2024-01-01"); // a Monday
    const locale = withConfig({
      workingDays: [1],
      holidays: (date) => {
        const offset = Math.round(
          (<yugaType.Yuga<"businessDays" | "diff">>date).diff(start, "day", true)
        );
        return offset >= 7 && offset <= 1e5 + 2;
      },
    });
    expect(start.locale(locale).businessAdd(1).diff(start, "day")).toBe(1e5 + 9);
  });

  it("should take the limit from the distance, not the sum", () => {
    const start = yuga.utc("2024-01-01");
    const locale = withConfig({
      workingDays: [1],
      holidays: (date) => {
        const offset = Math.round(
          (<yugaType.Yuga<"businessDays" | "diff">>date).diff(start, "day", true)
        );
        return offset >= 7 && offset <= 1e5 + 50;
      },
    });
    expect(start.locale(locale).businessAdd(1).isValid()).toBe(false);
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
    expect(yuga.utc("2024-11-30").locale(thanksgiving).businessDaysIntoMonth).toBe(20);
  });

  it("should be called in the time zone and wall clock of the instance", () => {
    const seen: string[] = [];
    const spy = withConfig({
      holidays: (instance) => {
        seen.push((<Formatted>instance).format());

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
    expect(monday.businessDiff("2024-05-13T00:00Z")).toBe(5);
    expect(yuga.utc("2024-05-20").businessDiff("2024-05-18T00:00Z")).toBe(0);
    expect(yuga.utc("2024-05-21").businessDiff("2024-05-18T00:00Z")).toBe(1);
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
    expect(yuga.utc("2034-05-15").businessDiff("2024-05-15T00:00Z")).toBe(2606);
  });

  it("should be NaN when invalid, as should businessDaysIntoMonth", () => {
    expect(yuga.utc("2024-05-15").businessDiff(NaN)).toBeNaN();
    expect(yuga(NaN).businessDiff("2024-05-15")).toBeNaN();
    expect(yuga(NaN).businessDaysIntoMonth).toBeNaN();
    expect(yuga(NaN).isBusinessDay()).toBe(false);
    expect(yuga(NaN).isHoliday()).toBe(false);
    expect(yuga(NaN).monthBusinessDays()).toEqual([]);
    expect(yuga(NaN).monthBusinessWeeks()).toEqual([]);
  });

  it("should be now without an argument", () => {
    expect(Math.abs(yuga().businessDiff())).toBeLessThanOrEqual(1);
  });
});

describe("Mutation gaps of the float businessDiff and the week start", () => {
  it("should add the minutes, seconds and milliseconds of the time", () => {
    const locale = withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7] });
    expect(
      yuga.utc("2024-01-02T06:30:15.250").locale(locale).businessDiff("2024-01-01T00:00Z", true)
    ).toBe(1 + (((6 * 60 + 30) * 60 + 15) * 1e3 + 250) / 864e5);
  });

  it("should sign the times of both dates around a holiday", () => {
    const locale = withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7], holidays: ["2024-03-05"] });
    expect(
      yuga.utc("2024-03-06T21:36").locale(locale).businessDiff("2024-03-05T12:00Z", true)
    ).toBeCloseTo(0.9);
    expect(
      yuga.utc("2024-03-05T14:24").locale(locale).businessDiff("2024-03-06T14:24Z", true)
    ).toBeCloseTo(-0.6);
  });

  it("should split a month into weeks that start on a Monday", () => {
    const locale = withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7] }, 1);
    expect(
      yuga
        .utc("2024-01-15")
        .locale(locale)
        .monthBusinessWeeks()
        .map((row) => row.length)
    ).toEqual([7, 7, 7, 7, 3]);
  });
});

describe("The month", () => {
  it("should count the working days into the month, a day that isn't one counts up to the last", () => {
    expect(yuga.utc("2024-05-01").businessDaysIntoMonth).toBe(1);
    expect(yuga.utc("2024-05-17").businessDaysIntoMonth).toBe(13);
    expect(yuga.utc("2024-05-19").businessDaysIntoMonth).toBe(13);
    expect(yuga.utc("2024-06-01").businessDaysIntoMonth).toBe(0);
    // NOTE: Two of its 22 working days are the config's holidays.
    expect(yuga.utc("2024-12-31").businessDaysIntoMonth).toBe(20);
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

/**
 * A locale where every day from a year on is a holiday.
 */
const after = (year: number) => withConfig({ holidays: (instance) => instance.year >= year });

describe("Holidays as dates in any form", () => {
  it("should be the calendar day of a Date or a number in the system's time zone", () => {
    // NOTE: Local midnight of the 25th (New York in tests) is the 26th in UTC and the 25th in Tokyo.
    const locale = withConfig({
      holidays: [new Date(2024, 11, 25), new Date(2024, 11, 27, 23, 30).getTime()],
    });

    expect(yuga.tz("2024-12-25T12:00", "Asia/Tokyo").locale(locale).isHoliday()).toBe(true);
    expect(yuga.tz("2024-12-24T12:00", "Asia/Tokyo").locale(locale).isHoliday()).toBe(false);
    expect(yuga.utc("2024-12-27").locale(locale).isHoliday()).toBe(true);
    expect(yuga.utc("2024-12-28").locale(locale).isHoliday()).toBe(false);
  });
});

describe("Holidays as a function, and units, are bounded", () => {
  it("should call the function once for each day, and stop at the end of the range", () => {
    const seen: string[] = [];
    const locale = withConfig({
      holidays: (instance) => {
        seen.push((<Formatted>instance).format("YYYY-MM-DD"));

        return instance.day % 5 === 0;
      },
    });

    yuga.utc("2024-05-01").locale(locale).businessAdd(30);

    expect(seen.length).toBeGreaterThan(30);
    expect(new Set(seen).size).toBe(seen.length);
    expect(yuga.utc("2024-05-01").locale(after(1e5)).businessAdd(1e15).isValid()).toBe(false);
    expect(yuga.utc("2024-05-01").locale(after(1e5)).businessAdd(-1e15).isValid()).toBe(false);
  });

  it("should be invalid for a span the function isn't called for", () => {
    // NOTE: 80,000 working days are more than 100,000 days.
    const locale = withConfig({
      holidays: (instance) => instance.month - 1 === 0 && instance.day === 1,
    });

    expect(yuga.utc("2024-01-02").locale(locale).businessAdd(80_000).isValid()).toBe(false);
    expect(yuga.utc("2024-01-02").locale(locale).businessAdd(-80_000).isValid()).toBe(false);
    expect(yuga.utc("2024-01-02").locale(locale).businessAdd(60_000).isValid()).toBe(true);
  });

  it("should be invalid when every day after the first ones is a holiday", () => {
    expect(yuga.utc("2024-12-30").locale(after(2025)).businessAdd(10).isValid()).toBe(false);
    expect(yuga.utc("2024-12-30").locale(after(2025)).businessAdd(-1).format("YYYY-MM-DD")).toBe(
      "2024-12-27"
    );
  });

  it("should be invalid at once for a unit that keeps the weekday from a non-working day", () => {
    const saturday = yuga.utc("2024-05-18");

    expect(saturday.businessAdd(1, "week").isValid()).toBe(false);
    expect(saturday.businessAdd(-3, "weeks").isValid()).toBe(false);
    expect(yuga.utc("2024-05-17").businessAdd(1, "week").format("YYYY-MM-DD")).toBe("2024-05-24");
  });

  it("should cap the steps of the small units", () => {
    const saturday = yuga.utc("2024-05-18");

    expect(saturday.businessAdd(1, "ms").isValid()).toBe(false);
    expect(saturday.businessAdd(1, "second").isValid()).toBe(false);
    expect(saturday.add(10, "hour").businessAdd(1, "hour").format("YYYY-MM-DDTHH:mm")).toBe(
      "2024-05-20T00:00"
    );
  });
});

describe("The month in a zone that skipped a day, and weeks", () => {
  it("should list each working day once, and not the missing one", () => {
    // NOTE: Apia went from Thursday the 29th to Saturday the 31st of December 2011.
    const list = yuga.tz("2011-12-15", "Pacific/Apia").monthBusinessDays();
    const dates = list.map((value) => value.format("D"));

    expect(new Set(dates).size).toBe(dates.length);
    expect(dates.at(-1)).toBe("29");
    expect(list.every((value) => value.isBusinessDay())).toBe(true);
    expect(dates).toHaveLength(21);
  });

  it("should start a week when a week or more passes between two working days", () => {
    const locale = withConfig({
      workingDays: [1, 2, 3, 4, 5],
      holidays: Array.from({ length: 7 }, (_, at) => iso(20074 + at)),
    });
    const weeks = yuga
      .utc("2024-12-15")
      .locale(locale)
      .monthBusinessWeeks()
      .map((group) => group.map((value) => value.format("D")).join(" "));

    // NOTE: 20074 is 2024-12-17, the holidays run to Monday the 23rd.
    expect(weeks).toEqual(["2 3 4 5 6", "9 10 11 12 13", "16", "24 25 26 27", "30 31"]);
  });
});

describe("never throws", () => {
  const chronologic = valid(configured.with(chronology));

  it("should end at the ends of the range", () => {
    const first = chronologic(-8.64e15).tz("America/New_York");
    const last = chronologic.utc(8.64e15).chronology("islamic-umalqura");

    expect(first.nextBusinessDay().isValid()).toBe(true);
    expect(first.previousBusinessDay().isValid()).toBe(false);
    expect(last.businessAdd(1).isValid()).toBe(false);
    expect(chronologic.utc(8.64e15).businessAdd(-1).isValid()).toBe(true);
    expect(chronologic.utc(8.64e15).businessDiff(chronologic.utc(-8.64e15))).toBe(142857142);
  });

  it("should take any unit", () => {
    const sample = chronologic.utc("2024-05-15");

    expect(sample.businessAdd(1, <never>"fortnight").isValid()).toBe(false);
    expect(sample.businessAdd(1, "isoWeek").valueOf()).toBe(
      sample.businessAdd(1, "week").valueOf()
    );
  });

  it("should take any config", () => {
    const sample = chronologic.utc("2024-05-15");

    // NOTE: The function is called for every day, `NaN` past 100,000 days.
    const fn = sample.locale(withConfig({ holidays: () => false }));

    expect(fn.businessDiff(fn.add(1000, "year"))).toBeNaN();
    expect(fn.businessAdd(1, "year").isValid()).toBe(true);
  });

  it("should be invalid at once for more units than the range of dates has", () => {
    const sample = chronologic.utc("2024-05-15");

    for (const [amount, unit] of <[number, yugaType.Unit][]>[
      [1e21, "year"],
      [8.64e15, "year"],
      [-1e8, "year"],
      [1e12, "month"],
    ]) {
      // NOTE: A step per unit would be `add` 100,000 times (its cap) before it gives up.
      const add = vi.spyOn(Object.getPrototypeOf(sample), "add");

      try {
        expect(checked(sample.businessAdd(amount, unit)).isValid()).toBe(false);
        expect(add.mock.calls.length).toBeLessThan(10);
      } finally {
        add.mockRestore();
      }
    }
  });
});

// NOTE: Node.js only: the system zone can't be changed in a browser.
describe.runIf(isNode)("The calendar day in a system time zone with an offset", () => {
  beforeEach(() => {
    useSystemZone("Asia/Tokyo");
  });

  it("should be the ISO date of the instance, whatever the system zone's offset", () => {
    const locale = withConfig({ workingDays: [1, 2, 3, 4, 5], holidays: ["2025-12-25"] });
    const noon = yuga("2025-12-25T12:00").locale(locale);

    expect(noon.isHoliday()).toBe(true);
    expect(noon.isBusinessDay()).toBe(false);
    expect(noon.startOf("day").isHoliday()).toBe(true);
    expect(noon.subtract(1, "day").isHoliday()).toBe(false);
    expect(noon.add(1, "day").isHoliday()).toBe(false);
    // NOTE: A Monday and a Saturday, midnight in Tokyo is the day before in UTC.
    expect(yuga("2025-12-29T00:00").locale(locale).isBusinessDay()).toBe(true);
    expect(yuga("2025-12-27T12:00").locale(locale).isBusinessDay()).toBe(false);
    // NOTE: Thursday the 25th is a holiday, the next working day is the Friday.
    expect(noon.businessAdd(1).format("YYYY-MM-DD")).toBe("2025-12-26");
    expect(noon.subtract(1, "day").businessAdd(1).format("YYYY-MM-DD")).toBe("2025-12-26");
  });
});

describe("business days with instances of another factory", () => {
  const first = valid(base.with(businessDays, format));
  const second = valid(base.with(businessDays).with([format, <never>undefined]));

  it("counts the days to an instance of another factory and returns its own instances", () => {
    const friday = first("2024-05-03T10:00");
    const other = second("2024-05-10T10:00");
    const next = friday.businessAdd(1);

    expect(friday.businessDiff(other)).toBe(-5);
    expect(other.businessDiff(friday)).toBe(5);
    expect(next.format("YYYY-MM-DD")).toBe("2024-05-06");
    expect(next.constructor).toBe(first().constructor);
    expect(other.constructor).toBe(second().constructor);
  });

  it("reads holidays that are instances of another factory", () => {
    const holiday = second("2024-05-06T00:00");
    const calendar = valid(base.with(format).with([businessDays, { holidays: [holiday] }]));
    const next = calendar("2024-05-03T10:00").businessAdd(1);

    expect(next.format("YYYY-MM-DD")).toBe("2024-05-07");
    expect(next.constructor).toBe(calendar().constructor);
    expect(holiday.constructor).toBe(second().constructor);
  });
});

describe("a pack's parent in an older ICU", () => {
  it("should have the parent's weekend", () => {
    // NOTE: Not every engine has `getWeekInfo`: Friday and Saturday for Arabic here.
    const original = Object.getOwnPropertyDescriptor(Intl.Locale.prototype, "getWeekInfo");

    Object.defineProperty(Intl.Locale.prototype, "getWeekInfo", {
      configurable: true,
      value(this: Intl.Locale) {
        return { weekend: this.language === "ar" ? [5, 6] : [6, 7] };
      },
    });

    try {
      inOlder(["ar-eg"], () => {
        const factory = olderCore
          .with(olderBusinessDays)
          .locale("en-KI", [parentPack("ar-EG", "en-KI")]);

        expect(checked(factory.utc("2024-03-01")).isBusinessDay()).toBe(false);
      });
    } finally {
      if (original) Object.defineProperty(Intl.Locale.prototype, "getWeekInfo", original);
      else
        delete (<Intl.Locale & { getWeekInfo?: () => WeekInfo }>Intl.Locale.prototype).getWeekInfo;
    }
  });
});

/**
 * Runs `read` with fresh modules on an engine whose only week info is `weekInfo` (if given).
 */
const onOlderEngine = async (
  weekInfo: WeekInfo | undefined,
  read: (
    factory: (input: string) => { isBusinessDay(): boolean },
    warn: MockInstance<typeof console.warn>
  ) => void
) => {
  const proto = Intl.Locale.prototype;
  const saved = ["getWeekInfo", "weekInfo"].map(
    (name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const
  );
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    for (const [name] of saved) Reflect.deleteProperty(proto, name);
    if (weekInfo)
      Object.defineProperty(proto, "weekInfo", { configurable: true, get: () => weekInfo });
    vi.resetModules();
    const { yuga: fresh } = await import("@/index.js");
    const addon = await import("@/addons/business-days/index.js");

    read(valid(fresh.with(addon.businessDays)), warn);
  } finally {
    for (const [name, descriptor] of saved) {
      Reflect.deleteProperty(proto, name);
      if (descriptor) Object.defineProperty(proto, name, descriptor);
    }
    warn.mockRestore();
  }
};

// NOTE: Fresh modules (`vi.resetModules`) are Node only, a browser keeps the ones it loaded.
describe.runIf(isNode)("Engines without getWeekInfo", () => {
  it("should read the weekend of the older weekInfo getter", async () => {
    await onOlderEngine({ firstDay: 6, weekend: [5, 6] }, (factory, warn) => {
      expect(factory("2024-05-17T12:00").isBusinessDay()).toBe(false);
      expect(factory("2024-05-19T12:00").isBusinessDay()).toBe(true);
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it("should warn once and keep Saturday and Sunday with no week info", async () => {
    await onOlderEngine(undefined, (factory, warn) => {
      expect(factory("2024-05-18T12:00").isBusinessDay()).toBe(false);
      expect(factory("2024-05-17T12:00").isBusinessDay()).toBe(true);
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining("@formatjs/intl-locale")
      );
    });
  });
});

const apia = (value: string) => yuga.tz(`${value}T12:00`, "Pacific/Apia");

describe("Across a calendar day a time zone skipped (Apia had no 2011-12-30)", () => {
  const all = withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7], holidays: [] });

  it.each([
    ["2011-12-31", -1, "2011-12-29"],
    ["2012-01-01", -1, "2011-12-29"],
    ["2012-01-02", -1, "2011-12-29"],
    ["2011-12-29", 1, "2012-01-02"],
  ])("should move from %s by %i to a working day", (from, count, to) => {
    expect(checked(apia(from).businessAdd(count)).format("YYYY-MM-DD")).toBe(to);
  });

  it("should move back past it when every day is a working day", () => {
    expect(apia("2011-12-31").locale(all).previousBusinessDay().format("D")).toBe("29");
  });

  it("should move by weeks past it", () => {
    expect(apia("2011-12-23").businessAdd(1, "week").format("MM-DD")).toBe("01-06");
    expect(apia("2012-01-06").businessSubtract(1, "week").format("MM-DD")).toBe("12-23");
  });

  it.each([
    ["2011-12-23", 2, "2012-01-06"],
    ["2011-12-23", 3, "2012-01-13"],
    ["2012-01-06", -2, "2011-12-23"],
    ["2012-01-13", -3, "2011-12-23"],
  ])("should count the skipped week as a step, from %s by %i weeks", (from, count, to) => {
    expect(checked(apia(from).businessAdd(count, "week")).format("YYYY-MM-DD")).toBe(to);
  });

  it("should not count a holiday on the skipped day as a week", () => {
    const locale = withConfig({ holidays: ["2011-12-30"] });

    expect(apia("2011-12-23").locale(locale).businessAdd(2, "week").format("MM-DD")).toBe("01-13");
  });

  it.each(<const>["day", "week"])(
    "should stay on the day by %s when a clock change over midnight would move the date",
    (unit) => {
      // NOTE: Dhaka had no 23:30 on 2009-06-19, `add` lands at 00:30 on the 20th.
      const start = yuga.tz("2009-06-12T23:30", "Asia/Dhaka").locale(all);
      const count = unit === "day" ? 7 : 1;

      expect(start.businessAdd(count, unit).format("MM-DD HH:mm")).toBe("06-19 22:30");
    }
  );

  it("should list each working day of the month once", () => {
    const list = apia("2011-12-15").locale(all).monthBusinessDays();

    expect(list.map((value) => value.day)).toEqual([
      ...Array.from({ length: 29 }, (_, i) => i + 1),
      31,
    ]);
  });
});

const isWeekday = (date: Oracle.PlainDate) => date.dayOfWeek < 6;

const midnightZones: [string, number][] = [
  ["Asia/Dhaka", 2009],
  ["America/Sao_Paulo", 2017],
  ["Asia/Beirut", 2023],
  ["America/Havana", 2023],
  ["Africa/Cairo", 2023],
  ["Asia/Amman", 2021],
  ["America/Asuncion", 2023],
  ["Pacific/Apia", 2011],
];

/**
 * The calendar days of the clock changes of a zone's year.
 */
const changesOf = (zone: string, year: number): Oracle.PlainDate[] => {
  const changes: Oracle.PlainDate[] = [];
  let at: Oracle.ZonedDateTime | null = Oracle.ZonedDateTime.from(`${year}-01-01T00:00[${zone}]`);

  while ((at = at.getTimeZoneTransition("next")) && at.year === year)
    changes.push(at.toPlainDate());

  return changes;
};

describe("Across a clock change at midnight", () => {
  it.each([
    ["2009-06-20T23:30", -1, "2009-06-19T22:30:00+06:00"],
    ["2009-06-18T23:30", 1, "2009-06-19T22:30:00+06:00"],
  ])("moves %s by %i to the hour before the gap", (from, n, expected) => {
    const start = yuga.tz(from, "Asia/Dhaka");

    for (const moved of [
      checked(start.businessAdd(n)),
      checked(start.businessSubtract(-n)),
      n > 0 ? start.nextBusinessDay() : start.previousBusinessDay(),
    ])
      expect(moved.format()).toBe(expected);
  });

  it("keeps the wall clock after a week where it was skipped", () => {
    const start = yuga.tz("2009-06-12T23:30", "Asia/Dhaka");

    expect(start.businessAdd(1, "week").format()).toBe("2009-06-19T22:30:00+06:00");
    expect(start.businessAdd(2, "week").format()).toBe("2009-06-26T23:30:00+07:00");
  });

  it.each(midnightZones)("ends on the working day counted by date in %s, %i", (zone, year) => {
    const changes = changesOf(zone, year);
    const exists = (date: Oracle.PlainDate) =>
      date.toZonedDateTime({ timeZone: zone, plainTime: "12:00" }).toPlainDate().equals(date);
    const counted = (from: Oracle.PlainDate, n: number): Oracle.PlainDate => {
      let date = from;

      for (let left = Math.abs(n); left;) {
        date = date.add({ days: Math.sign(n) });

        if (isWeekday(date)) left--;
      }

      return exists(date) ? date : counted(from, n + Math.sign(n));
    };
    const wrong: string[] = [];

    expect(changes.length).toBeGreaterThan(0);

    for (const change of changes)
      for (const offset of [-7, -5, -3, -2, -1, 0, 1, 2, 3, 5, 7])
        for (const time of ["00:30", "23:30"]) {
          const start = yuga.tz(`${change.add({ days: offset }).toString()}T${time}`, zone);
          const from = Oracle.PlainDate.from(start.format("YYYY-MM-DD"));
          const plainTime = start.format("HH:mm");

          for (const n of [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]) {
            const date = counted(from, n);
            let expected = date.toPlainDateTime(plainTime).toZonedDateTime(zone);

            if (!expected.toPlainDate().equals(date))
              expected = date
                .toPlainDateTime(plainTime)
                .toZonedDateTime(zone, { disambiguation: "earlier" });

            const moved = checked(start.businessAdd(n)).format("YYYY-MM-DDTHH:mm");

            if (moved !== expected.toPlainDateTime().toString().slice(0, 16))
              wrong.push(`${start.format()} ${n}: ${moved}, not ${expected.toString()}`);
          }
        }

    expect(wrong).toEqual([]);
  });

  it.each(midnightZones)(
    "asks a holiday function about the day it tests in %s, %i",
    (zone, year) => {
      const wrong: string[] = [];

      for (const change of changesOf(zone, year))
        for (const around of [-2, -1, 0, 1]) {
          const date = change.add({ days: around });
          const holiday = date.toString();

          // NOTE: A function has no instance for a day the zone skipped.
          if (yuga.tz(`${holiday}T12:00`, zone).day !== date.day) continue;

          const list = withConfig({ holidays: [holiday] });
          const fn = withConfig({
            holidays: (i) => (<Formatted>i).format("YYYY-MM-DD") === holiday,
          });

          for (const offset of [-7, -3, -2, -1, 0, 1, 2, 3, 7])
            for (const time of ["00:30", "23:30"]) {
              const start = yuga.tz(`${change.add({ days: offset }).toString()}T${time}`, zone);
              const results = [list, fn].map((locale) => {
                const own = start.locale(locale);

                return [
                  ...[-5, -2, -1, 1, 2, 5].map((n) => checked(own.businessAdd(n)).format()),
                  own.businessAdd(1, "week").format(),
                  own.businessDiff(start.add(9, "day")),
                  own.businessDaysIntoMonth,
                  own.monthBusinessDays().map((each) => (<Formatted>each).format("DD")),
                ].join();
              });

              if (results[0] !== results[1])
                wrong.push(`${start.format()} ${holiday}: ${results.join(" != ")}`);
            }
        }

      expect(wrong).toEqual([]);
    }
  );

  it.each([
    ["2009-06-19", "2009-06-18T23:30", 1, "2009-06-22T23:30:00+07:00"],
    ["2009-06-20", "2009-06-18T23:30", 1, "2009-06-19T22:30:00+06:00"],
    ["2009-06-19", "2009-06-20T23:30", -1, "2009-06-18T23:30:00+06:00"],
  ])("with a holiday on %s moves %s by %i", (holiday, from, n, expected) => {
    for (const off of [
      [holiday],
      (i: Instance) => (<Formatted>i).format("YYYY-MM-DD") === holiday,
    ]) {
      const start = yuga.tz(from, "Asia/Dhaka").locale(withConfig({ holidays: off }));

      expect(checked(start.businessAdd(n)).format()).toBe(expected);
    }
  });
});

describe("business days with microseconds and nanoseconds", () => {
  const work = valid(base.with(businessDays));
  const friday = work.utc("2024-05-17T12:00:00.000000005Z");

  it("should count the times of day to the nanosecond", () => {
    const monday = work.utc("2024-05-20T12:00:00Z");

    expect(monday.businessDiff(friday, true)).toBeLessThan(1);
    expect(monday.businessDiff(friday)).toBe(1);
    expect(friday.businessDiff(friday.add(1, "ns"), true)).toBeLessThan(0);
    expect(friday.add(1, "ns").businessDiff(friday, true)).toBeGreaterThan(0);
  });

  it("should keep them when moving", () => {
    expect(friday.businessAdd(1).toISOString()).toBe("2024-05-20T12:00:00.000000005Z");
  });
});

describe("Months, quarters and years around a clock change at midnight", () => {
  it.each([
    [1, "month", "2009-06-19T22:30:00+06:00"],
    // NOTE: July 19 is a Sunday, it doesn't count.
    [2, "month", "2009-08-19T23:30:00+07:00"],
  ] as const)("adds %i %s to the date of 2009-05-19 in Dhaka", (n, unit, expected) => {
    const start = yuga.tz("2009-05-19T23:30", "Asia/Dhaka");

    expect(start.businessAdd(n, unit).format()).toBe(expected);
    expect(checked(start.businessSubtract(-n, unit)).format()).toBe(expected);
  });

  it.each(midnightZones)("ends on the date stepped to in %s, %i", (zone, year) => {
    const exists = (date: Oracle.PlainDate) =>
      date.toZonedDateTime({ timeZone: zone, plainTime: "12:00" }).toPlainDate().equals(date);
    const wrong: string[] = [];

    for (const change of changesOf(zone, year))
      for (const [unit, key, size] of [
        ["month", "months", 1],
        ["quarter", "months", 3],
        ["year", "years", 1],
      ] as const)
        for (const n of [-3, -2, -1, 1, 2, 3])
          for (const offset of [-1, 0, 1])
            for (const time of ["00:30", "23:30"]) {
              const from = change.add({ [key]: -n * size }).add({ days: offset });
              const start = yuga.tz(`${from.toString()}T${time}`, zone);
              let date = Oracle.PlainDate.from(start.format("YYYY-MM-DD"));

              for (let left = Math.abs(n); left;) {
                date = date.add({ [key]: Math.sign(n) * size });
                // NOTE: A day the zone skipped is the next one, as `add`.
                if (!exists(date)) date = date.add({ days: 1 });
                if (isWeekday(date)) left--;
              }

              const at = date.toPlainDateTime(start.format("HH:mm"));
              let expected = at.toZonedDateTime(zone);

              if (!expected.toPlainDate().equals(date))
                expected = at.toZonedDateTime(zone, { disambiguation: "earlier" });

              const moved = checked(start.businessAdd(n, unit)).format("YYYY-MM-DDTHH:mm");

              if (moved !== expected.toPlainDateTime().toString().slice(0, 16))
                wrong.push(`${start.format()} ${n} ${unit}: ${moved}, not ${expected.toString()}`);
            }

    expect(wrong).toEqual([]);
  });

  it("asks a holiday function at the wall clock of the instance", () => {
    const seen: string[] = [];
    const start = yuga.tz("2024-01-15T09:05", "Europe/London").locale(
      withConfig({
        holidays: (i) => (seen.push((<Formatted>i).format("HH:mm")), false),
      })
    );

    start.businessAdd(3, "month");

    expect(new Set(seen)).toEqual(new Set(["09:05"]));
  });

  it("moves from the last day of the range of dates", () => {
    const start = yuga.utc("+275760-09-12T00:00:00Z").add(1, "day");

    expect(start.businessAdd(-1, "month").toISOString()).toBe("+275760-08-13T00:00:00.000Z");
  });
});

describe("Steps by a calendar unit that end where they start", () => {
  it.each(["month", "quarter", "year"] as const)("keep the wall clock, 0 %s", (unit) => {
    const start = yuga.utc("2024-05-15T09:30");

    for (const n of [0, -0, 0.5]) {
      expect(checked(start.businessAdd(n, unit)).toISOString()).toBe("2024-05-15T09:30:00.000Z");
      expect(checked(start.businessSubtract(n, unit)).toISOString()).toBe(
        "2024-05-15T09:30:00.000Z"
      );
    }
  });

  it("reach the last instant of the range of dates", () => {
    const start = yuga
      .utc("+275760-08-13T00:00:00Z")
      .locale(withConfig({ workingDays: [1, 2, 3, 4, 5, 6, 7] }));

    expect(start.businessAdd(1, "month").toISOString()).toBe("+275760-09-13T00:00:00.000Z");
  });
});

describe("A holidays function at the end of the range of dates", () => {
  it("is not asked about an invalid instance", () => {
    const seen: boolean[] = [];
    const start = yuga.utc("+275760-06-13T23:00Z").locale(
      withConfig({
        workingDays: [1, 2, 3, 4, 5, 6, 7],
        holidays: (i) => (seen.push(i.isValid()), true),
      })
    );

    start.businessAdd(1, "month");

    expect(seen).not.toContain(false);
  });
});

describe("Reasons of business-days (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { businessDays: addon } = await import("@/addons/business-days/index.js");
    const { yuga: core } = await import("@/index.js");
    const factory = valid(core.with(addon));

    for (const [made, reason] of <const>[
      [factory().businessAdd(1e12), "out-of-range"],
      [factory("nope").businessAdd(1), "unreadable"],
    ])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});

const isWorking = (date: Oracle.PlainDate, off: string[]) =>
  date.dayOfWeek <= 5 && !off.includes(date.toString());

describe("business days of plain dates (#619)", () => {
  const factory = base.with(plain, businessDays);
  const systems = ["America/New_York", "UTC", "Pacific/Apia", "Pacific/Kiritimati"];
  test.prop([
    fc.integer({ min: 0, max: 3000 }),
    fc.integer({ min: -40, max: 40 }),
    fc.array(fc.integer({ min: -60, max: 90 }), { maxLength: 8 }),
    fc.constantFrom(...systems),
  ])("should count as a day at a time does, with plain holidays", (at, amount, offsets, system) => {
    // NOTE: A browser stays in its own zone, a page can't set it.
    if (isNode) useSystemZone(system);

    const start = Oracle.PlainDate.from("2008-01-01").add({ days: at });
    const off = offsets.map((offset) => start.add({ days: offset }).toString());
    const counted = factory.with([
      businessDays,
      { holidays: off.map((text) => factory.plainDate(text).or(null)!) },
    ]);
    const date = counted.plainDate(start.toString()).or(null)!;
    let expected = start;

    for (let left = Math.abs(amount); left;) {
      expected = expected.add({ days: Math.sign(amount) });
      if (isWorking(expected, off)) left -= 1;
    }

    expect(String(date.businessAdd(amount))).toBe(expected.toString());
    expect(String(date.businessSubtract(-amount))).toBe(expected.toString());
    expect(date.isBusinessDay()).toBe(isWorking(start, off));
    expect(date.isHoliday()).toBe(off.includes(start.toString()));
    // NOTE: As a date's, whose holidays these are too.
    const ordinary = counted.utc(start.toString()).or(null)!;
    const other = counted.plainDate(expected.toString()).or(null)!;

    expect(other.businessDiff(date)).toBe(
      counted.utc(expected.toString()).or(null)!.businessDiff(ordinary)
    );
    expect(date.businessDaysIntoMonth).toBe(ordinary.businessDaysIntoMonth);
    expect(date.monthBusinessDays().map(String)).toEqual(
      ordinary.monthBusinessDays().map((of) => of.toISOString().slice(0, 10))
    );
    expect(date.monthBusinessWeeks().map((row) => row.map(String))).toEqual(
      ordinary.monthBusinessWeeks().map((row) => row.map((of) => of.toISOString().slice(0, 10)))
    );
  });

  it("should keep the time of a date and time", () => {
    const friday = factory.plainDateTime("2024-05-03T15:30").or(null)!;

    expect(String(friday.nextBusinessDay())).toBe("2024-05-06T15:30:00");
    expect(String(friday.businessAdd(1))).toBe("2024-05-06T15:30:00");
    expect(String(friday.previousBusinessDay())).toBe("2024-05-02T15:30:00");
    expect(friday.businessDiff("2024-05-01T16:00", true)).toBeCloseTo(2 - 0.5 / 24, 5);
  });

  it("should be invalid or NaN for a time on a date, a date of yuga or bad input", () => {
    const friday = factory.plainDate("2024-05-03").or(null)!;

    expect(friday.businessAdd(1, <"day">"hour").isValid()).toBe(false);
    expect(friday.businessDiff(<never>factory("2024-05-01"))).toBeNaN();
    expect(friday.businessDiff("soon")).toBeNaN();
    expect(friday.businessAdd(NaN).isValid()).toBe(false);
    expect((<typeof friday>factory.plainDate("soon")).isBusinessDay()).toBe(false);
  });

  it("should read a plain date among the holidays of a locale, and give a function a date", () => {
    const holiday = factory.plainDate("2024-05-06").or(null)!;
    const own = factory.locale(withConfig({ holidays: [holiday] }));
    const seen: string[] = [];
    const rules = factory.with([
      businessDays,
      {
        holidays: (date) => {
          seen.push(date.toISOString().slice(0, 10));

          return date.day === 6;
        },
      },
    ]);

    expect(String(own.plainDate("2024-05-03").or(null)!.nextBusinessDay())).toBe("2024-05-07");
    expect(String(rules.plainDate("2024-05-03").or(null)!.nextBusinessDay())).toBe("2024-05-07");
    expect(seen).toContain("2024-05-06");
    // NOTE: A plain date among the holidays counts for a date too.
    expect(
      factory
        .with([businessDays, { holidays: [holiday] }])("2024-05-06")
        .or(null)!
        .isHoliday()
    ).toBe(true);
  });
});
