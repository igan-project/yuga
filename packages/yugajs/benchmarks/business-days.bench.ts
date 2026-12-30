import moment from "moment-business-days";
import { describe, test } from "vitest";
import { businessDays } from "yugajs/addons/business-days";
import { compare, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

const { yuga: base } = libraries;

// NOTE: yugajs's `business-days` extension against `moment-business-days`, which steps a day at a
// time (a thousand days is a thousand `add`s and `isBusinessDay`s). yugajs counts whole weeks and
// the holidays in the range with a binary search. The same ten holidays a year in both.
const holidays = Array.from({ length: 30 }, (_, at) =>
  new Date(Date.UTC(2024 + Math.floor(at / 10), at % 10, 10 + (at % 7))).toISOString().slice(0, 10)
);

const yuga = valid(base.with([businessDays, { workingDays: [1, 2, 3, 4, 5], holidays }]));
moment.updateLocale("en", { holidays, holidayFormat: "YYYY-MM-DD" });

// NOTE: The second argument, a signed result, isn't in its types.
const diff = <(this: moment.Moment, that: moment.Moment, relative: boolean) => number>(
  moment.fn.businessDiff
);

describe("Business days", () => {
  const start = yuga.utc("2024-05-15T10:20:30");
  const end = yuga.utc("2034-05-15T10:20:30");
  const momentStart = moment.utc("2024-05-15T10:20:30");
  const momentEnd = moment.utc("2034-05-15T10:20:30");

  test(
    "businessAdd(1000)",
    compare({
      yugajs: () => start.businessAdd(1000),
      moment: () => momentStart.clone().businessAdd(1000),
    })
  );

  test(
    "businessDiff over ten years",
    compare({
      yugajs: () => end.businessDiff(start),
      moment: () => diff.call(momentEnd, momentStart, true),
    })
  );

  test(
    "isBusinessDay",
    compare({
      yugajs: () => start.isBusinessDay(),
      moment: () => momentStart.isBusinessDay(),
    })
  );
});
