import { test } from "vitest";
import { yuga } from "yugajs";
import { pluralGetSet } from "yugajs/addons/plural-get-set";

yuga.extend(pluralGetSet);

const day = yuga();

export const values: number[] = [
  day.milliseconds(),
  day.seconds(),
  day.minutes(),
  day.hours(),
  day.days(),
  day.weeks(),
  day.isoWeeks(),
  day.months(),
  day.quarters(),
  day.years(),
  day.dates(),
];
export const set: yuga.Yuga[] = [
  day.milliseconds(1),
  day.seconds(1),
  day.minutes(1),
  day.hours(1),
  day.days(1),
  day.weeks(1),
  day.isoWeeks(1),
  day.months(1),
  day.quarters(1),
  day.years(1),
  day.dates(1),
];

test("addons/plural-get-set types", () => {});
