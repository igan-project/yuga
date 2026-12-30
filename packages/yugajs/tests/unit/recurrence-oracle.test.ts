// cspell:ignore rrulestr WEEKNO SETPOS
import { yuga as core, type yuga as yugaType } from "@/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { fc, test } from "@fast-check/vitest";
import { rrulestr } from "rrule";
import { RRuleTemporal } from "rrule-temporal";
import { describe, expect, it } from "vitest";
import { read as asValid, valid as typedFactory } from "../shared/valid.js";

const yuga = typedFactory(core.with(recurrence));

// NOTE: Random rules against rrule-temporal (and rrule.js in UTC): every frequency and `BY*` part,
// `COUNT`, time zones with DST, negative indices, `BYSETPOS` and leap years. Only the combinations
// RFC 5545 allows (`BYWEEKNO` in yearly rules, `BYYEARDAY` neither in monthly, weekly nor daily ones,
// `BYMONTHDAY` not in weekly ones, nth weekdays in monthly and yearly ones): rrule-temporal reads the
// others its own way.
//
// NOTE: Rules faster than daily are in time zones without DST (UTC and Asia/Kolkata): yugajs counts
// their hours, minutes and seconds in wall-clock time, rrule-temporal in exact time, so the two differ
// on the days of a DST change (and all along in a time zone with a half-hour DST, Lord Howe).
//
// NOTE: `BYWEEKNO` is against rrule.js only: yugajs expands the days of the calendar year in those
// weeks (rrule.js's reading), rrule-temporal the weeks of the week-numbering year. Not the week 52 or
// 53, where rrule.js has a bug: the days of January in the last week of the year before (yugajs
// follows RFC 5545 and ISO 8601 there) take that year's number of weeks from the length of the
// current year and its first week, so 2010, a 52-week year, has 53 weeks to it when 2011 starts on
// a Saturday, and 2011-01-02 (a Sunday in week 52 of 2010) is not in `BYWEEKNO=52`. Nor the week -52
// or -53, the same bug the other way: the days of December in the first week of the next year count
// back from the current year's number of weeks, so 1996-12-30 (week 1 of 1997, a 52-week year) is in
// `BYWEEKNO=1` but not in `BYWEEKNO=-52`.

const weekdays = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const frequencies = ["YEARLY", "MONTHLY", "WEEKLY", "DAILY", "HOURLY", "MINUTELY", "SECONDLY"];
const zones = ["UTC", "America/New_York", "Europe/Paris", "Australia/Lord_Howe", "Asia/Kolkata"];

const list = <T>(item: fc.Arbitrary<T>, maxLength = 3) =>
  fc.option(fc.uniqueArray(item, { minLength: 1, maxLength }), { freq: 2 });
const signed = (max: number) =>
  fc.oneof(fc.integer({ min: 1, max }), fc.integer({ min: -max, max: -1 }));
const pad = (value: number) => String(value).padStart(2, "0");

/**
 * A random rule as iCalendar text (`DTSTART` and `RRULE`), its `COUNT` left to the caller.
 */
