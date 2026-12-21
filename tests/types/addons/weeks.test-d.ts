import { test } from "vitest";
import { yuga } from "yugajs";
import { weeks } from "yugajs/addons/weeks";
import { weekYear } from "yugajs/helpers";

yuga.extend(weeks);

const day = yuga();

export const values: number[] = [
  day.weekday(),
  day.isoWeekday(),
  day.isoWeek(),
  day.isoWeekYear(),
  day.weekYear(),
];
export const set: yuga.Yuga[] = [day.weekday(1), day.isoWeekday(1), day.isoWeek(1)];
export const inYear: 52 | 53 = day.isoWeeksInYear();
export const year: number = weekYear(day, 1, 4);
export const formatted: string = day.format("w ww W WW");

test("addons/weeks types", () => {});
