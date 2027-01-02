import { defineAddon, type yuga, type Addon } from "yugajs";
import {
  daysInMonth,
  hasCalendar,
  lengths,
  offsetMinutes,
  sameWindow,
  toNumber,
  wallEpoch,
  wallOf,
} from "../../internal.js";
import { offsetString } from "../../text.js";
import { fieldOf } from "../../shared/fields.js";
import type { Settings, Values } from "../../shared/set-field.js";

/**
 * The digits of a number's text, `"0"` to `"9"`.
 */
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

/**
 * A number's text without a sign that is under 1440: up to three digits, or 1000 to 1439 (the
 * fraction aside, and `"1e-7"`).
 */
type Under1440<S extends string> = S extends `${string}e-${string}`
  ? true
  : S extends `${infer Integer}.${string}`
    ? Under1440<Integer>
    : S extends `1${"0" | "1" | "2" | "3"}${Digit}${Digit}` | `14${"0" | "1" | "2" | "3"}${Digit}`
      ? true
      : S extends `${string}${string}${string}${infer Rest}`
        ? Rest extends ""
          ? true
          : false
        : true;

/**
 * A number written in the code that is an offset of less than a day (1440 minutes, either sign),
 * and a type no number has for any other, which names the reason in the error.
 */
type WithinADay<N extends number> = N extends N
  ? Under1440<`${N}` extends `-${infer Abs}` ? Abs : `${N}`> extends true
    ? N
    : "an offset is less than 1440 minutes"
  : never;

// NOTE: Adds nothing to numbers and texts written in the code, each a right offset.
type EitherOffset<T> =
  number extends yuga.Unbranded<T>
    ? never
    : string extends T
      ? never
      : [Exclude<Extract<T, number>, WithinADay<Extract<T, number>>>] extends [never]
        ? // oxlint-disable-next-line typescript/no-empty-object-type -- an empty part of an intersection
          {}
        : never;

declare module "yugajs" {
  export namespace yuga {
    /**
     * Values by field (`set`, and `yuga()` of an object with `yugajs/addons/inputs`): months are 1
     * to 12, `day` is the day of the month and `dayOfWeek` is 1 (Monday) to 7 (Sunday).
     */
    export type UnitValues<Ids extends string = never, N extends number = number> = Partial<
      Record<yuga.Unit.Of<Ids>, N>
    >;

    /**
     * `"monthCode"` where the factory has `yugajs/addons/chronology`, else nothing.
     */
    export type MonthCode<Ids extends string> = "chronology" extends Ids ? "monthCode" : never;

    export interface SetOptions {
      /**
       * A value out of its range: `"constrain"` (the default) takes the nearest one (day 32 of
       * January is the 31st), `"reject"` gives an invalid date. Temporal's `overflow`.
       */
      overflow?: "constrain" | "reject" | undefined;
    }

    /**
     * `set` that can't give an invalid date for a value out of its range.
     */
    export interface ConstrainOptions {
      overflow?: "constrain" | undefined;
    }

