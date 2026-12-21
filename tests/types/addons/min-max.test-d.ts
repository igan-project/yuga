import { test } from "vitest";
import { yuga } from "yugajs";
import { minMax } from "yugajs/addons/min-max";

const factory = yuga.with(minMax);

const a = factory("2024-01-01");
const b = factory("2024-06-01");
const parsables: yuga.Parsable[] = [a, "2024-03-01", new Date(), 0];

export const results: (yuga.Yuga | null)[] = [
  factory.min(a, b),
  factory.min([a, b]),
  factory.min(),
  factory.min(...parsables),
  factory.min(parsables),
  factory.max(a, b),
  factory.max([a, b]),
  factory.max(),
  factory.max(...parsables),
  factory.max(parsables),
  factory.median(a, b, "2024-03-01"),
  factory.median([a, b]),
  factory.median(),
  factory.median(...parsables),
  factory.median(parsables),
];

const earliest = factory.min(a, b);

export const day: yuga.Yuga | undefined = earliest?.add(1, "day");

test("addons/min-max types", () => {});
