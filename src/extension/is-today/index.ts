import type { yuga as yugaType } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    export interface Yuga {
      /**
       * Checks if the instance is today, in its time zone (Day.js's `isToday` plugin).
       *
       * NOTE: Day.js compares with the system's time zone, yugajs with the instance's, the same as
       * `isSame(…, "day")`. It's `false` when invalid.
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
    }
  }
}

/**
 * Whether an instance is on the day `offset` days from today in its own time zone.
 */
const isDayFromToday = (
  yugaClass: yugaType.YugaClass,
  that: yugaType.Yuga,
  offset: number
): boolean => {
  // NOTE: perf, "now" is built straight in the instance's zone (`undefined` is the system's, no
  // `Temporal.Now` lookup). The offset is calendar days of the date (UTC `Date` math has no DST), so
  // a 23 or 25 hour day still moves by one day, and the date fields are compared, not bounds.
  const now = yugaClass.create(Date.now(), that.$z);

  if (!offset) return that.y === now.y && that.M === now.M && that.D === now.D;

  const date = new Date(0);

  date.setUTCFullYear(now.y, now.M, now.D + offset);

  return (
    that.y === date.getUTCFullYear() &&
    that.M === date.getUTCMonth() &&
    that.D === date.getUTCDate()
  );
};

/**
 * Adds `isToday()`, `isTomorrow()` and `isYesterday()`.
 *
 * NOTE: The class is the one the extension is given (`yugaClass.create`), not an import of
 * `yugajs`'s: the extension imports types only.
 */
export const isToday: yugaType.Extension<undefined> = (_, yugaClass) => {
  Object.assign(yugaClass.prototype, {
    isToday(this: yugaType.Yuga) {
      return isDayFromToday(yugaClass, this, 0);
    },
    isTomorrow(this: yugaType.Yuga) {
      return isDayFromToday(yugaClass, this, 1);
    },
    isYesterday(this: yugaType.Yuga) {
      return isDayFromToday(yugaClass, this, -1);
    },
  });
};