    /**
     * What the setters addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      setters: {
        Yuga: {
          /**
           * The date with fields changed, the same as Temporal's `with`: every field is applied at
           * once, the order of the keys doesn't matter. The fields are `year`, `month`, `day`,
           * `hour`, `minute`, `second`, `millisecond`, `microsecond`, `nanosecond`, `quarter` and
           * `dayOfWeek`, and those of addons: `dayOfYear` (`day-of-year`), `weekOfYear` (`weeks`,
           * `periods`), `localeWeek` and `localeDayOfWeek` (`weeks`).
           *
           * The wall-clock time is kept across a DST change, and the date's offset where the time
           * zone repeats the time.
           *
           * NOTE: An unknown field, fields that disagree (`dayOfYear` with `month`), a month or day
           * below 1, or a value that isn't an integer give an invalid date.
           *
           * @example
           *   yuga("2024-01-31").or(null)?.set("month", 2); // 2024-02-29
           *   yuga("2024-01-31").or(null)?.set({ month: 2, day: 30 }, { overflow: "reject" }); // invalid
           */
          set<N extends number>(
            unit: yuga.Unit.Of<Ids>,
            value: yuga.Literal<N>,
            options?: ConstrainOptions
          ): yuga.Yuga<Ids>;
          set(
            unit: yuga.Unit.Of<Ids>,
            value: number,
            options?: ConstrainOptions
          ): yuga.Yuga.Unchecked<Ids>;
          // NOTE: Keys or a unit from a `string` variable may be no field, so the result may be
          // invalid.
          set<T extends object>(
            values: string extends keyof T ? T : never,
            options?: SetOptions
          ): yuga.Yuga.Unchecked<Ids>;
          set<const N extends number = never>(
            values: UnitValues<Ids, N> & yuga.WrittenOnly<N>,
            options?: ConstrainOptions
          ): yuga.Yuga<Ids>;
          set(values: UnitValues<Ids>, options?: ConstrainOptions): yuga.Yuga.Unchecked<Ids>;
          set<U extends string>(
            unit: string extends U ? U : never,
            value: number,
            options?: SetOptions
          ): yuga.Yuga.Unchecked<Ids>;
          /**
           * The month by its code (`"M05L"` is a leap month), with `yugajs/addons/chronology`. A
           * leap month the year lacks is constrained as Temporal does.
           *
           * @example
           *   yuga("2024-03-15").or(null)?.chronology("hebrew").set("monthCode", "M05L");
           */
          set<Code extends string>(
            unit: MonthCode<Ids>,
            value: string extends Code ? never : Code,
            options?: ConstrainOptions
          ): yuga.Yuga<Ids>;
          set<const N extends number = never>(
            values: (object & UnitValues<Ids, N> & Partial<Record<MonthCode<Ids>, string>>) &
              yuga.WrittenOnly<N>,
            options?: ConstrainOptions
          ): yuga.Yuga<Ids>;
          set(
            values: object & UnitValues<Ids> & Partial<Record<MonthCode<Ids>, string>>,
            options?: ConstrainOptions
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * With `"reject"` a value out of its range is an invalid date, so is a month code from a
           * `string` variable that no month has.
           */
          set(
            unit: yuga.Unit.Of<Ids>,
            value: number,
            options?: SetOptions
          ): yuga.Yuga.Unchecked<Ids>;
          set(unit: MonthCode<Ids>, value: string, options?: SetOptions): yuga.Yuga.Unchecked<Ids>;
          set(
            values: object & UnitValues<Ids> & Partial<Record<MonthCode<Ids>, string>>,
            options?: SetOptions
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * The same moment in a fixed offset from UTC, DST doesn't apply to it.
           *
           * @example
           *   yuga("2024-05-15T10:00:00Z").or(null)?.utcOffset(-240).hour; // 6
           *
           * @param offset - Minutes (`-240`), hours when 16 or less in absolute value (`-4`), or a
           *   string (`"-04:00"`, `"+0530"`, an unparsable one returns the same instance). `0` is
           *   `utc()`. An offset of a day or more, or one that isn't a number (`NaN`), is an
           *   invalid instance. A number of a day or more written in the code is a type error, and
           *   with a `number` the result may be invalid.
           * @param keepLocalTime - Keep the wall clock rather than the moment.
           */
          utcOffset<Offset extends string>(
            offset: string extends Offset ? never : Offset,
            keepLocalTime?: boolean
          ): yuga.Yuga<Ids>;
          // NOTE: A string from a variable may be an offset of a day or more, and a `number` may be
          // one, or `NaN`.
          utcOffset<V extends number | string>(
            offset: number extends yuga.Unbranded<V> ? V : string extends V ? V : never,
            keepLocalTime?: boolean
          ): yuga.Yuga.Unchecked<Ids>;
          // NOTE: Either of the two, from a condition (`utc ? 0 : "+05:00"`).
          utcOffset<T extends number | string>(
            offset: T & EitherOffset<T>,
            keepLocalTime?: boolean
          ): yuga.Yuga<Ids>;
          utcOffset<N extends number>(
            offset: WithinADay<N>,
            keepLocalTime?: boolean
          ): yuga.Yuga<Ids>;
        };
      };
    }
  }
}

/**
 * The index in `Wall`, the largest value and the unit of the time fields a wall clock has.
 */
