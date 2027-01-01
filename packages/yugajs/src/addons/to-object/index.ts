import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the toObject addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      toObject: {
        Yuga: {
          /**
           * The date and time fields in the instance's time zone and calendar, what `yuga()` of an
           * object takes (`yugajs/addons/inputs`).
           */
          toObject(): {
            year: number;
            month: number;
            day: number;
            hour: number;
            minute: number;
            second: number;
            millisecond: number;
            microsecond: number;
            nanosecond: number;
          };
        };
      };
    }
  }
}

/**
 * Adds `toObject()`. `yugajs/addons/to-object`.
 */
export const toObject: Addon<undefined, "toObject"> = defineAddon<undefined, "toObject">({
  id: "toObject",
  install({ Class }) {
    (<yuga.Mutable<"toObject">>Class.prototype).toObject = function (this: yuga.Yuga<"toObject">) {
      return {
        year: this.year,
        month: this.month,
        day: this.day,
        hour: this.hour,
        minute: this.minute,
        second: this.second,
        millisecond: this.millisecond,
        microsecond: this.microsecond,
        nanosecond: this.nanosecond,
      };
    };
  },
});
