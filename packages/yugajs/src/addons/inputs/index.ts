import { defineAddon, type yuga as yugaType, type Addon } from "yugajs";
import { setters } from "yugajs/addons/setters";
import { moveParts, partsOfTemporal } from "../../shared/move-parts.js";

declare module "yugajs" {
  export namespace yuga {
    /**
     * Values by every unit, the week included: what `add` and `subtract` take (core adds weeks).
     */
    export type AllUnitValues<N extends number = number> = Partial<Record<yuga.Unit, N>>;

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
           * The wall-clock values `[year, month, day, hour, minute, second, millisecond]`, months
           * from 1 (`toArray`), read in the instance's time zone. Missing values are the start
           * (`[2024, 5]` is May 1st), `[]` is now.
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
           * A plain object of values by unit (`{ year: 2024, month: 5, day: 15, hour: 10 }`), read
           * in the instance's time zone. Missing parts are the start, except that the ones above
           * the greatest unit given are the current ones (`{ hour: 10 }` is today at 10:00). `{}`
           * is now.
           */
          | UnitValues;
        Yuga: {
          /**
           * Adds several units in one move, as Temporal and durations do, in whatever order the
           * object names them: the years, quarters and months, then the weeks and days, then the
           * rest as time. A fraction of a calendar unit is time after the whole amounts, the same
           * as `add(1.5, "day")`. A unit named twice (`{ day: 1, days: 1 }`) adds up, and an
           * `undefined` amount makes the date invalid: a duration keeps the last and ignores it.
           */
          // NOTE: Keys from a `string` variable may be no unit.
          add<T extends object>(
            values: string extends keyof T ? T : never
          ): yuga.Yuga.Unchecked<Ids>;
          add(value: Temporal.Duration, unit?: yuga.Unit): yuga.Yuga<Ids>;
          add<const N extends number = never>(
            value: (N | bigint | AllUnitValues<N>) & yugaType.WrittenOnly<N>,
            unit?: yuga.Unit
          ): yuga.Yuga<Ids>;
          add(
            value: number | bigint | AllUnitValues | Temporal.Duration,
            unit?: yuga.Unit
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * Subtracts several units, `add` with the amounts negated.
           */
          // NOTE: Keys from a `string` variable may be no unit.
          subtract<T extends object>(
            values: string extends keyof T ? T : never
          ): yuga.Yuga.Unchecked<Ids>;
          subtract(value: Temporal.Duration, unit?: yuga.Unit): yuga.Yuga<Ids>;
          subtract<const N extends number = never>(
            value: (N | bigint | AllUnitValues<N>) & yugaType.WrittenOnly<N>,
            unit?: yuga.Unit
          ): yuga.Yuga<Ids>;
          subtract(
            value: number | bigint | AllUnitValues | Temporal.Duration,
            unit?: yuga.Unit
          ): yuga.Yuga.Unchecked<Ids>;
        };
      };
    }
  }
}

/**
 * A value past `max` is `max`. An infinity stays, it's no date.
 */
const cap = (value: number, max: number): number => (value > max && value < Infinity ? max : value);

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
    if (!unit || number - number !== 0) return instance.add(<0>NaN);

    // NOTE: A quarter is three months. Spellings of one unit add
    // up (`{ day: 1, days: 1 }` is two days).
    const part = unit === "q" ? "M" : unit;

    parts[part] = (parts[part] ?? 0) + (unit === "q" ? 3 * number : number);
  }

  return moveParts(instance, parts, 1);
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
  // NOTE: Another calendar than ISO's is kept by `yugajs/addons/chronology`, invalid without it
  // (`-3`, `"unknown-calendar"`, the same as core's).
  if (!factory.$.calendar.chronology && plain.calendarId !== "iso8601") {
    (<{ $n?: number }>config).$n = -3;

    return NaN;
  }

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
 * - Plain objects of values by unit (`{ year: 2024, month: 5 }`), and `add` and `subtract` with an
 *   object (`add({ months: 1, days: 1 })`, in one move as a duration of it, see `add`). An object
 *   with a key that isn't a unit is invalid (a serialized Firestore timestamp has `nanoseconds`),
 *   Day.js ignores the key.
 * - `add` and `subtract` with a `Temporal.Duration`, the same as `Temporal.ZonedDateTime`'s.
 *
 * NOTE: Years 0-99 stay as written (`[50, 0, 1]` is the year 50), Day.js reads them as 1950, the
 * same as the `Date` constructor. A single value (`[2024]`) is January 1st of the year, the same as
 * the string `"2024"`.
 *
 * NOTE: Plain objects only, the same as Day.js (the handlers of `Object`): `Temporal` values, dates
 * and instances aren't.
 *
 * NOTE: The keys are `toObject`'s: `day` is the day of the month and months are from 1. A month or
 * day past the end is the last one (`{ month: 1, day: 32 }` is January 31st), as `set` constrains
 * it, below 1 is invalid. Arrays the same.
 */
