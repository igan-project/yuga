// NOTE: `calendar()` of a plain value, code of the `calendar` addon that only runs with the `plain`
// addon too: `calendar`'s module sets the variable and only `plain`'s reads it, so an app without
// `plain` drops it (see `plain-interval.ts`).
import type { yuga } from "yugajs";
import type { CalendarFormat } from "../addons/calendar/index.js";

/**
 * A plain value, as `calendar` needs it: its kind and the instance behind it.
 */
export interface PlainCalendarValue {
  readonly $plain: "date" | "date-time";
  readonly $u: yuga.Yuga;
}

type Formats = Partial<Record<string, CalendarFormat>>;

type Write = (
  factory: yuga.Factory,
  value: PlainCalendarValue,
  today: PlainCalendarValue,
  reference: yuga.Yuga,
  formats: Formats | undefined
) => string;

let write: Write | undefined;

export const setPlainCalendar = (of: Write): void => {
  write = of;
};

export const getPlainCalendar = (): Write | undefined => write;
