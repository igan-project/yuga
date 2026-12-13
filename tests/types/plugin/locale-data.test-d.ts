import { test } from "vitest";
import { yuga } from "yugajs";
import { localeData } from "yugajs/plugin/locale-data";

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

test("plugin/locale-data types", () => {});
