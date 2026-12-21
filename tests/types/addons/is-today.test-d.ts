import { test } from "vitest";
import { yuga } from "yugajs";
import { isToday } from "yugajs/addons/is-today";

const factory = yuga.with(isToday);

export const days: boolean[] = [
  factory().isToday(),
  factory().isTomorrow(),
  factory().isYesterday(),
];

test("addons/is-today types", () => {});
