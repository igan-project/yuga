// cspell:ignore rrulestr
import { rrulestr } from "rrule";
import { RRuleTemporal } from "rrule-temporal";
import { recurrence } from "yugajs/plugin/recurrence";
import { describe, test } from "vitest";
import { compare, libraries } from "./libraries.js";

const { yuga } = libraries;
// NOTE: Bound once, an import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const TemporalRule = RRuleTemporal;
const ruleFromString = rrulestr;

yuga.plug(recurrence);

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
  test(
    "parse a rule",
    compare({
      yugajs: () => yuga.recurrence(`${zoned}${rules.weekly}`),
      "rrule-temporal": () => new TemporalRule({ rruleString: `${zoned}${rules.weekly}` }),
      rrule: () => ruleFromString(`${utc}${rules.weekly}`),
    })
  );

  // NOTE: A fresh rule with `COUNT` each time: rrule-temporal caches `all()` on a rule with an end, and
  // its `all(iterator)` (the way to stop a rule without one) is a slow path, about 9 times `between`.
  for (const [name, rule] of Object.entries(rules)) {
    test(
      `the first 100 occurrences of a new rule, ${name}`,
      compare({
        yugajs: () => yuga.recurrence(`${zoned}${rule};COUNT=100`).all(),
        "rrule-temporal": () =>
          new TemporalRule({ rruleString: `${zoned}${rule};COUNT=100` }).all(),
        rrule: () => ruleFromString(`${utc}${rule};COUNT=100`).all(),
      })
    );
  }

  const ours = yuga.recurrence(`${zoned}${rules.weekly}`);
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
