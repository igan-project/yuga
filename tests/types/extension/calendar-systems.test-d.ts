import { test } from "vitest";
import { yuga } from "yugajs";
import { calendarSystems } from "yugajs/extension/calendar-systems";

yuga.extend(calendarSystems);

const day = yuga("2024-05-15");

export const id: string = day.calendarId();
export const persian: yuga.Yuga = day.withCalendar("persian");
export const other: yuga.Yuga = day.withCalendar("islamic-umalqura").add(1, "month");
export const custom: yuga.Yuga = day.withCalendar(`${"he"}brew`);
export const code: string = day.monthCode();
export const global: string = yuga.calendar("persian");
export const current: string = yuga.calendar();
export const options: yuga.Yuga = yuga("2024-05-15", { calendar: "hebrew", zone: "UTC" });
export const era: string = persian.format("N NNNN yyyy");

// @ts-expect-error -- a calendar is a string.
day.withCalendar(1);

test("extension/calendar-systems types", () => {});
