import { test } from "vitest";
import { yuga } from "yugajs";
import { calendar, type CalendarFormat, type CalendarFormats } from "yugajs/addons/calendar";

const factory = yuga.with(calendar);

const format: CalendarFormat = (now) => (now.isValid() ? "[Today]" : "L");
const formats: CalendarFormats = {
  sameDay: "[Today at] h:mm A",
  nextDay: "[Tomorrow at] h:mm A",
  nextWeek: "dddd [at] h:mm A",
  lastDay: format,
  lastWeek: "[Last] dddd",
  sameElse: "DD/MM/YYYY",
};
const locale: yuga.Locale = { ...yuga.en, name: "en-calendar", calendar: formats };

export const text: string[] = [
  factory().calendar(),
  factory().calendar("2024-05-15", formats),
  factory().calendar(undefined, { sameDay: "[Now]" }),
];
export { locale };

test("addons/calendar types", () => {});
