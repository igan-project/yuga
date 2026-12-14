import { test } from "vitest";
import { yuga } from "yugajs";
import { shift } from "yugajs/plugin/shift";

yuga.plug(shift);

export const results: yuga.Yuga[] = [
  yuga.shifted(),
  yuga.shifted("2024-08-12"),
  yuga.shifted("2024-08-12", {}),
  yuga.shifted("2024-08-12", { year: "08-01" }),
  yuga.shifted("2024-08-12", { year: "08-01", month: 11, day: "06:00", week: 1 }),
  yuga.shifted(new Date(), { year: "04-06" }, { zone: "Europe/London", locale: "en-gb" }),
  yuga.shifted(yuga(), { year: "10-01" }, { utc: true }),
  yuga.shifted("2024-08-12", { year: "08-01" }).unshift(),
];

// NOTE: A shifted instance has the API of every instance.
export const values: (number | string)[] = [
  yuga.shifted("2024-08-12", { year: "08-01" }).year(),
  yuga.shifted("2024-08-12", { year: "08-01" }).quarter(),
  yuga.shifted("2024-08-12", { year: "08-01" }).week(),
  yuga.shifted("2024-08-12", { year: "08-01" }).format("YYYY [Q]Q"),
];

export const shifts: yuga.Shifts = { year: "08-01", month: 11, day: "06:00", week: 1 };

const value = yuga.shifted("2024-08-12", shifts);

if (value.isValid()) {
  // NOTE: Valid narrows the methods that are `null` when invalid, and `unshift` keeps it.
  const json: string = value.toJSON();
  const real: yuga.Yuga.Valid = value.unshift();
  const date: Temporal.PlainDate = real.toPlainDate();

  void [json, date];
}

// @ts-expect-error -- the year is "MM-DD" text.
yuga.shifted("2024-08-12", { year: 801 });
// @ts-expect-error -- the month is the day it starts on, a number.
yuga.shifted("2024-08-12", { month: "11" });
// @ts-expect-error -- the day is the time it starts at, text.
yuga.shifted("2024-08-12", { day: 6 });
// @ts-expect-error -- not a shift.
yuga.shifted("2024-08-12", { quarter: 1 });
// @ts-expect-error -- the shifts come second.
yuga.shifted("2024-08-12", "08-01");

test("plugin/shift types", () => {});