const clock: Record<string, [index: number, max: number, unit: yuga.Unit.Short]> =
  Object.setPrototypeOf(
    {
      hour: [3, 23, "h"],
      minute: [4, 59, "m"],
      second: [5, 59, "s"],
      millisecond: [6, 999, "ms"],
    },
    null
  );

/**
 * The fields that move the date within its year and month, in the order they apply.
 */
const dateFields = ["dayOfYear", "weekOfYear", "localeWeek", "dayOfWeek", "localeDayOfWeek"];

/**
 * A value within its range: the nearest one, or `NaN` to reject it.
 */
const limit = (value: number, min: number, max: number, reject: boolean): number =>
  value >= min && value <= max ? value : reject ? NaN : value < min ? min : max;

/**
 * The fields of a plain object, `null` for anything else: another object, an unknown field, or one
 * named twice (`day` and `days`).
 */
const valuesOf = (object: object | null, settings: Settings): Values | null => {
  // NOTE: A serialized Firestore timestamp (`{ seconds, nanoseconds }`) has no values by unit.
  if (!object || ("seconds" in object && "nanoseconds" in object)) return null;

  // NOTE: A plain object, another realm's too (its `Object.prototype` has no prototype), as inputs
  // reads one.
  const type: (Function & { prototype?: object | null }) | undefined = object.constructor;

  if (type && type !== Object && Object.getPrototypeOf(type.prototype ?? type) !== null)
    return null;

  const values: Values = {};

  for (const key of Object.keys(object)) {
    // NOTE: A field of an addon that is no unit (`monthCode`) is named as it is.
    const name = fieldOf(key) ?? (key in settings ? key : null);

    if (!name || name in values) return null;

    values[name] = (<Values>object)[key]!;
  }

  return values;
};

/**
 * Adds `set` and `utcOffset(value)`. `yugajs/addons/setters`.
 */
