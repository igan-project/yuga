import { test } from "vitest";
import { yuga } from "yugajs";
import { isLeapYear } from "yugajs/addons/is-leap-year";

yuga.extend(isLeapYear);

export const leap: boolean = yuga().isLeapYear();

test("addons/is-leap-year types", () => {});
