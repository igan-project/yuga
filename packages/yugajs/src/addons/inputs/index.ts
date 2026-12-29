import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { setters } from "yugajs/addons/setters";
import { moveParts } from "../../shared/move-parts.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * Values by unit (`set` applies them in the order of the keys). Inside a parsed object `day`
     * and `d` are the date of the month (`date` and `D` too), as in Day.js.
     *
     * NOTE: The week is a key only where `Ids` has `weeks` (`set` reads it there, a parsed object
     * ignores it). `add` and `subtract` take it in every factory (`AllUnitValues`).
     */
    export type UnitValues<Ids extends string = never> = Partial<Record<yuga.Unit.Of<Ids>, number>>;

    /**
     * Values by every unit, the week included: what `add` and `subtract` take (core adds weeks).
     */
    export type AllUnitValues = Partial<Record<yuga.Unit, number>>;

    /**
     * What the inputs addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      inputs: {
        Requires: Id;
        /**
         * More kinds of input, `yuga()` parses them (see `yuga.$.parse`).
         */
        Input:
          /**
           * The wall-clock values `[year, month, date, hour, minute, second, millisecond]`, the
           * same order as the `Date` constructor's arguments (the month is 0-indexed), read in the
           * instance's time zone. Missing values are the start (`[2024, 4]` is May 1st), `[]` is
           * now.
           */
          | readonly number[]
          /**
           * Epoch milliseconds as a BigInt (`yuga(1715767200000n)`), out of range is invalid.
           */
          | bigint
          /**
           * A wall-clock date and time, read in the instance's time zone.
           */
          | Temporal.PlainDateTime
          /**
           * A wall-clock date at midnight, read in the instance's time zone.
           */
          | Temporal.PlainDate
          /**
           * A plain object of values by unit (`{ year: 2024, month: 4, date: 15, hour: 10 }`), read
           * in the instance's time zone. Missing parts are the start, except that the ones above
           * the greatest unit given are the current ones (`{ hour: 10 }` is today at 10:00). `{}`
           * is now.
           */
          | UnitValues;
        Yuga: {
          /**
           * Sets several units in the order of the object's keys (`set({ hour: 1, minute: 2 })`, no
           * value).
           */
          set(unit: yuga.Unit.Of<Ids> | UnitValues<Ids>, value?: number): yuga.Yuga<Ids>;

          /**
           * Adds several units in one move, as Temporal and durations do, in whatever order the
           * object names them: the years, quarters and months, then the weeks and days, then the
           * rest as time. A fraction of a calendar unit is time after the whole amounts, the same
           * as `add(1.5, "day")`. A unit named twice (`{ day: 1, days: 1 }`) adds up, and an
           * `undefined` amount makes the date invalid: a duration keeps the last and ignores it.
           */
          add(value: number | bigint | AllUnitValues, unit?: yuga.Unit): yuga.Yuga<Ids>;

          /**
           * Subtracts several units, `add` with the amounts negated.
           */
          subtract(value: number | bigint | AllUnitValues, unit?: yuga.Unit): yuga.Yuga<Ids>;
        };
      };
    }
  }
}

// NOTE: Typed with `weeks`: the object may hold the week, which is invalid without the addon.
type Instance = yugaType.Yuga<"setters" | "weeks">;

/**
 * An object added (`sign` -1 subtracts it) in one move, as a duration of it is: the years, quarters
 * and months, then the weeks and days, the wall clock resolved once, then the rest as time
 * (`moveParts`). The order of the keys doesn't matter.
 *
 * NOTE: A key that isn't a unit is invalid.
 */
const addObject = (
  instance: yugaType.Yuga,
  factory: yugaType.Factory,
  values: yugaType.AllUnitValues,
  sign: 1 | -1
): yugaType.Yuga => {
  const keys = <yugaType.Unit[]>Object.keys(values);

  // NOTE: An empty object is the instance itself.
  if (!keys.length) return instance;

  const parts: Partial<Record<string, number>> = {};

  for (const key of keys) {
    const unit = factory.$.unit(key);
    const number = values[key]! * sign;

    // NOTE: `number - number` is `NaN` for `NaN` and the infinities.
    if (!unit || number - number !== 0) return instance.add(NaN);

    // NOTE: A quarter is three months, and the date spellings are days. Spellings of one unit add
    // up (`{ day: 1, days: 1 }` is two days).
    const part = unit === "q" ? "M" : unit === "D" ? "d" : unit;

    parts[part] = (parts[part] ?? 0) + (unit === "q" ? 3 * number : number);
  }

  return moveParts(instance, parts, 1);
};

