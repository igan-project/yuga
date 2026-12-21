import { test } from "vitest";
import { yuga } from "yugajs";
import { weeks } from "yugajs/addons/weeks";
import { weekYear } from "yugajs/helpers";

const factory = yuga.with(weeks);

const day = factory();

export const values: number[] = [
  day.weekday(),
  day.isoWeekday(),
  day.week(),
  day.isoWeek(),
  day.isoWeekYear(),
  day.weekYear(),
];
export const set: yuga.Yuga[] = [day.weekday(1), day.isoWeekday(1), day.week(2), day.isoWeek(1)];
export const inYear: 52 | 53 = day.isoWeeksInYear();
export const year: number = weekYear(day, 1, 4);
export const formatted: string = day.format("w ww W WW");

export const chained: number = day.add(1, "day").isoWeek();
export const sameFactory: number = factory("2024-05-15").weekday(1).isoWeekYear();

// @ts-expect-error -- the weeks addon is not installed on the plain factory.
yuga().weekday();
// @ts-expect-error -- nor `week`.
yuga().week();
// @ts-expect-error -- nor `isoWeeksInYear`.
yuga().isoWeeksInYear();

test("addons/weeks types", () => {});
