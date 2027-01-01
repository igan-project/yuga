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
           * `[year, month, day, hour, minute, second, millisecond]` in the instance's time zone,
           * months are from 1.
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
export const toArray: Addon<undefined, "toArray"> = defineAddon<undefined, "toArray">({
  id: "toArray",
  install({ Class }) {
    (<yuga.Mutable<"toArray">>Class.prototype).toArray = function (this: yuga.Yuga<"toArray">) {
      return [
        this.year,
        this.month,
        this.day,
        this.hour,
        this.minute,
        this.second,
        this.millisecond,
      ];
    };
  },
});