const ruleText = fc
  .record({
    freq: fc.integer({ min: 0, max: 6 }),
    interval: fc.oneof(fc.constant(1), fc.integer({ min: 1, max: 5 })),
    zone: fc.constantFrom(...zones),
    // NOTE: Half of the starts in the early hours DST changes happen in.
    start: fc.tuple(
      fc.integer({ min: 1995, max: 2030 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
      fc.oneof(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 23 })),
      fc.constantFrom(0, 15, 30, 59),
      fc.constantFrom(0, 30)
    ),
    byMonth: list(fc.integer({ min: 1, max: 12 })),
    byWeekNo: list(signed(53)),
    byYearDay: list(signed(366)),
    byMonthDay: list(signed(31)),
    byDay: list(
      fc.oneof(
        fc.constantFrom(...weekdays),
        fc.tuple(signed(5), fc.constantFrom(...weekdays)).map(([n, day]) => `${n}${day}`)
      )
    ),
    byHour: list(fc.integer({ min: 0, max: 23 })),
    byMinute: list(fc.constantFrom(0, 15, 30, 45, 59)),
    bySecond: list(fc.constantFrom(0, 30)),
    bySetPos: list(signed(5), 2),
    weekStart: fc.constantFrom("MO", "SU", "WE"),
  })
  .map((rule) => {
    const { freq } = rule;
    const zone = freq > 3 && rule.zone !== "UTC" ? "Asia/Kolkata" : rule.zone;
    const [y, M, D, h, m, s] = rule.start;
    const time = `${y}${pad(M)}${pad(D)}T${pad(h)}${pad(m)}${pad(s)}`;
    const byWeekNo = freq ? null : rule.byWeekNo;
    const byDay =
      rule.byDay &&
      [...new Set(freq > 1 || byWeekNo ? rule.byDay.map((day) => day.slice(-2)) : rule.byDay)].join(
        ","
      );
    const parts: [string, (typeof rule)[keyof typeof rule] | false | null][] = [
      ["INTERVAL", rule.interval > 1 && rule.interval],
      ["BYMONTH", rule.byMonth],
      ["BYWEEKNO", byWeekNo],
      ["BYYEARDAY", freq && freq < 4 ? null : rule.byYearDay],
      ["BYMONTHDAY", freq === 2 ? null : rule.byMonthDay],
      ["BYDAY", byDay],
      ["BYHOUR", rule.byHour],
      ["BYMINUTE", rule.byMinute],
      ["BYSECOND", rule.bySecond],
      ["BYSETPOS", rule.bySetPos],
      ["WKST", rule.weekStart !== "MO" && rule.weekStart],
    ];

    return {
      freq,
      zone,
      start: zone === "UTC" ? `DTSTART:${time}Z` : `DTSTART;TZID=${zone}:${time}`,
      rule: `FREQ=${frequencies[freq]}${parts
        .filter(([, value]) => value)
        .map(([name, value]) => `;${name}=${String(value)}`)
        .join("")}`,
    };
  });

const caps = { maximumIterations: 2000 };
// NOTE: The same cap in rrule-temporal's name.
const theirCaps = { maxIterations: 2000 };

const toTemporal = (date: yugaType.Yuga) => date.toTemporal();

/**
 * Whether a date is the nth weekday of its month (from the start or the end) one of the `BYDAY`
 * parts of a rule has.
 */
const holdsOrdinal = (
  rule: string,
  { day, dayOfWeek, daysInMonth }: { day: number; dayOfWeek: number; daysInMonth: number }
) => {
  const weekday = weekdays[dayOfWeek - 1]!;
  const ordinals = [Math.ceil(day / 7), -(Math.floor((daysInMonth - day) / 7) + 1)];

  return ordinals.some((ordinal) =>
    new RegExp(`BYDAY=([^;]*,)?${ordinal}${weekday}(,|;|$)`).test(rule)
  );
};

/**
 * An occurrence a DST gap may have moved: within the gap's length after a spring forward. RFC 5545
 * reads a time in the gap with the offset before it (`BYHOUR=2` is 03:00 on the day Paris skips
 * 02:00), yugajs does too, rrule-temporal skips the occurrence. A time just after the gap is caught
 * as well, which only skips a few more rules.
 */
const nearGap = (occurrences: string[], zone: string): boolean =>
  occurrences.some((iso) => {
    if (iso === "null") return false;

    const zoned = Temporal.Instant.from(iso).toZonedDateTimeISO(zone);
    // NOTE: A nanosecond on, as an occurrence moved to the end of a gap is the transition itself.
    const transition = zoned.add({ nanoseconds: 1 }).getTimeZoneTransition("previous");

    if (!transition) return false;

    const gap =
      transition.offsetNanoseconds - transition.subtract({ nanoseconds: 1 }).offsetNanoseconds;

    return gap > 0 && zoned.epochNanoseconds - transition.epochNanoseconds < BigInt(gap);
  });

