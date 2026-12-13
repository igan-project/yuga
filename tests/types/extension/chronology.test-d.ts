import { test } from "vitest";
import { yuga } from "yugajs";
import { chronology } from "yugajs/extension/chronology";

yuga.extend(chronology);

const day = yuga("2024-05-15");

export const id: yuga.Chronology = day.chronology();
export const persian: yuga.Yuga = day.chronology("persian");
export const other: yuga.Yuga = day.chronology("islamic-umalqura").add(1, "month");
export const alias: yuga.Yuga = day.chronology("islamicc");
export const code: string = day.monthCode();
export const global: string = yuga.chronology("persian");
export const current: string = yuga.chronology();
export const options: yuga.Yuga = yuga("2024-05-15", { chronology: "hebrew", zone: "UTC" });
export const era: string = persian.format("N NNNN yyyy");

// @ts-expect-error -- a calendar is a string.
day.chronology(1);
// @ts-expect-error -- an unknown calendar (ignored at runtime).
day.chronology("jalali");
// @ts-expect-error -- any string isn't a calendar.
day.chronology(String(1));
// @ts-expect-error -- the config's too.
yuga("2024-05-15", { chronology: "jalali" });
// @ts-expect-error -- and the global one's.
yuga.chronology("jalali");
// @ts-expect-error -- removed, `chronology`.
day.withCalendar("persian");
// @ts-expect-error -- removed, `chronology()`.
day.calendarId();
// @ts-expect-error -- removed, the config's `chronology`.
yuga("2024-05-15", { calendar: "persian" });

// NOTE: A calendar of an extension's, through declaration merging.
declare module "yugajs" {
  export namespace yuga {
    export interface Chronologies {
      "test-lunar": true;
    }
  }
}

export const merged: yuga.Yuga = day.chronology("test-lunar");
// NOTE: The locale keeps its name, the language only.
export const language: string = day.locale("he-u-ca-hebrew").locale();

test("extension/chronology types", () => {});
