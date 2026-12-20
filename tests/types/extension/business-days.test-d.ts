import { test } from "vitest";
import { yuga } from "yugajs";
import { businessDays, type BusinessDaysConfig } from "yugajs/extension/business-days";

yuga.extend(businessDays);
yuga.extend(businessDays, { workingDays: [0, 1, 2, 3, 4] });
yuga.extend(businessDays, { holidays: ["2024-12-25", new Date(), yuga(), 0] });
yuga.extend(businessDays, { holidays: (instance) => instance.month() === 11 });

const day = yuga();
const config: BusinessDaysConfig = { workingDays: [1, 2], holidays: [] };
const locale: yuga.Locale = {
  name: "x",
  months: [],
  weekdays: [],
  ordinal: String,
  businessDays: config,
};

export const business: (yuga.Yuga | yuga.Yuga[] | yuga.Yuga[][] | number | boolean)[] = [
  day.isBusinessDay(),
  day.isHoliday(),
  day.businessAdd(5),
  day.businessAdd(-5, "week"),
  day.businessSubtract(5, "month"),
  day.nextBusinessDay(),
  day.previousBusinessDay(),
  day.businessDiff("2024-01-01"),
  day.businessDiff(undefined, true),
  day.businessDaysIntoMonth(),
  day.monthBusinessDays(),
  day.monthBusinessWeeks(),
  day.locale(locale),
];

// @ts-expect-error -- not a unit.
day.businessAdd(1, "fortnight");
// @ts-expect-error -- a number of days.
day.businessAdd("1");
// @ts-expect-error -- the working days are numbers.
yuga.extend(businessDays, { workingDays: ["monday"] });
// @ts-expect-error -- a list of dates or a function of an instance.
yuga.extend(businessDays, { holidays: "2024-12-25" });
// @ts-expect-error -- no such key.
yuga.extend(businessDays, { weekend: [6, 0] });

test("extension/business-days types", () => {});

// `workingDays` of a `BusinessDaysConfig<yuga.Weekday>` are weekdays; the default config takes any number.
const wideDays: number[] = [1, 2, Math.random()];
export const wideConfig: BusinessDaysConfig = { workingDays: wideDays };
export const weekdayConfig: BusinessDaysConfig<yuga.Weekday> = {
  workingDays: [0, 1, 2, 3, 4, 5, 6],
};
export const wideLiteral: BusinessDaysConfig = { workingDays: [7, -1] };
// @ts-expect-error -- 7 is not a weekday.
export const badDay: BusinessDaysConfig<yuga.Weekday> = { workingDays: [1, 7] };
// @ts-expect-error -- a wide number is not a weekday.
export const wideNotWeekday: BusinessDaysConfig<yuga.Weekday> = { workingDays: wideDays };