/**
 * Whether a rule with `BYSETPOS` has a time in a DST gap among the ones its positions pick from,
 * between `from` and `to` and a period on either side. yugajs moves the time out of the gap and
 * counts it, rrule-temporal skips it, so their positions can pick other times even where none they
 * pick is near the gap (`BYDAY=SU,MO;BYHOUR=2;BYSETPOS=-2` in Paris, the Monday before
 * 1996-03-31).
 */
const candidatesNearGap = (
  text: string,
  freq: number,
  zone: string,
  from: number,
  to: number
): boolean => {
  if (!text.includes("BYSETPOS")) return false;

  const period = [366, 31, 7, 1, 1 / 24, 1 / 1440, 1 / 86_400][freq]! * 864e5;
  const all = yuga.recurrence(text.replace(/;(?:BYSETPOS|COUNT)=[^;\n]*/g, "")).with(caps);

  return nearGap(
    ours(() => asValid(all).between(new Date(from - period), new Date(to + period), true)),
    zone
  );
};

/**
 * Our occurrences as ISO strings. A safety cap ends them early, it doesn't throw.
 */
const ours = (read: () => (yugaType.Yuga | null)[]): string[] =>
  read().map((date) => (date ? date.toISOString() : "null"));

/**
 * Rrule-temporal's occurrences as ISO strings, `undefined` when it throws (a cap).
 */
const theirs = (read: () => ({ epochMilliseconds: number } | null)[]): string[] | undefined => {
  try {
    return read().map((date) => (date ? new Date(date.epochMilliseconds).toISOString() : "null"));
  } catch {
    return undefined;
  }
};

