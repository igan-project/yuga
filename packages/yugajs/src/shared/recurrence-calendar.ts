import type { yuga as yugaType } from "yugajs";
import type { Calendar, Keep } from "../addons/recurrence/calendar.js";

// NOTE: The non-Gregorian calendars of a rule are code of the `chronology` addon that only runs when a
// factory has the `recurrence` addon too. As `plain-interval.ts`: `chronology`'s module sets the
// variable and never reads it, only `recurrence`'s reads it, so a bundler drops the code from an app
// without `recurrence`, and `recurrence` refers to nothing of it in an app without `chronology`.
export type RecurrenceCalendar = (
  name: string,
  Yuga: yugaType.YugaClass,
  keep: Keep
) => Calendar | undefined;

let calendarsOf: RecurrenceCalendar | undefined;

export const setRecurrenceCalendar = (of: RecurrenceCalendar): void => {
  calendarsOf = of;
};

export const getRecurrenceCalendar = (): RecurrenceCalendar | undefined => calendarsOf;
