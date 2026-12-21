import { test } from "vitest";
import { yuga } from "yugajs";
import { shift } from "yugajs/addons/shift";

yuga.with(shift);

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

// Literal ranges: `month` is 1 to 31 (`yuga.DayOfMonth`) and `week` a `yuga.Weekday`, 0 to 6. A wide
// `number` passes, only a literal out of range is a type error.
const wide: number = Math.random();
export const ranged: yuga.Yuga[] = [
  yuga.shifted("2024-08-12", { month: 1, week: 0 }),
  yuga.shifted("2024-08-12", { month: 31, week: 6 }),
  yuga.shifted("2024-08-12", { month: wide, week: wide }),
  yuga.shifted("2024-08-12", { year: "08-01", month: wide }, { utc: true }),
];
export const wideShifts: yuga.Shifts = { month: 32, week: 7 };
export const dayOfMonth: yuga.DayOfMonth = 31;
export const weekday: yuga.Weekday = 6;
// @ts-expect-error -- a month starts on the 1st to the 31st.
yuga.shifted("2024-08-12", { month: 0 });
// @ts-expect-error -- a month starts on the 1st to the 31st.
yuga.shifted("2024-08-12", { month: 32 });
// @ts-expect-error -- a week starts on 0 (Sunday) to 6.
yuga.shifted("2024-08-12", { week: 7 });
// @ts-expect-error -- a week starts on 0 (Sunday) to 6.
yuga.shifted("2024-08-12", { week: -1 }, { utc: true });
// @ts-expect-error -- 32 is not a day of the month.
export const notDay: yuga.DayOfMonth = 32;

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

test("addons/shift types", () => {});
