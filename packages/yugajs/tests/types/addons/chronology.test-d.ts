import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
// NOTE: The built declarations of `chronology` import neither `format` nor `locales`, so their members
// are typed only when the program has them.
import "yugajs/addons/format";
import { chronology } from "yugajs/addons/chronology";

const factory = yuga.with(chronology);

const day = factory("2024-05-15");

export const id: string | null = day.calendarId;
export const persian: yuga.Yuga<"chronology" | "locales" | "format"> = day.chronology("persian");
export const other: yuga.Yuga<"chronology" | "locales" | "format"> = day
  .chronology("islamic-umalqura")
  .add(1, "month");
export const alias: yuga.Yuga<"chronology" | "locales" | "format"> = day.chronology("islamicc");
export const code: string | null = day.monthCode;
// A factory is immutable: `chronology(id)` is a new factory with that default calendar.
export const persianFactory: yuga.Factory<"chronology" | "locales" | "format"> =
  factory.chronology("persian");
export const persianDay: yuga.Yuga<"chronology" | "locales" | "format"> =
  persianFactory("2024-05-15");
export const current: yuga.Chronology = factory.chronology();
export const options: yuga.Yuga<"chronology" | "locales" | "format"> = factory("2024-05-15", {
  chronology: "hebrew",
  zone: "UTC",
});
export const era: string = persian.format("N NNNN yyyy");

// @ts-expect-error -- a calendar is a string.
day.chronology(1);
// @ts-expect-error -- an unknown calendar (ignored at runtime).
day.chronology("jalali");
// @ts-expect-error -- no engine's Temporal reads it, it is the ISO calendar at runtime.
day.chronology("islamic");
// @ts-expect-error -- no engine's Temporal reads it, it is the ISO calendar at runtime.
day.chronology("islamic-rgsa");
// The calendars they read are ids.
day.chronology("islamic-civil");
day.chronology("islamic-tbla");
// @ts-expect-error -- any string isn't a calendar.
day.chronology(String(1));
// @ts-expect-error -- the config's too.
factory("2024-05-15", { chronology: "jalali" });
// @ts-expect-error -- and the global one's.
factory.chronology("jalali");
// @ts-expect-error -- removed, `chronology`.
day.withCalendar("persian");
// @ts-expect-error -- removed, `chronology()`.
day.calendarId();
// @ts-expect-error -- removed, the config's `chronology`.
factory("2024-05-15", { calendar: "persian" });

// NOTE: A calendar of an addon's, through declaration merging.
declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "test-lunar": true;
    }
  }
}

export const merged: yuga.Yuga<"chronology" | "locales" | "format"> = day.chronology("test-lunar");
// NOTE: The locale keeps its name, the language only.
export const language: string | null = day.locale("he-u-ca-hebrew").localeName;

export const chained: string | null = day
  .add(1, "day")
  .chronology("persian")
  .add(1, "day").calendarId;

// @ts-expect-error -- the plain factory has no `chronology()`.
yuga("2024-05-15").chronology("persian");
// @ts-expect-error -- nor `monthCode()`.
void yuga("2024-05-15").monthCode;
// @ts-expect-error -- nor the global `chronology()`.
yuga.chronology();
// @ts-expect-error -- `chronology` is an option only with the addon.
yuga("2024-05-15", { chronology: "hebrew" });

test("addons/chronology types", () => {});

test("addons/chronology types, a locale tag is typed with the locales addon it installs", () => {
  expectTypeOf(factory().locale("fr")).toEqualTypeOf<typeof day>();
});
