// cspell:ignore rrulestr
import { rrulestr } from "rrule";
import { RRuleTemporal } from "rrule-temporal";
// NOTE: The source, not the package path: the types of `dist` would declare the plugin twice. It
// imports `yugajs` (the built bundle here), the same instance as `libraries`.
import { recurrence } from "../src/plugin/recurrence/index.js";
import { describe, test } from "vitest";
import { compare, libraries } from "./libraries.js";

const { yuga } = libraries;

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
      "rrule-temporal": () => new RRuleTemporal({ rruleString: `${zoned}${rules.weekly}` }),
      rrule: () => rrulestr(`${utc}${rules.weekly}`),
    })
  );

  for (const [name, rule] of Object.entries(rules)) {
    const ours = yuga.recurrence(`${zoned}${rule}`);
    const theirs = new RRuleTemporal({ rruleString: `${zoned}${rule}` });
    const rruleJs = rrulestr(`${utc}${rule}`);

    test(
      `the first 100 occurrences, ${name}`,
      compare({
        yugajs: () => ours.all(100),
        "rrule-temporal": () => theirs.all((_, index) => index < 100),
        rrule: () => rruleJs.all((_, index) => index < 100),
      })
    );
  }

  const ours = yuga.recurrence(`${zoned}${rules.weekly}`);
  const theirs = new RRuleTemporal({ rruleString: `${zoned}${rules.weekly}` });
  const rruleJs = rrulestr(`${utc}${rules.weekly}`);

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
