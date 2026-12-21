import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";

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
       * Available with `yugajs/addons/object-support`.
       */
      object: yuga.UnitValues;
    }

    export interface Yuga {
      /**
       * Sets several units in the order of the object's keys (`set({ hour: 1, minute: 2 })`, no
       * value).
       *
       * Available with `yugajs/addons/object-support`.
       */
      set(unit: yuga.Unit | UnitValues, value?: number): yuga.Yuga;

      /**
       * Adds several units in the order of the object's keys (`{ months: 1, days: 1 }` and `{ days:
       * 1, months: 1 }` differ on January 30th).
       *
       * Available with `yugajs/addons/object-support`.
       */
      add(value: number | UnitValues, unit?: yuga.Unit): yuga.Yuga;

      /**
       * Subtracts several units in the order of the object's keys.
       *
       * Available with `yugajs/addons/object-support`.
       */
      subtract(value: number | UnitValues, unit?: yuga.Unit): yuga.Yuga;
    }
  }
}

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
 * NOTE: Plain objects only, the same as Day.js (the handlers of `Object`): `Temporal` values, dates
 * and instances aren't.
 *
 * NOTE: Inside a parsed object `day` is the date of the month, while `set({ day })` is the weekday,
 * the same as Day.js. Years 0-99 stay as written, Day.js reads them as 19xx (but `year: 0` is the
 * current year, also the same).
 */
export const objectSupport: Addon<undefined> = defineAddon<undefined>((_, Class, factory) => {
  factory.$.handlers.set(Object, {
    parse(config, timeZone) {
      const parsable = <yugaType.UnitValues>config.parsable;
      const keys = Object.keys(parsable);

      // NOTE: An empty object is now, the same as `undefined`.
      if (!keys.length) return factory.$.parse({ ...config, parsable: undefined }, timeZone);

      const values: Partial<Record<string, number>> = {};

      for (const key of keys) {
        // NOTE: `day` and `d` are the date inside objects (Day.js renames `date` to `day`).
        const unit = factory.$.unit(key);

        if (unit) values[unit === "d" ? "D" : unit] = (<Record<string, number>>parsable)[key];
      }

      // NOTE: The same quirks as Day.js: the current values come from the instance's time zone, and
      // falsy values are missing (`year: 0` is the current year), the date and month depend on each
      // other. The values are ISO's, the current ones too (the ISO date in another calendar, see
      // `yugajs/addons/chronology`).
      const now = (): number[] => factory.$.isoWallOf(Class.create(Date.now(), timeZone));
      const { y: year, M: month, D: day } = values;
      return factory.$.fromWall(
        [
          year || now()[0]!,
          month! >= 0 ? month! : !year && !day ? now()[1]! : 0,
          day || (!year && !(month! >= 0) ? now()[2]! : 1),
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
    // NOTE: A handler rather than a wrapper of `Yuga.prototype.set`: a `set` of a unit (and every
    // unit setter) doesn't pay for objects, and the order extensions are installed in can't matter.
    set: (instance, values: yugaType.UnitValues) =>
      each(instance, values, (chain, number, key) => chain.set(key, number), 1),
  });
});
