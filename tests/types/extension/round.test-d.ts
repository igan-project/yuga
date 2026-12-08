import { test } from "vitest";
import { yuga } from "yugajs";
import { round } from "yugajs/extension/round";

yuga.extend(round);

const day = yuga();

export const rounded: yuga.Yuga[] = [
  day.round("hour"),
  day.round("Minutes"),
  day.round("date"),
  day.round("month"),
  day.round(15, "minute"),
  day.round(15, "m", "ceil"),
  day.round(1, "day", "round"),
  day.floor("week"),
  day.floor(6, "hours"),
  day.ceil("s"),
  day.ceil(30, "second"),
];

// @ts-expect-error -- not a unit.
day.round("fortnight");
// @ts-expect-error -- `isoWeek` has no `add`, round doesn't take it.
day.round("isoWeek");
// @ts-expect-error -- the directions of moment-round, not Temporal's other rounding modes.
day.round(15, "minute", "halfEven");
// @ts-expect-error -- the increment comes before the unit.
day.round("minute", 15);
// @ts-expect-error -- `floor` and `ceil` have their direction.
day.floor(15, "minute", "ceil");
// @ts-expect-error -- a unit is needed.
day.ceil();

test("extension/round types", () => {});
