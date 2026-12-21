import { test } from "vitest";
import { yuga } from "yugajs";
import { isBetween } from "yugajs/addons/is-between";

yuga.extend(isBetween);

export const between: boolean[] = [
  yuga().isBetween("2024-01-01", new Date()),
  yuga().isBetween(yuga(), "2030-01-01", "month"),
  yuga().isBetween("2024-01-01", "2030-01-01", "isoWeek", "[)"),
];

test("addons/is-between types", () => {});
