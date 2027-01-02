import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the isToday addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      isToday: {
        Yuga: {
          /**
           * Checks if the instance is today, in its time zone (Day.js's `isToday` plugin).
           *
           * NOTE: Day.js compares with the system's time zone, yugajs with the instance's, the same
           * as `isSame(…, "day")`. It's `false` when invalid.
           */
          isToday(): boolean;

          /**
           * Checks if the instance is tomorrow, in its time zone (Day.js's `isTomorrow` plugin).
           */
          isTomorrow(): boolean;

          /**
           * Checks if the instance is yesterday, in its time zone (Day.js's `isYesterday` plugin).
           */
          isYesterday(): boolean;
        };
      };
    }
  }
}

/**
 * Whether an instance is on the day `offset` days from today in its own time zone.
 */
const isDayFromToday = (
  { fromWall, isoWallOf }: yugaType.Utils,
  yugaClass: yugaType.YugaClass,
  that: yugaType.Yuga,
  offset: number
): boolean => {
  // NOTE: perf, "now" is built straight in the instance's zone (`undefined` is the system's, no
  // `Temporal.Now` lookup). The days are the ISO dates (the same in every calendar, see
  // `yugajs/addons/chronology`) as UTC midnights, a 23 or 25 hour day is still one day.
  const day = (instance: yugaType.Yuga): number => fromWall(isoWallOf(instance).fill(0, 3), "UTC");

  return day(that) - day(yugaClass.create(Date.now(), that.$z)) === offset * 864e5;
};

/**
 * Adds `isToday()`, `isTomorrow()` and `isYesterday()`.
 *
 * NOTE: The class is the one the addon is given (`yugaClass.create`), not an import of `yugajs`'s:
 * the addon imports types only.
 */
export const isToday: Addon<undefined, "isToday"> = defineAddon<undefined, "isToday">({
  id: "isToday",
  install({ Class: yugaClass, yuga: { $ } }) {
    Object.assign(yugaClass.prototype, {
      isToday(this: yugaType.Yuga) {
        return isDayFromToday($, yugaClass, this, 0);
      },
      isTomorrow(this: yugaType.Yuga) {
        return isDayFromToday($, yugaClass, this, 1);
      },
      isYesterday(this: yugaType.Yuga) {
        return isDayFromToday($, yugaClass, this, -1);
      },
    });
  },
});