/**
 * Sets each key of the object in order, on the result of the one before.
 */
const setEach = (that: Instance, values: yugaType.AllUnitValues): Instance => {
  // NOTE: A serialized Firestore timestamp (`{ seconds, nanoseconds }`) has no values by unit. `add`
  // and `subtract` take the two, as amounts they are no timestamp.
  let chain = "seconds" in values && "nanoseconds" in values ? that.add(NaN) : that;

  for (const key of <yugaType.Unit[]>Object.keys(values)) chain = chain.set(key, values[key]!);

  return chain;
};

/**
 * The epoch milliseconds of a plain date (at midnight) or date and time in a time zone (`undefined`
 * is the system's), read by core's `yuga.$.fromWall` the same as any wall clock: an earlier or
 * later time where it is skipped or repeated, years 0-99 as written, and wall clocks past the last
 * (or before the first) UTC day that are still in the range in that time zone.
 */
const parse = (
  factory: yugaType.Factory,
  config: yugaType.Config,
  timeZone: string | undefined
): number => {
  const { parsable } = config;
  // NOTE: The handler of `Temporal.PlainDateTime` calls this, `Parsable` has no such type.
  const plain = <typeof parsable & Temporal.PlainDateTime>parsable;
  // NOTE: The fields of other calendars (Hebrew, …) aren't the ISO wall clock.
  const {
    year,
    month,
    day,
    hour = 0,
    minute = 0,
    second = 0,
    millisecond = 0,
    microsecond = 0,
    nanosecond = 0,
  } = plain.calendarId === "iso8601" ? plain : plain.withCalendar("iso8601");

  // NOTE: Core takes them from the config.
  (<{ $n?: number }>config).$n = microsecond * 1e3 + nanosecond;

  return factory.$.fromWall([year, month - 1, day, hour, minute, second, millisecond], timeZone);
};

type Id = "inputs" | "setters";

/**
 * Adds more kinds of input to `yuga(x)`, and sets and adds by object. Day.js's `arraySupport`,
 * `bigIntSupport`, `objectSupport` and `plainDateSupport` plugins in one addon:
 *
 * - Arrays of wall-clock values (`[2024, 4, 15]`), read in the instance's time zone.
 * - BigInt epoch milliseconds (`yuga(1715767200000n)`), out of range is invalid. Without the addon a
 *   BigInt is invalid, `yuga.unix(1715767200n)` works without it.
 * - `Temporal.PlainDate` and `Temporal.PlainDateTime` (any calendar), read in the instance's time
 *   zone. Without the addon they are invalid, `Temporal.ZonedDateTime` and `Temporal.Instant` are
 *   read by core.
 * - Plain objects of values by unit (`{ year: 2024, month: 4 }`), and `set`, `add` and `subtract`
 *   with an object (`add({ months: 1, days: 1 })`, in one move as a duration of it, see `add`). An
 *   object with a key that isn't a unit is invalid (a serialized Firestore timestamp has
 *   `nanoseconds`), Day.js ignores the key.
 *
 * NOTE: Years 0-99 stay as written (`[50, 0, 1]` is the year 50), Day.js reads them as 1950, the
 * same as the `Date` constructor. A single value (`[2024]`) is January 1st of the year, the same as
 * the string `"2024"`.
 *
 * NOTE: Plain objects only, the same as Day.js (the handlers of `Object`): `Temporal` values, dates
 * and instances aren't.
 *
 * NOTE: Inside a parsed object `day` is the date of the month, while `set({ day })` is the weekday,
 * the same as Day.js. Years 0-99 stay as written, Day.js reads them as 19xx (but `year: 0` is the
 * current year, also the same).
 */
