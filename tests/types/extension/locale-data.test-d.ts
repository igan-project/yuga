import { test } from "vitest";
import { yuga } from "yugajs";
import { localeDataExtension } from "yugajs/extension/locale-data";

yuga.extend(localeDataExtension);

const data: yuga.LocaleData = yuga().localeData();

export const names: string[][] = [
  data.months(),
  data.monthsShort(),
  data.weekdays(),
  data.weekdaysShort(),
  data.weekdaysMin(),
];
export const name: string[] = [
  data.months(yuga()),
  data.monthsShort(yuga()),
  data.weekdays(yuga()),
  data.weekdaysShort(yuga()),
  data.weekdaysMin(yuga()),
  data.meridiem(10, 20, true),
];
export const first: number = data.firstDayOfWeek();
export const template: string | null = data.longDateFormat("LT");
export const ordinal: string | number = data.ordinal(1, "D");

test("extension/locale-data types", () => {});
