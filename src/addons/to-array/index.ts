import { defineAddon, type yuga, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the toArray addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      toArray: {
        Yuga: {
          /**
           * `[year, month, date, hour, minute, second, millisecond]` in the instance's time zone,
           * the month is 0-based (Day.js's `toArray` plugin).
           */
          toArray(): [number, number, number, number, number, number, number];
        };
      };
    }
  }
}

/**
 * Adds `toArray()`. `yugajs/addons/to-array`.
 */
export const toArray: Addon<undefined, "toArray"> = defineAddon<undefined, "toArray">(
  (_, Class) => {
    (<yuga.Mutable<"toArray">>Class.prototype).toArray = function (this: yuga.Yuga<"toArray">) {
      return [this.y, this.M, this.D, this.h, this.m, this.s, this.ms];
    };
  }
);
