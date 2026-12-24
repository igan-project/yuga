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
const locale: yuga.Locale<"calendar" | "format" | "locales"> = {
  ...factory.en,
  name: "en-calendar",
  calendar: formats,
};

factory.define({ locales: { "en-calendar": locale } });

export const text: string[] = [
  factory().calendar(),
  factory().calendar("2024-05-15", formats),
  factory().calendar(undefined, { sameDay: "[Now]" }),
];
export const withLocale: string = factory().locale("en-calendar").calendar();
// @ts-expect-error -- `calendar` is a locale field only with the addon.
export const plainLocale: yuga.Locale = { ...factory.en, name: "en-calendar", calendar: formats };
// @ts-expect-error -- the plain factory has no `calendar()`.
yuga().calendar();
export { locale };

test("addons/calendar types", () => {});
