import { test } from "vitest";
import { yuga } from "yugajs";
import { localeData } from "yugajs/addons/locale-data";

const factory = yuga.with(localeData);

const data: yuga.LocaleData<"localeData"> = factory.localeData();

export const names: string[][] = [
  factory.months(),
  factory.monthsShort(),
  factory.weekdays(),
  factory.weekdays(true),
  factory.weekdaysShort(),
  factory.weekdaysShort(true),
  factory.weekdaysMin(),
  factory.weekdaysMin(true),
];
export const fromData: string[][] = [
  data.months(),
  data.monthsShort(),
  data.weekdays(),
  data.weekdaysShort(),
  data.weekdaysMin(),
];
export const fromInstance: string[] = [
  data.months(factory()),
  data.monthsShort(factory()),
  data.weekdays(factory()),
  data.weekdaysShort(factory()),
  data.weekdaysMin(factory()),
  data.meridiem(10, 20, true),
];
export const first: number = data.firstDayOfWeek();
export const template: string | null = data.longDateFormat("LT");
export const ordinal: string | number = data.ordinal(1, "D");

// the addon installs the instance method too
export const instanceData: yuga.LocaleData<"localeData"> = factory().localeData();

export const updated: yuga.Locale<"localeData"> | null = factory.updateLocale("en", {
  months: ["Jan."],
});

// the instance method, again
const extensionData: yuga.LocaleData<"localeData"> = factory().localeData();

export const extensionNames: string[][] = [
  extensionData.months(),
  extensionData.monthsShort(),
  extensionData.weekdays(),
  extensionData.weekdaysShort(),
  extensionData.weekdaysMin(),
];
export const extensionName: string[] = [
  extensionData.months(factory()),
  extensionData.monthsShort(factory()),
  extensionData.weekdays(factory()),
  extensionData.weekdaysShort(factory()),
  extensionData.weekdaysMin(factory()),
  extensionData.meridiem(10, 20, true),
];
export const extensionFirst: number = extensionData.firstDayOfWeek();
export const extensionTemplate: string | null = extensionData.longDateFormat("LT");
export const extensionOrdinal: string | number = extensionData.ordinal(1, "D");

export const chained: string[] = factory().add(1, "day").localeData().months();

// @ts-expect-error -- the plain factory has no `localeData()`.
yuga.localeData();
// @ts-expect-error -- nor the names.
yuga.months();
// @ts-expect-error -- nor `updateLocale`.
yuga.updateLocale("en", {});
// @ts-expect-error -- nor the instance method.
yuga().localeData();

test("addons/locale-data types", () => {});
