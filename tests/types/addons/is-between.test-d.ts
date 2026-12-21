import { test } from "vitest";
import { yuga } from "yugajs";
import { isBetween } from "yugajs/addons/is-between";

const factory = yuga.with(isBetween);

export const between: boolean[] = [
  factory().isBetween("2024-01-01", new Date()),
  factory().isBetween(factory(), "2030-01-01", "month"),
  factory().isBetween("2024-01-01", "2030-01-01", "isoWeek", "[)"),
];

test("addons/is-between types", () => {});