export const inputs: Addon<undefined, "inputs" | "setters"> = defineAddon<undefined, Id>(
  (_, Class, factory) => {
    const { handlers } = factory.$;
    const get = handlers.get.bind(handlers);

    // NOTE: A plain object of another realm (`vm`, an iframe) has that realm's `Object`, one without
    // a prototype has no constructor (nor has `null`, which the handlers leave as it was).
    // Defined, not assigned: an assignment throws where `Map.prototype` is frozen (`SES`).
    Object.defineProperty(handlers, "get", {
      // A spy or a second install of `inputs` can still replace it.
      writable: true,
      value: (type: { readonly prototype: object } | undefined) =>
        get(!type || Object.getPrototypeOf(type.prototype ?? type) === null ? Object : type),
    });

    handlers.set(Array, {
      parse(config, timeZone) {
        const parsable = <typeof config.parsable & readonly number[]>config.parsable;

        // NOTE: An empty array is now, the same as `undefined`.
        if (!parsable.length) return factory.$.parse({ ...config, parsable: undefined }, timeZone);

        // NOTE: Missing values are the start, a value that is there but `undefined` is invalid.
        const wall = [0, 0, 1, 0, 0, 0, 0].map((start, index) =>
          index < parsable.length ? <number>parsable[index] : start
        );

        return factory.$.fromWall(wall, timeZone);
      },
    });

    handlers.set(BigInt, {
      // NOTE: Read as the number it is (out of range is invalid).
      parse: ({ parsable }, timeZone) => factory.$.parse({ parsable: Number(parsable) }, timeZone),
    });

    const plain = {
      parse: (config: yugaType.Config, timeZone: string | undefined) =>
        parse(factory, config, timeZone),
    };

    // NOTE: `Temporal` is the app's to provide (core needs it to make an instance), installing the
    // addon without it isn't what fails.
    if (typeof Temporal !== "undefined") {
      handlers.set(Temporal.PlainDateTime, plain);
      handlers.set(Temporal.PlainDate, plain);
    }

    handlers.set(Object, {
      parse(config, timeZone) {
        const parsable = <yugaType.UnitValues>config.parsable;
        const keys = Object.keys(parsable);

        // NOTE: An empty object is now, the same as `undefined`.
        if (!keys.length) return factory.$.parse({ ...config, parsable: undefined }, timeZone);

        const values: Partial<Record<string, number>> = {};

        // NOTE: A serialized Firestore timestamp (`{ seconds, nanoseconds }`), no values by unit.
        if ("seconds" in parsable && "nanoseconds" in parsable) return NaN;

        for (const key of keys) {
          // NOTE: `day` and `d` are the date inside objects (Day.js renames `date` to `day`).
          const unit = factory.$.unit(key);

          if (unit) values[unit === "d" ? "D" : unit] = (<Record<string, number>>parsable)[key];
          // NOTE: An object with another key is from somewhere else (a serialized Firestore
          // timestamp), reading a part of it would be a wrong date. Day.js ignores the key.
          else if ((<Record<string, number | undefined>>parsable)[key] !== undefined) return NaN;
        }

        // NOTE: The same quirks as Day.js: the current values come from the instance's time zone, and
        // falsy values are missing (`year: 0` is the current year), the date and month depend on each
        // other. The values are ISO's, the current ones too (the ISO date in another calendar, see
        // `yugajs/addons/chronology`).
        const now = (): number[] => factory.$.isoWallOf(Class.create(Date.now(), timeZone));
        const { y: year, M: month, D: day } = values;
        // NOTE: Past 999 they carry into the larger fields, as the others. A fraction is dropped.
        const finer = Math.trunc(values["us"] || 0) * 1e3 + Math.trunc(values["ns"] || 0);
        const carry = Math.floor(finer / 1e6);

        (<{ $n?: number }>config).$n = finer - carry * 1e6;

        return factory.$.fromWall(
          [
            year || now()[0]!,
            month! >= 0 ? month! : !year && !day ? now()[1]! : 0,
            day || (!year && !(month! >= 0) ? now()[2]! : 1),
            values["h"] || 0,
            values["m"] || 0,
            values["s"] || 0,
            (values["ms"] || 0) + carry,
          ],
          timeZone
        );
      },
      // NOTE: Day.js adds the negated values to subtract, the same as `subtract` of a number.
      // NOTE: `values &&`: `null` has no constructor either, core reads it as a number.
      add: (instance, values: yugaType.AllUnitValues, sign) =>
        values && addObject(instance, factory, values, sign),
      // NOTE: A handler rather than a wrapper of `Yuga.prototype.set`: a `set` of a unit (and every
      // unit setter) doesn't pay for objects, and the order addons are installed in can't matter.
      set: (instance, values: yugaType.AllUnitValues) =>
        values && setEach(<Instance>instance, values),
    });
  },
  [setters]
);
