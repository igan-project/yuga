import { test } from "vitest";
import { yuga } from "yugajs";
import { minMax } from "yugajs/addons/min-max";

yuga.plug(minMax);

const a = yuga("2024-01-01");
const b = yuga("2024-06-01");
const parsables: yuga.Parsable[] = [a, "2024-03-01", new Date(), 0];

export const results: (yuga.Yuga | null)[] = [
  yuga.min(a, b),
  yuga.min([a, b]),
  yuga.min(),
  yuga.min(...parsables),
  yuga.min(parsables),
  yuga.max(a, b),
  yuga.max([a, b]),
  yuga.max(),
  yuga.max(...parsables),
  yuga.max(parsables),
  yuga.median(a, b, "2024-03-01"),
  yuga.median([a, b]),
  yuga.median(),
  yuga.median(...parsables),
  yuga.median(parsables),
];

const earliest = yuga.min(a, b);

export const day: yuga.Yuga | undefined = earliest?.add(1, "day");

test("addons/min-max types", () => {});