describe("Against rrule-temporal", () => {
  test.prop([ruleText, fc.integer({ min: 1, max: 20 })], {
    numRuns: 200,
    // NOTE: 02:00 on the day Paris springs forward (1996-03-31), the first of the day's two hours.
    examples: [
      [
        {
          freq: 1,
          zone: "Europe/Paris",
          start: "DTSTART;TZID=Europe/Paris:19950101T000000",
          rule: "FREQ=MONTHLY;BYMONTHDAY=-1;BYHOUR=2,4;BYSETPOS=1",
        },
        15,
      ],
    ],
  })(
    "all() with a COUNT, and its toString read back",
    ({ freq, zone, start, rule }, count) => {
      if (rule.includes("BYWEEKNO")) return;

      const text = `${start}\nRRULE:${rule};COUNT=${count}`;
      const recurrenceRule = yuga.recurrence(text).with(caps);
      const actual = ours(() => asValid(recurrenceRule).all());

      // NOTE: Fewer than `count` is a rule a cap stopped (one that never matches), where
      // rrule-temporal can find it has nothing. Its scan of those can take minutes, it isn't asked.
      if (actual.length < count) return;

      const expected = theirs(() => new RRuleTemporal({ rruleString: text, ...theirCaps }).all());

      // NOTE: A time in a gap yugajs counts and rrule-temporal skips shifts a `BYSETPOS` pick, even
      // when no occurrence is near the gap (`BYDAY=MO,SU;BYSETPOS=-2` in Paris, 1995-03-20).
      if (
        expected &&
        !nearGap(actual, zone) &&
        !candidatesNearGap(
          `${start}\nRRULE:${rule}`,
          freq,
          zone,
          Date.parse(actual[0]!),
          Date.parse(actual.at(-1)!)
        )
      ) {
        expect(actual).toEqual(expected);
      }
      expect(ours(() => yuga.recurrence(recurrenceRule.toString()).all())).toEqual(actual);
    },
    60_000
  );

  test.prop([ruleText, fc.boolean()], { numRuns: 100 })(
    "between, next and previous far from the start of a rule without an end",
    ({ freq, zone, start, rule }, inclusive) => {
      if (rule.includes("BYWEEKNO")) return;

      const text = `${start}\nRRULE:${rule}`;
      const first = ours(() => asValid(yuga.recurrence(text).with(caps)).all(3));

      if (first.length < 3) return;

      const span = (freq > 3 ? 3 : 900) * 864e5;
      const from = new Date(Date.parse(first.at(-1)!) + span / 3);
      const to = new Date(Date.parse(first.at(-1)!) + span);
      const ourRule = yuga.recurrence(text).with(caps);
      const actual = ours(() => [
        ...asValid(ourRule).between(from, to, inclusive),
        asValid(ourRule).next(from),
        asValid(ourRule).previous(to),
      ]);
      const theirRule = new RRuleTemporal({ rruleString: text, ...theirCaps });
      const expected = theirs(() => [
        ...theirRule.between(from, to, inclusive),
        theirRule.next(from),
        theirRule.previous(to),
      ]);

      if (expected && !nearGap(actual, zone) && !candidatesNearGap(text, freq, zone, +from, +to)) {
        expect(actual).toEqual(expected);
      }
    },
    60_000
  );

  test.prop(
    [
      ruleText,
      fc.uniqueArray(fc.integer({ min: 0, max: 400 }), { maxLength: 4 }),
      fc.uniqueArray(fc.integer({ min: 0, max: 30 }), { maxLength: 4 }),
      fc.boolean(),
    ],
    {
      numRuns: 150,
      // NOTE: 02:00 on the day Paris springs forward (1996-03-31), a Sunday and the end of March.
      examples: [
        [
          {
            freq: 0,
            zone: "Europe/Paris",
            start: "DTSTART;TZID=Europe/Paris:19950101T000000",
            rule: "FREQ=YEARLY;BYMONTHDAY=-1;BYDAY=SU,MO;BYHOUR=2,4",
          },
          [],
          [],
          false,
        ],
        // NOTE: A start on a Saturday that isn't the last one of its year.
        [
          {
            freq: 0,
            zone: "UTC",
            start: "DTSTART:20140426T000000Z",
            rule: "FREQ=YEARLY;BYDAY=-1SA",
          },
          [],
          [],
          true,
        ],
      ],
    }
  )(
    "RDATE, EXDATE and includeStart",
    ({ freq, zone, start, rule }, added, excluded, includeStart) => {
      if (freq > 3 || rule.includes("BYWEEKNO")) return;

      const base = yuga.recurrence(`${start}\nRRULE:${rule};COUNT=12`).with(caps);
      const occurrences = ours(() => asValid(base).all());

      if (occurrences.length < 12) return;

      const origin = asValid(base).options.start;
      // NOTE: Added dates days after the start (at its time), excluded ones among the occurrences.
      const dates = added.map((days) => asValid(origin.add(days, "day")));
      const exclude = excluded.map((at) => yuga(occurrences[at % occurrences.length]));
      const recurrenceRule = asValid(asValid(base).with({ dates, exclude, includeStart }));
      const text = recurrenceRule.toString();

      const expected = theirs(() =>
        new RRuleTemporal({
          rruleString: `${start}\nRRULE:${rule};COUNT=12`,
          rDate: dates.map(toTemporal),
          exDate: exclude.map(toTemporal),
          includeDtstart: includeStart,
          ...theirCaps,
        }).all()
      );

      // NOTE: `undefined` is a rule rrule-temporal's cap stopped (a sparse daily one, where yugajs
      // counts the days that match).
      const actual = ours(() => recurrenceRule.all());

      const [first, last] = [occurrences[0]!, occurrences.at(-1)!].map(Date.parse);

      if (
        expected &&
        // NOTE: rrule-temporal's `includeDtstart` leaves out a start in a yearly rule with an nth
        // weekday (`BYDAY=-1SA`, no `BYMONTH`) that holds that ordinal within its own month: it
        // reads the ordinal within the start's month instead of the year. yugajs includes it, as
        // `includeStart` says (the start is an occurrence even when it doesn't match the rule).
        !(
          includeStart &&
          freq === 0 &&
          !rule.includes("BYMONTH=") &&
          first !== origin.valueOf() &&
          holdsOrdinal(rule, toTemporal(origin))
        ) &&
        // NOTE: The rule's own occurrences too: an excluded one in a gap is not among the actual
        // ones, and rrule-temporal skips it (and counts the next) all the same.
        !nearGap([...actual, ...occurrences], zone) &&
        !candidatesNearGap(`${start}\nRRULE:${rule}`, freq, zone, first!, last!)
      ) {
        expect(actual).toEqual(expected);
      }

      if (!includeStart) expect(ours(() => yuga.recurrence(text).all())).toEqual(actual);
    },
    60_000
  );
});

