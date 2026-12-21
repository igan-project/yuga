import { defineAddon, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * An alias of `millisecond()`.
       */
      milliseconds(): number;
      milliseconds(value: number): yuga.Yuga;
      /**
       * An alias of `second()`.
       */
      seconds(): number;
      seconds(value: number): yuga.Yuga;
      /**
       * An alias of `minute()`.
       */
      minutes(): number;
      minutes(value: number): yuga.Yuga;
      /**
       * An alias of `hour()`.
       */
      hours(): number;
      hours(value: number): yuga.Yuga;
      /**
       * An alias of `day()`, the day of the week.
       */
      days(): number;
      days(value: number): yuga.Yuga;
      /**
       * An alias of `week()`.
       */
      weeks(): number;
      weeks(value: number): yuga.Yuga;
      /**
       * An alias of `isoWeek()`, the ISO week of the year.
       */
      isoWeeks(): number;
      isoWeeks(value: number): yuga.Yuga;
      /**
       * An alias of `month()`.
       */
      months(): number;
      months(value: number): yuga.Yuga;
      /**
       * An alias of `quarter()`.
       */
      quarters(): number;
      quarters(value: number): yuga.Yuga;
      /**
       * An alias of `year()`.
       */
      years(): number;
      years(value: number): yuga.Yuga;
      /**
       * An alias of `date()`, the day of the month.
       */
      dates(): number;
      dates(value: number): yuga.Yuga;
    }
  }
}

// NOTE: The plural is the singular plus "s" (Day.js's `replace(/s$/, "")`). `week` is core's ISO week,
// so `weeks` and `isoWeeks` both alias it with no dependency on `yugajs/addons/weeks` (Day.js's
// `weeks()` is the locale week of `weekOfYear`).
const singulars = [
  "millisecond",
  "second",
  "minute",
  "hour",
  "day",
  "week",
  "month",
  "quarter",
  "year",
  "date",
];

/**
 * Adds the plural getters and setters, aliases of the singular ones (Day.js's `pluralGetSet`
 * plugin). `yugajs/addons/plural-get-set`.
 */
export const pluralGetSet: Addon<undefined> = defineAddon<undefined>((_, Class) => {
  const proto = Class.prototype as unknown as Record<string, unknown>;

  for (const singular of singulars) proto[`${singular}s`] = proto[singular];

  proto["isoWeeks"] = proto["week"];
});
