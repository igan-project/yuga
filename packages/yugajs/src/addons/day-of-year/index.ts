import { defineAddon, type yuga, type Addon } from "yugajs";
import { dayOfYearSetting, settingsOf } from "../../shared/set-field.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the dayOfYear addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      dayOfYear: {
        /**
         * `get` and `set` take the day of the year with this addon only.
         */
        Units: yuga.Unit.Field<"dayOfYear">;
        Yuga: {
          /**
           * The day of the year in the instance's time zone, 1 to 366, in its calendar with
           * `yugajs/addons/chronology`. `set("dayOfYear", n)` moves to it.
           */
          readonly dayOfYear: number;
        };
      };
    }
  }
}

// NOTE: The days before each month of a common year.
const monthStart = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/**
 * Adds `dayOfYear`. `yugajs/addons/day-of-year`.
 *
 * NOTE: Another calendar's day of the year comes from `yuga.$.calendar.dayOfYear`, read when it's
 * called, so `yugajs/addons/chronology` can be installed before or after.
 */
export const dayOfYear: Addon<undefined, "dayOfYear"> = defineAddon<undefined, "dayOfYear">(
  (_, Class, { $ }) => {
    settingsOf($)["dayOfYear"] = dayOfYearSetting;

    Object.defineProperty(Class.prototype, "dayOfYear", {
      configurable: true,
      get(this: yuga.Yuga): number {
        const { year, month, day } = this;

        // NOTE: perf, from the cached date fields, no instances or `Date`s: the days before the
        // month plus a leap day after February. `NaN` fields (invalid) give `NaN`. The leap-year
        // test is the same as `yugajs/addons/is-leap-year`'s (see the helper policy in
        // `src/addons/index.ts`).
        return (
          $.calendar.dayOfYear?.(this) ??
          monthStart[month - 1]! +
            day +
            (month > 2 && ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0) ? 1 : 0)
        );
      },
    });
  }
);