describe("Against rrule.js", () => {
  // NOTE: In UTC, without `BYSETPOS` (rrule.js cuts the first week of a weekly rule at its start),
  // without `BYWEEKNO` alone (rrule.js expands every day of the weeks, yugajs the start's weekday,
  // the same as rrule-temporal) and without weekdays along with nth weekdays (rrule.js needs a day
  // to be both). Daily rules and slower: rrule.js scans a sparse faster rule one period at a time,
  // for minutes.
  test.prop([ruleText, fc.integer({ min: 1, max: 20 })], { numRuns: 200 })(
    "all() with a COUNT",
    ({ freq, start, rule }, count) => {
      if (freq > 3) return;

      const utc = start.replace(/;TZID=[^:]+:(.*)$/, ":$1Z");
      // NOTE: Sorted lists, rrule.js expands times in the order given.
      const sorted = rule.replace(/;BYSETPOS=[^;]*/g, "").replace(
        /(BY(?:HOUR|MINUTE|SECOND))=([^;]*)/g,
        (_, name: string, values: string) =>
          `${name}=${values
            .split(",")
            .map(Number)
            .toSorted((a, b) => a - b)
            .join(",")}`
      );
      const text = `${utc}\nRRULE:${sorted};COUNT=${count}`;
      const byDay = /BYDAY=([^;]*)/.exec(text)?.[1]?.split(",") ?? [];

      if (byDay.some((day) => day.length > 2) && byDay.some((day) => day.length === 2)) return;
      if (text.includes("BYWEEKNO") && !byDay.length) return;
      // NOTE: rrule.js's weeks at the ends of a year are wrong, see the notes on `BYWEEKNO`.
      if (/BYWEEKNO=(?:[^;]*,)?-?5[23](?:,|;|$)/.test(text)) return;

      const actual = ours(() => asValid(yuga.recurrence(text).with(caps)).all());

      // NOTE: Fewer than `count` is a rule a cap stopped, rrule.js can scan it for minutes.
      if (actual.length === count) {
        expect(actual).toEqual(
          rrulestr(text)
            .all()
            .map((date) => date.toISOString())
        );
      }
    },
    60_000
  );
});

describe("contains by day against rrule-temporal's occursOn", () => {
  const rules = [
    [
      "America/New_York",
      "DTSTART;TZID=America/New_York:20240301T003000\nRRULE:FREQ=DAILY;INTERVAL=2;BYHOUR=0,23;BYMINUTE=30",
    ],
    [
      "America/New_York",
      "DTSTART;TZID=America/New_York:20231105T233000\nRRULE:FREQ=WEEKLY;BYDAY=SU,WE",
    ],
    [
      "Pacific/Chatham",
      "DTSTART;TZID=Pacific/Chatham:20240101T090000\nRRULE:FREQ=MONTHLY;BYMONTHDAY=-1,15",
    ],
    [
      "Asia/Kolkata",
      "DTSTART;TZID=Asia/Kolkata:20240101T233000\nRRULE:FREQ=DAILY;INTERVAL=3;COUNT=30",
    ],
    ["UTC", "DTSTART:20240101T000000Z\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29"],
  ] as const;

  it.each(rules)("should agree in %s on every day of 2024 (rule %#)", (zone, text) => {
    const mine = yuga.recurrence(text);
    const oracle = new RRuleTemporal({ rruleString: text });
    const different: string[] = [];
    let day = Temporal.PlainDate.from("2024-01-01");

    for (let n = 0; n < 366; n++, day = day.add({ days: 1 })) {
      // NOTE: Noon of the day in the rule's zone.
      const noon = yuga.tz(`${day.toString()} 12:00`, zone);

      if (mine.contains(noon, "day") !== oracle.occursOn(day)) different.push(day.toString());
    }

    expect(different).toEqual([]);
  });
});
