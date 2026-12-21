import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { chronology } from "yugajs/addons/chronology";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
  type CustomChronologyOptions,
} from "yugajs/addons/custom-chronology";

// NOTE: A registered id joins `yuga.Chronology`, through declaration merging.
declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "fiscal-445": true;
    }
  }
}

const calendar: CustomChronology = {
  fieldsOf: ({ year, month, day }) => ({ year, month, day, era: "fy", eraYear: year }),
  isoOf: (date) => date,
  addMonths: (date: CustomChronologyDate, months: number) => ({
    ...date,
    month: date.month + months,
  }),
  daysInMonth: () => 28,
  monthsInYear: () => 12,
  inLeapYear: () => false,
  names: () => ({ months: ["Period 1"], monthsShort: ["P1"], eras: { fy: "Fiscal Year" } }),
};
const options: CustomChronologyOptions = { calendars: { "fiscal-445": calendar } };

const factory = yuga.with(chronology).with([customChronology, options]);
const reversed = yuga.with([customChronology, options]);

export const fiscal: yuga.Yuga<"chronology" | "customChronology"> =
  factory("2024-08-12").chronology("fiscal-445");
export const installedFirst: yuga.Chronology = reversed("2024-08-12").chronology();
export const id: yuga.Chronology = "fiscal-445";
export const config: yuga.Yuga<"chronology" | "customChronology"> = factory("2024-08-12", {
  chronology: "fiscal-445",
});
export const global: string = factory.chronology("fiscal-445");

// @ts-expect-error -- an id nobody registered (or merged) isn't a chronology.
factory("2024-08-12").chronology("fiscal-454");
// @ts-expect-error -- the calendars are required.
yuga.with([customChronology, {}]);
// @ts-expect-error -- and so are the functions of a calendar.
yuga.with([customChronology, { calendars: { x: { fieldsOf: calendar.fieldsOf } } }]);

// Lowercase ids only, the way the runtime reads them.
export const lowercase: CustomChronologyOptions = {
  calendars: { "fiscal-445": calendar, x1: calendar },
};
// @ts-expect-error -- ids are lowercased at runtime, `Fiscal` is asked for as `fiscal`.
export const upper: CustomChronologyOptions = { calendars: { Fiscal: calendar } };
// @ts-expect-error -- `gregory` is the ISO base, refused at runtime.
export const gregory: CustomChronologyOptions = { calendars: { gregory: calendar } };
// @ts-expect-error -- `iso8601` is the ISO base, refused at runtime.
export const iso: CustomChronologyOptions = { calendars: { iso8601: calendar } };
// @ts-expect-error -- a calendar is a calendar.
export const notCalendar: CustomChronologyOptions = { calendars: { "fiscal-445": 1 } };

// @ts-expect-error -- the plain factory has no `chronology()`.
yuga("2024-08-12").chronology("fiscal-445");

test("addons/custom-chronology types", () => {});

test("addons/custom-chronology types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(reversed().diff).returns.toEqualTypeOf<number>();
});
