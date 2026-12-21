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
           * The date and time fields in the instance's time zone, the month is 0-based (Day.js's
           * `toObject` addon).
           */
          toObject(): {
            years: number;
            months: number;
            date: number;
            hours: number;
            minutes: number;
            seconds: number;
            milliseconds: number;
          };
        };
      };
    }
  }
}

/**
 * Adds `toObject()`. `yugajs/addons/to-object`.
 */
export const toObject: Addon<undefined, "toObject"> = defineAddon<undefined, "toObject">(
  (_, Class) => {
    (<yuga.Mutable<"toObject">>Class.prototype).toObject = function (this: yuga.Yuga<"toObject">) {
      return {
        years: this.y,
        months: this.M,
        date: this.D,
        hours: this.h,
        minutes: this.m,
        seconds: this.s,
        milliseconds: this.ms,
      };
    };
  }
);
