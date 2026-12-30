import { expectTypeOf, test } from "vitest";
import { yuga } from "yugajs";
import { businessDays, type BusinessDaysConfig } from "yugajs/addons/business-days";

const factory = yuga.with(businessDays);
yuga.with([businessDays, { workingDays: [0, 1, 2, 3, 4] }]);
yuga.with([businessDays, { holidays: ["2024-12-25", new Date(), yuga(), 0] }]);
yuga.with([businessDays, { holidays: (instance) => instance.month - 1 === 11 }]);
// @ts-expect-error -- `weekend` isn't a key of the config.
yuga.with([businessDays, { weekend: [6, 7] }]);

const day = factory();
const config: BusinessDaysConfig = { workingDays: [1, 2], holidays: [] };
const locale: yuga.Locale<"businessDays" | "bounds"> = {
  name: "x",
  months: [],
  weekdays: [],
  ordinal: String,
  businessDays: config,
};

factory.define({ locales: { x: locale } });

type Instance = yuga.Yuga<"businessDays" | "bounds">;

export const business: (Instance | Instance[] | Instance[][] | number | boolean)[] = [
  day.isBusinessDay(),
  day.isHoliday(),
  day.businessAdd(5),
  day.businessAdd(-5, "week"),
  day.businessSubtract(5, "month"),
  day.nextBusinessDay(),
  day.previousBusinessDay(),
  day.businessDiff("2024-01-01"),
  day.businessDiff(undefined, true),
  day.businessDaysIntoMonth,
  day.monthBusinessDays(),
  day.monthBusinessWeeks(),
  day.locale("x"),
];

// @ts-expect-error -- not a unit.
day.businessAdd(1, "fortnight");
// @ts-expect-error -- a number of days.
day.businessAdd("1");
// @ts-expect-error -- the working days are numbers.
yuga.with([businessDays, { workingDays: ["monday"] }]);
// @ts-expect-error -- a list of dates or a function of an instance.
yuga.with([businessDays, { holidays: "2024-12-25" }]);
// @ts-expect-error -- no such key.
yuga.with([businessDays, { weekend: [6, 0] }]);

export const chained: boolean = day.add(1, "day").isBusinessDay();
export const monthChain: boolean = day.monthBusinessDays()[0]!.nextBusinessDay().isHoliday();
export const withLocale: number = factory().locale("x").businessDiff("2024-01-01");
// @ts-expect-error -- `businessDays` is a locale field only with the addon.
export const plainLocale: yuga.Locale = { ...yuga.en, name: "x", businessDays: config };

// @ts-expect-error -- the plain factory has no business days.
yuga().isBusinessDay();
// @ts-expect-error -- nor `businessAdd`.
yuga().businessAdd(1);

test("addons/business-days types", () => {});

// `workingDays` of a `BusinessDaysConfig<yuga.Weekday>` are weekdays; the default config takes any number.
const wideDays: number[] = [1, 2, Math.random()];
export const wideConfig: BusinessDaysConfig = { workingDays: wideDays };
export const weekdayConfig: BusinessDaysConfig<yuga.Weekday> = {
  workingDays: [1, 2, 3, 4, 5, 6, 7],
};
export const wideLiteral: BusinessDaysConfig = { workingDays: [7, -1] };
// @ts-expect-error -- 0 is not a weekday.
export const badDay: BusinessDaysConfig<yuga.Weekday> = { workingDays: [0, 7] };
// @ts-expect-error -- a wide number is not a weekday.
export const wideNotWeekday: BusinessDaysConfig<yuga.Weekday> = { workingDays: wideDays };

test("addons/business-days types, a unit from a `string` variable may be no unit", () => {
  const unit: string = "day";

  expectTypeOf(factory().businessAdd(1, unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().businessSubtract(1, unit)).toEqualTypeOf(factory("2024"));
  expectTypeOf(factory().businessAdd(1, "day")).toEqualTypeOf(factory());
  expectTypeOf(factory().businessSubtract(1, "day")).toEqualTypeOf(factory());
});
