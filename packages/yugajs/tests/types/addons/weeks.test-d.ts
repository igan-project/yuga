import { test } from "vitest";
import { yuga } from "yugajs";
import { get } from "yugajs/addons/get";
import { inputs } from "yugajs/addons/inputs";
import { setters } from "yugajs/addons/setters";
import { weeks } from "yugajs/addons/weeks";

const factory = yuga.with(weeks);

const day = factory();

export const values: number[] = [
  day.localeDayOfWeek - 1,
  day.dayOfWeek,
  day.weekOfYear,
  day.weekOfYear,
  day.yearOfWeek,
  day.localeWeekYear,
];
export const set: yuga.Yuga[] = [
  day.set("localeDayOfWeek", 1),
  day.set("dayOfWeek", 1),
  day.set("weekOfYear", 2),
  day.set("weekOfYear", 1),
];
export const inYear: number = day.weeksInYear;
export const validInYear = (instance: typeof day): 52 | 53 | null =>
  instance.isValid() ? instance.weeksInYear : null;
export const formatted: string = day.format("w ww W WW");

export const chained: number = day.add(1, "day").weekOfYear;
export const sameFactory: number = factory().add(1, "day").localeWeekYear;

// @ts-expect-error -- the weeks addon is not installed on the plain factory.
String(yuga().localeDayOfWeek);
// @ts-expect-error -- nor `week`.
void yuga().weekOfYear;
// @ts-expect-error -- nor `isoWeeksInYear`.
void yuga().weeksInYear;

test("addons/weeks types", () => {});

// The week is a unit of `get` and `set` with the weeks addon only.
const plain = yuga.with(get, setters);
const withWeeks = yuga.with(get, setters, weeks);

export const units: number[] = [
  plain().get("quarter"),
  plain().get("dayOfWeek") % 7,
  withWeeks().get("week"),
  withWeeks().get("isoWeek"),
  withWeeks().get("Weeks"),
  withWeeks().get("w"),
  // The UPPER case spellings (read in any case at runtime), gated the same.
  withWeeks().get("W"),
  withWeeks().get("WEEK"),
  withWeeks().get("ISOWEEKS"),
];
export const setUnits: yuga.Yuga<"get" | "setters" | "weeks">[] = [
  withWeeks().set("week", 3),
  withWeeks().set("isoWeeks", 3),
];

// @ts-expect-error -- the week is a unit of the weeks addon.
plain().get("week");
// @ts-expect-error -- nor `isoWeek`.
plain().get("isoWeek");
// @ts-expect-error -- nor `w`.
plain().get("w");
// @ts-expect-error -- nor `WEEKS`.
plain().get("WEEKS");
// @ts-expect-error -- nor in `set`.
plain().set("week", 1);
// @ts-expect-error -- nor `isoWeek` in `set`.
plain().set("isoWeek", 1);
// @ts-expect-error -- core's factory has no `get`.
yuga().get("week");

// Core still adds, subtracts and bounds weeks.
plain().add(1, "week").subtract(1, "isoWeek");

// A combined factory has the week when either side has weeks.
const left = yuga.with(get, setters);
const right = yuga.with(weeks);

export const combinedLeft: number = left.with(right)().get("week");
export const combinedRight: number = right.with(left)().get("isoWeek");
export const combinedVariadic: number = yuga.with(get, setters).with(weeks, get)().get("week");
export const combinedSet: yuga.Yuga<"get" | "setters" | "weeks"> = left
  .with(right)()
  .set("week", 1);

// @ts-expect-error -- two factories without weeks stay without it.
left.with(yuga.with(get))().get("week");

// The object forms: `set` and the parsed object take the week with weeks only, `add` and
// `subtract` always (core adds weeks).
const objects = yuga.with(inputs);
const objectsWithWeeks = yuga.with(inputs, weeks);

export const objectForms: yuga.Yuga<"inputs" | "setters">[] = [
  objects().set({ hour: 1, minute: 2 }),
  objects().add({ weeks: 1, days: 1 }),
  objects().subtract({ week: 1, isoWeek: 1 }),
  objects({ year: 2024, month: 4 }).or(objects()),
];
export const objectFormsWithWeeks: yuga.Yuga<"inputs" | "setters" | "weeks">[] = [
  objectsWithWeeks().set({ week: 3 }),
  objectsWithWeeks().set({ isoWeeks: 3, day: 1 }),
];

// @ts-expect-error -- the week is a key of the weeks addon.
objects().set({ week: 3 });
// @ts-expect-error -- nor `isoWeek`.
objects().set({ isoWeek: 3 });
// @ts-expect-error -- a parsed object ignores it, with or without the addon.
objects({ week: 3 });
// @ts-expect-error -- a parsed object ignores it.
objectsWithWeeks({ week: 3 });
// @ts-expect-error -- nor the upper case `W`.
plain().get("W");
// @ts-expect-error -- nor `WEEKS`.
plain().get("WEEKS");
// @ts-expect-error -- nor `ISOWEEK`.
plain().get("ISOWEEK");
