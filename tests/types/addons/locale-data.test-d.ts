import { test } from "vitest";
import { yuga } from "yugajs";
import { localeData } from "yugajs/addons/locale-data";

yuga.plug(localeData);

const data: yuga.LocaleData = yuga.localeData();

export const names: string[][] = [
  yuga.months(),
  yuga.monthsShort(),
  yuga.weekdays(),
  yuga.weekdays(true),
  yuga.weekdaysShort(),
  yuga.weekdaysShort(true),
  yuga.weekdaysMin(),
  yuga.weekdaysMin(true),
];
export const fromData: string[][] = [
  data.months(),
  data.monthsShort(),
  data.weekdays(),
  data.weekdaysShort(),
  data.weekdaysMin(),
];
export const fromInstance: string[] = [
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

// the plugin installs the instance method too
export const instanceData: yuga.LocaleData = yuga().localeData();

export const updated: yuga.Locale | null = yuga.updateLocale("en", { months: ["Jan."] });

// the instance method alone
const extensionData: yuga.LocaleData = yuga().localeData();

export const extensionNames: string[][] = [
  extensionData.months(),
  extensionData.monthsShort(),
  extensionData.weekdays(),
  extensionData.weekdaysShort(),
  extensionData.weekdaysMin(),
];
export const extensionName: string[] = [
  extensionData.months(yuga()),
  extensionData.monthsShort(yuga()),
  extensionData.weekdays(yuga()),
  extensionData.weekdaysShort(yuga()),
  extensionData.weekdaysMin(yuga()),
  extensionData.meridiem(10, 20, true),
];
export const extensionFirst: number = extensionData.firstDayOfWeek();
export const extensionTemplate: string | null = extensionData.longDateFormat("LT");
export const extensionOrdinal: string | number = extensionData.ordinal(1, "D");

test("addons/locale-data types", () => {});
