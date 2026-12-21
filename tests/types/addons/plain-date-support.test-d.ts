import { test } from "vitest";
import { yuga } from "yugajs";
import { plainDateSupport } from "yugajs/addons/plain-date-support";

yuga.extend(plainDateSupport);

const date: yuga.ExpandableParsable["plainDate"] = Temporal.PlainDate.from("2024-05-15");
const dateTime: yuga.ExpandableParsable["plainDateTime"] =
  Temporal.PlainDateTime.from("2024-05-15T10:20");

export const days: yuga.Yuga[] = [yuga(date), yuga(dateTime), yuga.tz(date, "Asia/Tokyo")];

test("addons/plain-date-support types", () => {});
