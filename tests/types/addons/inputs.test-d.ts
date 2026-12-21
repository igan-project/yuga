import { test } from "vitest";
import { yuga } from "yugajs";
import { inputs } from "yugajs/addons/inputs";

const factory = yuga.with(inputs);

const array: yuga.ExpandableParsable["array"] = [2024, 4, 15];
const bigInt: yuga.ExpandableParsable["bigInt"] = 1715768400000n;
const values: yuga.UnitValues = { year: 2024, M: 4, date: 15, hours: 10 };
const object: yuga.ExpandableParsable["object"] = values;
const date: yuga.ExpandableParsable["plainDate"] = Temporal.PlainDate.from("2024-05-15");
const dateTime: yuga.ExpandableParsable["plainDateTime"] =
  Temporal.PlainDateTime.from("2024-05-15T10:20");

export const days: yuga.Yuga[] = [
  factory([2024, 4, 15, 10, 20]),
  factory.utc(array),
  factory(bigInt),
  factory.unix(1715768400n),
  factory(object),
  factory.utc({ year: 2024 }),
  factory().set({ hour: 9, minute: 0 }),
  factory().set("hour", 9),
  factory().add({ days: 1, hours: 2 }),
  factory().add(1, "day"),
  factory().subtract({ weeks: 1 }),
  factory(date),
  factory(dateTime),
  factory.tz(date, "Asia/Tokyo"),
];
export const epoch: number = factory.$.fromWall([2024, 4, 15, 0, 0, 0, 0], "Asia/Tokyo");

test("addons/inputs types", () => {});
