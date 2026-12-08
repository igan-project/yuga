import { wallToEpoch } from "yugajs/extension/array-support";
import { Yuga, type yuga as yugaType, yuga } from "yugajs";

declare module "yugajs" {
  export namespace yuga {
    /**
     * Values by unit, in the order they are applied. Inside a parsed object `day` and `d` are the
     * date of the month (`date` and `D` too), as in Day.js.
     */
    export type UnitValues = Partial<Record<yuga.Unit, number>>;

    export interface ExpandableParsable {
      /**
       * A plain object of values by unit (`{ year: 2024, month: 4, date: 15, hour: 10 }`), read in
       * the instance's time zone. Missing parts are the start, except that the ones above the
       * greatest unit given are the current ones (`{ hour: 10 }` is today at 10:00). `{}` is now.
       *
       * Available with `yugajs/extension/object-support`.
       */
      object: yuga.UnitValues;
    }

    export interface Yuga {
      /**
       * Sets several units in the order of the object's keys (`set({ hour: 1, minute: 2 })`, no
       * value).
       *
       * Available with `yugajs/extension/object-support`.
       */
      set(unit: yuga.Unit | UnitValues, value?: number): yuga.Yuga;

      /**
       * Adds several units in the order of the object's keys (`{ months: 1, days: 1 }` and `{ days:
       * 1, months: 1 }` differ on January 30th).
       *
       * Available with `yugajs/extension/object-support`.
       */
      add(value: number | UnitValues, unit?: yuga.Unit): yuga.Yuga;

      /**
       * Subtracts several units in the order of the object's keys.
       *
       * Available with `yugajs/extension/object-support`.
       */
      subtract(value: number | UnitValues, unit?: yuga.Unit): yuga.Yuga;
    }
  }
}

/**
 * The same as Day.js: plain objects only, `Temporal` values, dates and instances aren't.
 */
const isObject = (value: unknown): value is yugaType.UnitValues =>
  typeof value === "object" && value !== null && value.constructor === Object;

/**
 * Applies a method for each key of the object in order, on the result of the previous one.
 */
const each = (
  that: yugaType.Yuga,
  values: yugaType.UnitValues,
  apply: (instance: yugaType.Yuga, value: number, unit: yugaType.Unit) => yugaType.Yuga,
  sign: 1 | -1
): yugaType.Yuga => {
  let chain = that;

  for (const key of <yugaType.Unit[]>Object.keys(values)) {
    chain = apply(chain, values[key]! * sign, key);
  }

  return chain;
};

/**
 * Adds plain objects of values by unit: as parsables, and for `set`, `add` and `subtract`. Day.js's
 * `objectSupport` plugin.
 *
 * NOTE: Inside a parsed object `day` is the date of the month, while `set({ day })` is the weekday,
 * the same as Day.js. Years 0-99 stay as written, Day.js reads them as 19xx (but `year: 0` is the
 * current year, also the same).
 */
export const objectSupport: yugaType.Extension<void> = () => {
  const { set } = Yuga.prototype;

  yuga.$.handlers.set(Object, {
    parse(config, timeZone) {
      const parsable = <yugaType.UnitValues>config.parsable;
      const keys = Object.keys(parsable);

      // NOTE: An empty object is now, the same as `undefined`.
      if (!keys.length) return yuga.$.parse({ ...config, parsable: undefined }, timeZone);

      const values: Partial<Record<string, number>> = {};

      for (const key of keys) {
        // NOTE: `day` and `d` are the date inside objects (Day.js renames `date` to `day`).
        const unit = yuga.$.unit(key);

        if (unit) values[unit === "d" ? "D" : unit] = (<Record<string, number>>parsable)[key];
      }

      // NOTE: The same quirks as Day.js: the current values come from the instance's time zone, and
      // falsy values are missing (`year: 0` is the current year), the date and month depend on each
      // other.
      const now = (): yugaType.Yuga => Yuga.create(Date.now(), timeZone);
      const { y: year, M: month, D: day } = values;
      return wallToEpoch(
        [
          year || now().year(),
          month! >= 0 ? month! : !year && !day ? now().month() : 0,
          day || (!year && !(month! >= 0) ? now().date() : 1),
          values["h"] || 0,
          values["m"] || 0,
          values["s"] || 0,
          values["ms"] || 0,
        ],
        timeZone
      );
    },
    // NOTE: Day.js adds the negated values to subtract, the same as `subtract` of a number.
    add: (instance, values: yugaType.UnitValues, sign) =>
      each(instance, values, (chain, number, key) => chain.add(number, key), sign),
  });

  // NOTE: perf, `set` only checks for an object first and delegates to the one installed before.
  Yuga.prototype.set = function (
    this: yugaType.Yuga,
    unit: yugaType.Unit | yugaType.UnitValues,
    value?: number
  ) {
    return isObject(unit)
      ? each(this, unit, (instance, number, key) => set.call(instance, key, number), 1)
      : set.call(this, unit, value!);
  };
};
