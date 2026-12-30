// cspell:ignore rrulestr
import { rrulestr } from "rrule";
import { RRuleTemporal } from "rrule-temporal";
import { recurrence } from "yugajs/addons/recurrence";
import { recurrenceConflicts } from "yugajs/addons/recurrence-conflicts";
import { afterAll, describe, test } from "vitest";
import { read } from "../tests/shared/valid.js";
import { compare, libraries } from "./libraries.js";

const { yuga: base } = libraries;
// NOTE: Bound once, an import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const TemporalRule = RRuleTemporal;
const ruleFromString = rrulestr;

const yuga = base.with(recurrence, recurrenceConflicts);

// NOTE: rrule.js has no time zones, its rules are in UTC. rrule-temporal and yugajs expand in New York.
const zoned = "DTSTART;TZID=America/New_York:20240101T090000\nRRULE:";
const utc = "DTSTART:20240101T090000Z\nRRULE:";
const rules = {
  daily: "FREQ=DAILY",
  weekly: "FREQ=WEEKLY;BYDAY=MO,WE,FR",
  monthly: "FREQ=MONTHLY;BYDAY=-1FR",
};
const far = [new Date("2124-01-01T00:00:00Z"), new Date("2125-01-01T00:00:00Z")] as const;

describe("Recurrence", () => {
  // NOTE: rrule.js isn't here: it has no time zones and reads a start in UTC, so it doesn't resolve the
  // `TZID` that yugajs and rrule-temporal do (it parses less).
  test(
    "parse a rule",
    compare({
      yugajs: () => read(yuga.recurrence(`${zoned}${rules.weekly}`)),
      "rrule-temporal": () => new TemporalRule({ rruleString: `${zoned}${rules.weekly}` }),
    })
  );

  // NOTE: A fresh rule with `COUNT` each time: rrule-temporal caches `all()` on a rule with an end, and
  // its `all(iterator)` (the way to stop a rule without one) is a slow path, about 9 times `between`.
  for (const [name, rule] of Object.entries(rules)) {
    test(
      `the first 100 occurrences of a new rule, ${name}`,
      compare({
        yugajs: () => read(yuga.recurrence(`${zoned}${rule};COUNT=100`)).all(),
        "rrule-temporal": () =>
          new TemporalRule({ rruleString: `${zoned}${rule};COUNT=100` }).all(),
        rrule: () => ruleFromString(`${utc}${rule};COUNT=100`).all(),
      })
    );
  }

  const ours = read(yuga.recurrence(`${zoned}${rules.weekly}`));
  const theirs = new TemporalRule({ rruleString: `${zoned}${rules.weekly}` });
  const rruleJs = ruleFromString(`${utc}${rules.weekly}`);

  test(
    "between, a year 100 years after the start",
    compare({
      yugajs: () => ours.between(...far),
      "rrule-temporal": () => theirs.between(...far),
      rrule: () => rruleJs.between(...far),
    })
  );

  test(
    "next, 100 years after the start",
    compare({
      yugajs: () => ours.next(far[0]),
      "rrule-temporal": () => theirs.next(far[0]),
      rrule: () => rruleJs.after(far[0]),
    })
  );
});