export const setters: Addon<undefined, "setters"> = defineAddon<undefined, "setters">({
  id: "setters",
  install({ Class: { prototype, create }, yuga: { $ } }) {
    // NOTE: An addon with a field of its own says how it is set (`shared/set-field.ts`), in
    // whatever order the addons are installed in.
    const settings = ((<typeof $ & { settings?: Settings }>$).settings ??= Object.create(null));

    const derive = (
      instance: yuga.Yuga,
      epoch: number,
      nanoseconds: number = instance.$n
    ): yuga.Yuga => create(epoch, instance.$z, instance.$l, instance.$k, nanoseconds);

    const invalid = (instance: yuga.Yuga): yuga.Yuga => derive(instance, NaN, 0);

    /**
     * Noon of a date of the instance's calendar, in UTC: what the date is computed with, apart from
     * the time zone.
     */
    const dateOn = (instance: yuga.Yuga, year: number, month: number, day: number): yuga.Yuga =>
      create(
        wallEpoch(instance, [year, month, day, 12, 0, 0, 0], "UTC"),
        "UTC",
        instance.$l,
        instance.$k
      );

    /**
     * Writes the date the values name in the wall clock of the instance, `false` when there's none.
     */
    const setDate = (instance: yuga.Yuga, wall: number[], v: Values, reject: boolean): boolean => {
      const calendar = hasCalendar(instance);
      const { year, month, quarter, monthCode, dayOfYear } = v;
      let { day } = v;
      let [y, M, D] = <[number, number, number]>wall;

      // NOTE: Fields that name one part of the date twice. The addons check their own.
      if (
        (month !== undefined && quarter !== undefined) ||
        (v["dayOfWeek"] !== undefined && (day ?? v["localeDayOfWeek"]) !== undefined)
      )
        return false;

      if (year !== undefined) {
        // NOTE: Another calendar's month keeps its code in another year (a leap month), as `add`
        // moves it.
        if (calendar && (month ?? quarter ?? monthCode ?? dayOfYear) === undefined && year !== y) {
          const moved = instance.add(<0>(year - y), "year");

          if (!moved.$v) return false;

          const code = (<yuga.Yuga & { monthCode?: string }>instance).monthCode;

          if (reject && (<yuga.Yuga & { monthCode?: string }>moved).monthCode !== code)
            return false;

          M = wallOf(moved)[1];
        }

        y = year;
      }

      if (quarter !== undefined) {
        const to = limit(quarter, 1, 4, reject);

        // NOTE: The month keeps its place in the quarter. The fourth quarter of a 13 month calendar
        // has four months, its 13th goes to the third of another quarter.
        if (to !== instance.quarter) M = 3 * (to - 1) + (M > 11 ? 2 : M % 3);
      }

      if (month !== undefined) M = month - 1;

      if (monthCode !== undefined) {
        const date = settings["monthCode"]!(dateOn(instance, y, 0, 1), monthCode, v, reject);

        if (!date) return false;

        M = date.month - 1;
      }

      // NOTE: The day of the year replaces the month and day, any day of the month will do.
      if (dayOfYear !== undefined) {
        M = 0;
        D = day = 1;
      }

      // NOTE: A date past the ends of the range has no month or year to measure, it isn't
      // constrained. A custom calendar may have any number of months, every calendar has months of 5 days.
      if (M !== wall[1] || y !== wall[0] || day !== undefined) {
        const months = calendar ? dateOn(instance, y + 1, 0, 0).month || Infinity : 12;

        M = limit(M + 1, 1, months, reject) - 1;

        const to = day ?? D;
        const days = !calendar
          ? daysInMonth(y, M)
          : to > 5
            ? dateOn(instance, y, M + 1, 0).day || Infinity
            : to;

        D = limit(to, 1, days, reject);
      }

      let date: yuga.Yuga | undefined;

      for (const name of dateFields) {
        if (v[name] === undefined) continue;

        date ??= dateOn(instance, y, M, D);

        let next: yuga.Yuga | null;

        if (name === "dayOfWeek") {
          const by = limit(v[name], 1, 7, reject) - date.dayOfWeek;

          next = date.add(<0>by, "day");

          // NOTE: With a week given, the day of that week, which may not start on a Monday.
          if (
            v["weekOfYear"] !== undefined &&
            (<yuga.Yuga & Values>next)["weekOfYear"] !== (<yuga.Yuga & Values>date)["weekOfYear"]
          )
            next = next.add(<0>(by > 0 ? -7 : 7), "day");
        } else next = settings[name]!(date, v[name], v, reject);

        if (!next?.$v) return false;

        date = next;
      }

      if (date) {
        // NOTE: A week that isn't whole (`periods`) may lack the weekday, the date moved to it is
        // then of another week.
        if (
          reject &&
          dateFields.some(
            (name) => v[name] !== undefined && (<yuga.Yuga & Values>date)[name] !== v[name]
          )
        )
          return false;

        [y, M, D] = wallOf(date);
      }

      wall[0] = y;
      wall[1] = M;
      wall[2] = D;

      return y === y && M === M && D === D;
    };

    const setAll = (
      instance: yuga.Yuga,
      values: Values,
      options: yuga.SetOptions | undefined
    ): yuga.Yuga => {
      const reject = options?.overflow === "reject";
      const names = Object.keys(values);
      const wall = wallOf(instance);
      const from = wall.slice();
      let isDated = false;

      // NOTE: An empty object is the instance itself.
      if (!names.length) return instance;

      for (const name of names) {
        // NOTE: A field of an addon the factory lacks is none of the instance's.
        if (!(name in instance)) return invalid(instance);

        // NOTE: The month code is text, its addon reads it.
        if (name === "monthCode") {
          isDated = true;
          continue;
        }

        // NOTE: A bigint is its number.
        const value = toNumber(values[name]);

        if (!Number.isInteger(value)) return invalid(instance);

        values[name] = value;

        const time = clock[name];

        if (time) wall[time[0]] = limit(value, 0, time[1], reject);
        else if (name !== "microsecond" && name !== "nanosecond") {
          if (value < 1 && name !== "year") return invalid(instance);

          isDated = true;
        }
      }

      if (isDated && !setDate(instance, wall, values, reject)) return invalid(instance);

      const us = limit(values["microsecond"] ?? instance.microsecond, 0, 999, reject);
      const ns = limit(values["nanosecond"] ?? instance.nanosecond, 0, 999, reject);
      const fine = us * 1e3 + ns;

      // NOTE: The values it has already: the same moment, in a repeated hour of a custom day too
      // (`periods` reads its offset from its own wall clock).
      if (
        us === instance.microsecond &&
        ns === instance.nanosecond &&
        wall.every((part, index) => part === from[index])
      )
        return derive(instance, instance.$e, fine);

      const epoch = wallEpoch(instance, wall, instance.$z, instance);

      // NOTE: `NaN` of a rejected value is an invalid instance.
      return fine === fine
        ? derive(instance, epoch, epoch === epoch ? fine : 0)
        : invalid(instance);
    };

    prototype.set = <yuga.Yuga<"setters">["set"]>(
      function (
        this: yuga.Yuga,
        unit: yuga.Unit | object,
        value?: number | yuga.SetOptions,
        options?: yuga.SetOptions
      ): yuga.Yuga {
        if (!this.$v) return this;

        // NOTE: A `String` object has its methods, it is a unit.
        if (
          typeof unit === "object" &&
          !(<{ toLowerCase?: () => string } | null>unit)?.toLowerCase
        ) {
          const values = valuesOf(unit, settings);

          return values ? setAll(this, values, <yuga.SetOptions | undefined>value) : invalid(this);
        }

        // NOTE: perf, the names of the time fields aren't looked up.
        const name = clock[<string>unit]
          ? <string>unit
          : (fieldOf(<string>unit) ?? (<string>unit in settings ? <string>unit : null));

        if (!name) return invalid(this);

        // NOTE: perf, one field with a value it takes moves the date, without the wall clock and the
        // checks of `setAll`.
        const time = clock[name];
        const number = toNumber(value);

        if (time) {
          const [, max, short] = time;

          // NOTE: A whole number of a time field inside one offset window moves the epoch by the
          // difference, the same as the wall clock (the instance's offset is kept).
          if (number >>> 0 === number && number <= max) {
            const epoch = this.$e + (number - (<yuga.Yuga & Values>this)[name]!) * lengths[short]!;

            if (sameWindow(this, epoch, epoch, 0)) return derive(this, epoch);
          }
        } else if (Number.isInteger(number)) {
          const reject = options?.overflow === "reject";

          // NOTE: ISO's calendar only, known once a field is read.
          if (name === "day" && number >= 1) {
            const to = number > 28 ? Math.min(number, this.daysInMonth) : number;
            const epoch = this.$e + (to - this.day) * 864e5;

            // NOTE: As the time fields, within one offset window.
            if (
              (to === number || !reject) &&
              !hasCalendar(this) &&
              sameWindow(this, epoch, epoch, 0)
            )
              return derive(this, epoch);
          } else if (
            !reject &&
            (name === "year" || (name === "month" && number >= 1 && number <= 12))
          ) {
            const by = number - this[name];

            if (!hasCalendar(this)) {
              const epoch = $.valueOfAdd(this, by, name, true);

              return derive(this, epoch, epoch === epoch ? this.$n : 0);
            }
          }
        }

        return setAll(this, { [name]: <number>value }, options);
      }
    );

    prototype.utcOffset = <yuga.Yuga<"setters">["utcOffset"]>(
      function (this: yuga.Yuga, value: number | string, keepLocalTime?: boolean) {
        // NOTE: The same as Day.js, the first `±HH`, `±HHmm` or `±HH:mm` of a string (anything else
        // keeps the instance), and a number is hours when it's 16 or less in absolute value.
        const isNumber = typeof value !== "string";

        if (typeof value === "string") {
          const text = /[+-]\d\d(?::?\d\d)?/.exec(value)?.[0];

          if (!text) return this;

          value = offsetMinutes(text);
        }

        value = toNumber(value);

        // NOTE: A fixed offset is a time zone of its own ("-04:00"), so DST doesn't apply to it, and
        // "+00:00" is UTC. An offset of a day or more (or not a number) is no time zone, an invalid
        // instance (see `tz`).
        const result = <yuga.Yuga>(
          this.tz(
            offsetString(Math.round(Math.abs(value) <= 16 ? value * 60 : value), ":"),
            keepLocalTime
          )
        );

        // NOTE: A number that is no offset is out of range, not the unknown zone `tz` says.
        return isNumber && this.$v && !result.$v ? derive(result, Number.NaN, 0) : result;
      }
    );
  },
});
