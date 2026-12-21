import { test } from "vitest";
import { yuga } from "yugajs";
import { dayOfYear } from "yugajs/addons/day-of-year";

yuga.extend(dayOfYear);

export const day: number = yuga().dayOfYear();
export const set: yuga.Yuga = yuga().dayOfYear(100);

test("addons/day-of-year types", () => {});