// NOTE: `conflicts` calculates the pairs of simple rules and generates the rest. Each pair is timed
// both ways (`$x.force` is the hook of the tests that makes it generate): calculated, the time is
// about the same whatever the distance or the `COUNT`.
describe("Recurrence conflicts", () => {
  const hooks = (<typeof yuga.recurrence & { $x: { force: boolean } }>yuga.recurrence).$x;
  const utcLine = "DTSTART:20240101T000000Z\nRRULE:";
  const pairs: Record<string, [string, string]> = {
    "hourly against daily, 100 years": [
      `${utcLine}FREQ=HOURLY;BYMINUTE=30;UNTIL=21240101T000000Z`,
      "DTSTART:20240101T091500Z\nRRULE:FREQ=DAILY;UNTIL=21240101T000000Z",
    ],
    "daily against weekly, no end": [
      "DTSTART:20240101T090000Z\nRRULE:FREQ=DAILY;INTERVAL=2",
      "DTSTART:20240102T100000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO",
    ],
    "hourly with COUNT=100000 against daily": [
      `${utcLine}FREQ=HOURLY;COUNT=100000`,
      "DTSTART:20240101T123000Z\nRRULE:FREQ=DAILY;COUNT=100000",
    ],
    "2nd Monday of each month against Saturdays, no end": [
      "DTSTART:20240108T090000Z\nRRULE:FREQ=MONTHLY;BYDAY=2MO",
      "DTSTART:20240106T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=SA;INTERVAL=3",
    ],
    "hourly on Mondays and Tuesdays at 07:00 and 08:00, no end, against February 29 at 09:00 (never meeting)":
      [
        `${utcLine}FREQ=HOURLY;BYDAY=MO,TU;BYHOUR=7,8`,
        "DTSTART:20240229T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29",
      ],
    "endless minutely in Paris against New York, never meeting at the hour": [
      "DTSTART;TZID=Europe/Paris:20240101T000000\nRRULE:FREQ=MINUTELY;INTERVAL=60;BYMINUTE=0",
      "DTSTART;TZID=America/New_York:20240101T000030\nRRULE:FREQ=HOURLY;INTERVAL=2",
    ],
    "last weekday of every 7th month (BYSETPOS) against a monthly rule, no end": [
      `${utcLine}FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;INTERVAL=7`,
      "DTSTART:20240102T000000Z\nRRULE:FREQ=MONTHLY;BYDAY=2TU;INTERVAL=5",
    ],
    "secondly with minute and second filters in Chatham against minutely, to 2030": [
      "DTSTART;TZID=Pacific/Chatham:20241027T154500\nRRULE:FREQ=SECONDLY;BYMINUTE=15,45;BYSECOND=30;UNTIL=20300101T000000Z",
      "DTSTART;TZID=Pacific/Chatham:20240908T084500\nRRULE:FREQ=MINUTELY;UNTIL=20300101T000000Z",
    ],
    "every 12th day in Kolkata against secondly at :30 in New York, to 2030": [
      "DTSTART;TZID=Asia/Kolkata:20241231T151500\nRRULE:FREQ=DAILY;INTERVAL=12;UNTIL=20300101T000000Z",
      "DTSTART;TZID=America/New_York:20241006T131500\nRRULE:FREQ=SECONDLY;BYSECOND=30;UNTIL=20300101T000000Z",
    ],
    "daily in Paris two hours apart, no end": [
      "DTSTART;TZID=Europe/Paris:20240418T090000\nRRULE:FREQ=DAILY\nDURATION:PT1H",
      "DTSTART;TZID=Europe/Paris:20240418T110000\nRRULE:FREQ=DAILY\nDURATION:PT1H",
    ],
    "daily in Paris and New York, 100 years": [
      "DTSTART;TZID=Europe/Paris:20240101T090000\nRRULE:FREQ=DAILY;UNTIL=21240101T000000Z",
      "DTSTART;TZID=America/New_York:20240101T090000\nRRULE:FREQ=DAILY;UNTIL=21240101T000000Z",
    ],
  };

  // NOTE: The generated runs leave `force` on.
  afterAll(() => {
    hooks.force = false;
  });

  // NOTE: Generated, this pair takes about 200 ms a call (4 times that on CI's machines), so 64
  // samples passed the 60 s limit of a test.
  const slow = new Set(["every 12th day in Kolkata against secondly at :30 in New York, to 2030"]);

  for (const [name, [a, b]] of Object.entries(pairs)) {
    const first = read(yuga.recurrence(a));
    const second = read(yuga.recurrence(b));

    test(
      `conflicts, ${name}`,
      compare(
        {
          calculated: () => {
            hooks.force = false;

            return first.conflicts(second);
          },
          generated: () => {
            hooks.force = true;

            return first.conflicts(second);
          },
        },
        undefined,
        undefined,
        slow.has(name) ? 16 : undefined
      )
    );
  }
});

// NOTE: The batch forms: 50 rules, each of a few shapes at a few times of the day (and zones). Pairs on
// other times of the day are decided without a search, in both forms; the sweep only skips visiting them. The single form in a loop
// is the same answer, pair by pair.
describe("Recurrence conflicts of a list", () => {
  const zones = ["UTC", "Asia/Kolkata", "Asia/Kathmandu", "Europe/Paris"];
  const shapes = [
    "FREQ=DAILY",
    "FREQ=WEEKLY;BYDAY=MO,WE,FR",
    "FREQ=MONTHLY;BYDAY=2TU",
    "FREQ=DAILY;INTERVAL=3;UNTIL=20301231T000000Z",
  ];
  const list = Array.from({ length: 50 }, (_, at) => {
    const zone = zones[at % zones.length]!;
    const hour = String(6 + ((at * 7) % 14)).padStart(2, "0");
    const minute = at % 3 ? "00" : "30";

    return read(
      yuga.recurrence(
        `DTSTART;TZID=${zone}:2024010${1 + (at % 7)}T${hour}${minute}00\nRRULE:${shapes[at % shapes.length]!}\nDURATION:PT${1 + (at % 3)}H`
      )
    );
  });
  const pairwise = () => {
    const found = [];

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const result = list[i]!.conflicts(list[j]!);

        if (result.conflict || !result.decided) found.push({ a: list[i], b: list[j], ...result });
      }
    }

    return found;
  };

  test(
    "conflicts of 50 rules, every pair",
    compare({
      static: () => yuga.recurrence.conflicts(list),
      "single form in a loop": pairwise,
    })
  );

  test(
    "conflicts of a rule against 50 rules",
    compare({
      array: () => list[0]!.conflicts(list),
      "single form in a loop": () => list.map((other) => list[0]!.conflicts(other)),
    })
  );
});
