import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { chronology } from "yugajs/addons/chronology";
import {
  customChronology,
  type CustomChronology,
  type CustomChronologyDate,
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
// NOTE: The addon has no config: calendars are registered with `define`, for every factory.
const factory = yuga.with(chronology).with(customChronology);
const reversed = yuga.with(customChronology);

export const defined: null = factory.define({ calendars: { "fiscal-445": calendar } });
export const definedOnRoot: null = yuga.define({ calendars: { "fiscal-445": calendar } });
export const fiscal: yuga.Yuga<"chronology" | "customChronology"> =
  factory("2024-08-12").chronology("fiscal-445");
export const installedFirst: yuga.Chronology = reversed("2024-08-12").chronology();
export const id: yuga.Chronology = "fiscal-445";
export const config: yuga.Yuga<"chronology" | "customChronology"> = factory("2024-08-12", {
  chronology: "fiscal-445",
});
// A factory is immutable: `chronology(id)` is a new factory with that default calendar.
export const defaultFiscal: yuga.Factory<"chronology" | "customChronology"> =
  factory.chronology("fiscal-445");
export const defaultId: yuga.Chronology = defaultFiscal.chronology();
export const fiscalDay: yuga.Yuga<"chronology" | "customChronology"> = defaultFiscal("2024-08-12");

// @ts-expect-error -- an id nobody registered (or merged) isn't a chronology.
factory("2024-08-12").chronology("fiscal-454");
// @ts-expect-error -- an id nobody registered isn't a chronology of the factory either.
factory.chronology("fiscal-454");
// @ts-expect-error -- the addon has no config any more, `define` registers the calendars.
yuga.with([customChronology, { calendars: { "fiscal-445": calendar } }]);
// @ts-expect-error -- a calendar needs the functions.
factory.define({ calendars: { x: { fieldsOf: calendar.fieldsOf } } });
// @ts-expect-error -- a calendar is a calendar.
factory.define({ calendars: { "fiscal-445": 1 } });
// @ts-expect-error -- `calendars` is a key of `Definitions`, others aren't.
factory.define({ calendar: { "fiscal-445": calendar } });

// @ts-expect-error -- the plain factory has no `chronology()`.
yuga("2024-08-12").chronology("fiscal-445");

test("addons/custom-chronology types", () => {});

test("addons/custom-chronology types, the instance has the diff addon's method it installs", () => {
  expectTypeOf(reversed().diff("2024-01-31")).toEqualTypeOf<number>();
});
