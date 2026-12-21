import { test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";

const factory = yuga.with(isLeapYear);

export const leap: boolean = factory().isLeapYear();

test("addons/is-leap-year types", () => {});
