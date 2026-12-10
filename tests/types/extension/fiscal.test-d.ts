import { test } from "vitest";
import { yuga } from "yugajs";
import { fiscal } from "yugajs/extension/fiscal";

yuga.extend(fiscal);
yuga.extend(fiscal, { startMonth: 3, yearNamedBy: "start" });

const day = yuga();

export const values: (number | yuga.Yuga)[] = [
  day.fiscalYear(),
  day.fiscalQuarter(),
  day.fiscalYear(2025),
  day.fiscalQuarter(1),
  day.startOf("fiscalYear"),
  day.endOf("fiscalQuarters"),
  day.add(2, "fiscalQuarter"),
  day.subtract(1, "fiscalYears"),
  day.diff("2024-01-01", "fiscalYear", true),
  day.diff(undefined, "fiscalQuarter"),
  day.startOf("month"),
  day.add(1, "year"),
];

export const quarter: number | null = day.fquarter(4).nextYear;
export const text: string = day.fquarter().toString();

yuga.locale("x", {
  name: "x",
  months: [],
  weekdays: [],
  ordinal: (n) => String(n),
  fiscalStartMonth: 9,
});

// @ts-expect-error -- the year and quarter have no setter by a string.
day.fiscalYear("2025");
// @ts-expect-error -- not a unit.
day.startOf("fiscalMonth");
// @ts-expect-error -- not an option.
yuga.extend(fiscal, { yearNamedBy: "middle" });
// @ts-expect-error -- not an option.
yuga.extend(fiscal, { startMonth: "April" });

test("extension/fiscal types", () => {});
