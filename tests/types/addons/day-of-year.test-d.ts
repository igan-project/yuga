import { test } from "vitest";
import { yuga } from "yugajs";
import { dayOfYear } from "yugajs/addons/day-of-year";

const factory = yuga.with(dayOfYear);

export const day: number = factory().dayOfYear();
export const set: yuga.Yuga = factory().dayOfYear(100);

test("addons/day-of-year types", () => {});
