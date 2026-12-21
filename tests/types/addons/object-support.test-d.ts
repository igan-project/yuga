import { test } from "vitest";
import { yuga } from "yugajs";
import { objectSupport } from "yugajs/addons/object-support";

yuga.extend(objectSupport);

const values: yuga.UnitValues = { year: 2024, M: 4, date: 15, hours: 10 };
const object: yuga.ExpandableParsable["object"] = values;

export const days: yuga.Yuga[] = [
  yuga(object),
  yuga.utc({ year: 2024 }),
  yuga().set({ hour: 9, minute: 0 }),
  yuga().set("hour", 9),
  yuga().add({ days: 1, hours: 2 }),
  yuga().add(1, "day"),
  yuga().subtract({ weeks: 1 }),
];

test("addons/object-support types", () => {});