export const inputs: Addon<undefined, "inputs" | "setters"> = defineAddon<undefined, Id>({
  id: "inputs",
  requires: [setters],
  install({ Class, yuga: factory }) {
    const { handlers } = factory.$;
    const get = handlers.get.bind(handlers);

    // NOTE: A plain object of another realm (`vm`, an iframe) has that realm's `Object`, one without
    // a prototype has no constructor (nor has `null`, which the handlers leave as it was). Another
    // realm's `Temporal.Duration` is known by its tag (a value, no getter of a class runs): read as a
    // number, as any other object, it throws.
    // Defined, not assigned: an assignment throws where `Map.prototype` is frozen (`SES`).
    Object.defineProperty(handlers, "get", {
      // A spy or a second install of `inputs` can still replace it.
      writable: true,
      value: (type: { readonly prototype: object } | undefined) => {
        const prototype = type && (type.prototype ?? type);

        return get(
          !prototype || Object.getPrototypeOf(prototype) === null
            ? Object
            : Object.getOwnPropertyDescriptor(prototype, Symbol.toStringTag)?.value ===
                "Temporal.Duration"
              ? Temporal.Duration
              : type
        );
      },
    });

    handlers.set(Array, {
      parse(config, timeZone) {
        const parsable = <typeof config.parsable & readonly number[]>config.parsable;

        // NOTE: An empty array is now, the same as `undefined`.
        if (!parsable.length) return factory.$.parse({ ...config, parsable: undefined }, timeZone);

        // NOTE: Missing values are the start, a value that is there but `undefined` is invalid.
        const wall = [0, 1, 1, 0, 0, 0, 0].map((start, index) =>
          index < parsable.length ? <number>parsable[index] : start
        );

        // NOTE: A month or day below 1 is none, as Temporal's. Months are from 0 inside.
        if (wall[1]! < 1 || wall[2]! < 1) return NaN;

        // NOTE: Past the end is the last one, as `set` constrains it.
        wall[1] = cap(wall[1]!, 12) - 1;
        wall[2] = cap(wall[2]!, factory.$.daysInMonth(wall[0]!, wall[1]));

        return factory.$.fromWall(wall, timeZone);
      },
    });

    handlers.set(BigInt, {
      // NOTE: Read as the number it is (out of range is invalid).
      parse(config, timeZone) {
        const number = Number(config.parsable);
        const epoch = factory.$.parse({ parsable: number }, timeZone);

        // NOTE: An invalid one is "out-of-range" as a number's, core reads the config for it.
        if (epoch !== epoch) config.parsable = number;

        return epoch;
      },
    });

    const plain = {
      parse(config: yugaType.Config, timeZone: string | undefined) {
        const epoch = parse(factory, config, timeZone);

        // NOTE: A plain date past the range of dates is "out-of-range", as a number's (above).
        if (epoch !== epoch && (<{ $n?: number }>config).$n !== -3) config.parsable = NaN;

        return epoch;
      },
    };

    handlers.set(Temporal.PlainDateTime, plain);
    handlers.set(Temporal.PlainDate, plain);

    // NOTE: Moved as an object of its parts is, a `unit` next to it is ignored the same way.
    handlers.set(Temporal.Duration, {
      add: (instance, duration: Temporal.Duration, sign) =>
        moveParts(
          instance,
          partsOfTemporal(duration, {
            ms: duration.milliseconds,
            us: duration.microseconds,
            ns: duration.nanoseconds,
          }),
          sign
        ),
    });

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
          const unit = factory.$.unit(key);
          const value = (<Record<string, number | undefined>>parsable)[key];

          // NOTE: An object with another key is from somewhere else (a serialized Firestore
          // timestamp), reading a part of it would be a wrong date. A week or a quarter doesn't
          // name a date. `NaN` is no value (the fields of an invalid date).
          if (value !== value) return NaN;
          if (unit && unit !== "w" && unit !== "q") values[unit] = <number>value;
          else if (value !== undefined) return NaN;
        }

        // NOTE: The same quirks as Day.js: the current values come from the instance's time zone, and
        // falsy values are missing (`year: 0` is the current year), the day and month depend on each
        // other. The values are ISO's, the current ones too (the ISO date in another calendar, see
        // `yugajs/addons/chronology`).
        const now = (): number[] => factory.$.isoWallOf(Class.create(Date.now(), timeZone));
        const { y: year, M: month, d: day } = values;

        // NOTE: A month or day below 1 is none, as Temporal's.
        if (month! < 1 || day! < 1) return NaN;

        // NOTE: Past 999 they carry into the larger fields, as the others. A fraction is dropped.
        const finer = Math.trunc(values["us"] || 0) * 1e3 + Math.trunc(values["ns"] || 0);
        const carry = Math.floor(finer / 1e6);

        (<{ $n?: number }>config).$n = finer - carry * 1e6;

        // NOTE: A month or day past the end is the last one, as `set` constrains it.
        const Y = year || now()[0]!;
        const M = month! >= 1 ? cap(month!, 12) - 1 : !year && !day ? now()[1]! : 0;
        const D = day || (!year && !(month! >= 1) ? now()[2]! : 1);

        return factory.$.fromWall(
          [
            Y,
            M,
            cap(D, factory.$.daysInMonth(Y, M)),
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
    });
  },
});
