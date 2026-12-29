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

declare module "yugajs" {
  export namespace yuga {
    /**
     * Values by field (`set`, and `yuga()` of an object with `yugajs/addons/inputs`): months are 1
     * to 12, `day` is the day of the month and `dayOfWeek` is 1 (Monday) to 7 (Sunday).
     */
    export type UnitValues<Ids extends string = never> = Partial<Record<yuga.Unit.Of<Ids>, number>>;

    export interface SetOptions {
      /**
       * A value out of its range: `"constrain"` (the default) takes the nearest one (day 32 of
       * January is the 31st), `"reject"` gives an invalid date. Temporal's `overflow`.
       */
      overflow?: "constrain" | "reject" | undefined;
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
           *   yuga("2024-01-31").set("month", 2); // 2024-02-29
           *   yuga("2024-01-31").set({ month: 2, day: 30 }, { overflow: "reject" }); // invalid
           */
          set(unit: yuga.Unit.Of<Ids>, value: number, options?: SetOptions): yuga.Yuga<Ids>;
          set(values: UnitValues<Ids>, options?: SetOptions): yuga.Yuga<Ids>;

          /**
           * The same moment in a fixed offset from UTC, DST doesn't apply to it.
           *
           * @example
           *   yuga("2024-05-15T10:00:00Z").utcOffset(-240).hour; // 6
           *
           * @param offset - Minutes (`-240`), hours when 16 or less in absolute value (`-4`), or a
           *   string (`"-04:00"`, `"+0530"`, an unparsable one returns the same instance). `0` is
           *   `utc()`. An offset of a day or more, or one that isn't a number (`NaN`), is an
           *   invalid instance.
           * @param keepLocalTime - Keep the wall clock rather than the moment.
           */
          utcOffset(offset: number | string, keepLocalTime?: boolean): yuga.Yuga<Ids>;
        };
      };
    }
  }
}

/**
 * The index in `Wall` and the largest value of the time fields a wall clock has.
 */
const clock: Record<string, [index: number, max: number]> = {
  hour: [3, 23],
  minute: [4, 59],
  second: [5, 59],
  millisecond: [6, 999],
};

/**
 * The unit of each time field, for its length.
 */
const clockUnits: Record<string, yuga.Unit.Short> = Object.setPrototypeOf(
  { hour: "h", minute: "m", second: "s", millisecond: "ms" },
  null
);

type Values = Partial<Record<string, number>>;

/**
 * A value within its range: the nearest one, or `NaN` to reject it.
 */
const limit = (value: number, min: number, max: number, reject: boolean): number =>
  value >= min && value <= max ? value : reject ? NaN : value < min ? min : max;

/**
 * Whether the fields name the date in more than one way.
 */
const isConflict = (v: Values): boolean => {
  const has = (...names: string[]) => names.some((name) => v[name] !== undefined);
  const week = has("weekOfYear", "localeWeek");

  return (
    (has("month") && has("quarter")) ||
    (has("weekOfYear") && has("localeWeek", "localeDayOfWeek")) ||
    (has("dayOfWeek") && has("localeDayOfWeek")) ||
    (has("day") && has("dayOfWeek", "localeDayOfWeek")) ||
    (week && has("month", "day", "quarter")) ||
    (has("dayOfYear") && (week || has("month", "day", "quarter", "dayOfWeek", "localeDayOfWeek")))
  );
};

/**
 * The fields of a plain object, `null` for anything else: another object, an unknown field, or one
 * named twice (`day` and `days`).
 */
const valuesOf = (object: object | null): Values | null => {
  // NOTE: A serialized Firestore timestamp (`{ seconds, nanoseconds }`) has no values by unit.
  if (
    !object ||
    (object.constructor !== Object && object.constructor !== undefined) ||
    ("seconds" in object && "nanoseconds" in object)
  )
    return null;

  const values: Values = {};

  for (const key of Object.keys(object)) {
    const name = fieldOf(key);

    if (!name || name in values) return null;

    values[name] = (<Values>object)[key]!;
  }

  return values;
};

/**
 * Adds `set` and `utcOffset(value)`. `yugajs/addons/setters`.
 */
export const setters: Addon<undefined, "setters"> = defineAddon<undefined, "setters">(
  (_, { prototype, create }) => {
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

    const movedBy = (date: yuga.Yuga, days: number): yuga.Yuga =>
      create(date.$e + days * 864e5, "UTC", date.$l, date.$k);

    /**
     * Writes the date the values name in the wall clock of the instance, `false` when there's none.
     */
    const setDate = (instance: yuga.Yuga, wall: number[], v: Values, reject: boolean): boolean => {
      const calendar = hasCalendar(instance);
      const { year, month, day, quarter, dayOfYear, dayOfWeek, localeDayOfWeek } = v;
      let [y, M, D] = <[number, number, number]>wall;

      if (year !== undefined) {
        // NOTE: Another calendar's month keeps its code in another year (a leap month), as `add`
        // moves it.
        if (calendar && month === undefined && quarter === undefined && year !== y) {
          const moved = instance.add(year - y, "year");

          if (!moved.$v) return false;

          const code = (<{ monthCode?: string }>(<unknown>instance)).monthCode;

          if (reject && (<{ monthCode?: string }>(<unknown>moved)).monthCode !== code) return false;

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

      if (dayOfYear !== undefined) {
        const first = dateOn(instance, y, 0, 1);
        const length = Math.round((dateOn(instance, y + 1, 0, 1).$e - first.$e) / 864e5) || 366;
        const date = wallOf(movedBy(first, limit(dayOfYear, 1, length, reject) - 1));

        [y, M, D] = [date[0], date[1], date[2]];
      } else {
        // NOTE: A date past the ends of the range has no month or year to measure, it isn't
        // constrained. Every calendar has 12 months and its months 5 days.
        if (M !== wall[1] || y !== wall[0] || day !== undefined) {
          const months = calendar && M > 11 ? dateOn(instance, y + 1, 0, 0).month || Infinity : 12;

          M = limit(M + 1, 1, months, reject) - 1;

          const to = day ?? D;
          const days = !calendar
            ? daysInMonth(y, M)
            : to > 5
              ? dateOn(instance, y, M + 1, 0).day || Infinity
              : to;

          D = limit(to, 1, days, reject);
        }
      }

      const field = v["weekOfYear"] !== undefined ? "weekOfYear" : "localeWeek";
      let week = v[field];

      if (week !== undefined || dayOfWeek !== undefined || localeDayOfWeek !== undefined) {
        let date = dateOn(instance, y, M, D);

        if (week !== undefined) {
          const at = <number>(<Values>(<unknown>date))[field];
          const read = (to: number) =>
            <number>(<Values>(<unknown>movedBy(date, (to - at) * 7)))[field];

          // NOTE: No year has 60 weeks. Past the last one is a week of the next year, one less
          // until it's the year's.
          week = Math.min(week, 60);

          if (read(week) !== week) {
            if (reject) return false;

            while (week > 1 && read(week) !== week) week--;
          }

          date = movedBy(date, (week - at) * 7);
        }

        if (dayOfWeek !== undefined) {
          let days = limit(dayOfWeek, 1, 7, reject) - date.dayOfWeek;

          // NOTE: With a locale's week, the day of that week.
          if (field === "localeWeek" && v[field] !== undefined) {
            const at = (<Values>(<unknown>date))["localeDayOfWeek"]! - 1;

            days = ((((at + days) % 7) + 7) % 7) - at;
          }

          date = movedBy(date, days);
        }

        if (localeDayOfWeek !== undefined)
          date = movedBy(
            date,
            limit(localeDayOfWeek, 1, 7, reject) - (<Values>(<unknown>date))["localeDayOfWeek"]!
          );

        if (!date.$v) return false;

        [y, M, D] = <[number, number, number]>(<unknown>wallOf(date));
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
      let isDated = false;

      // NOTE: An empty object is the instance itself.
      if (!names.length) return instance;

      for (const name of names) {
        // NOTE: A bigint is its number.
        const value = toNumber(values[name]);

        // NOTE: A field of an addon the factory lacks is none of the instance's.
        if (!Number.isInteger(value) || !(name in instance)) return invalid(instance);

        values[name] = value;

        const time = clock[name];

        if (time) wall[time[0]] = limit(value, 0, time[1], reject);
        else if (name !== "microsecond" && name !== "nanosecond") {
          if (value < 1 && name !== "year") return invalid(instance);

          isDated = true;
        }
      }

      if (isDated && (isConflict(values) || !setDate(instance, wall, values, reject)))
        return invalid(instance);

      const us = limit(values["microsecond"] ?? instance.microsecond, 0, 999, reject);
      const ns = limit(values["nanosecond"] ?? instance.nanosecond, 0, 999, reject);
      const epoch = wallEpoch(instance, wall, instance.$z, instance);
      const fine = us * 1e3 + ns;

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
        if (typeof unit === "object" && !(<{ toLowerCase?: unknown } | null>unit)?.toLowerCase) {
          const values = valuesOf(unit);

          return values ? setAll(this, values, <yuga.SetOptions | undefined>value) : invalid(this);
        }

        const name = fieldOf(<string>(<unknown>unit));

        if (!name) return invalid(this);

        // NOTE: perf, a whole number of a time field inside one offset window moves the epoch by the
        // difference, the same as the wall clock (the instance's offset is kept).
        const short = clockUnits[name];

        if (short) {
          const number = toNumber(<number>value);
          const [, max] = clock[name]!;

          if (number >>> 0 === number && number <= max) {
            const epoch = this.$e + (number - (<Values>(<unknown>this))[name]!) * lengths[short]!;

            if (sameWindow(this, epoch, epoch, 0)) return derive(this, epoch);
          }
        }

        return setAll(this, { [name]: <number>value }, options);
      }
    );

    prototype.utcOffset = <yuga.Yuga<"setters">["utcOffset"]>(
      function (this: yuga.Yuga, value: number | string, keepLocalTime?: boolean) {
        // NOTE: The same as Day.js, the first `±HH`, `±HHmm` or `±HH:mm` of a string (anything else
        // keeps the instance), and a number is hours when it's 16 or less in absolute value.
        if (typeof value === "string") {
          const text = /[+-]\d\d(?::?\d\d)?/.exec(value)?.[0];

          if (!text) return this;

          value = offsetMinutes(text);
        }

        value = toNumber(value);

        // NOTE: A fixed offset is a time zone of its own ("-04:00"), so DST doesn't apply to it, and
        // "+00:00" is UTC. An offset of a day or more (or not a number) is no time zone, an invalid
        // instance (see `tz`).
        return this.tz(
          offsetString(Math.round(Math.abs(value) <= 16 ? value * 60 : value), ":"),
          keepLocalTime
        );
      }
    );
  }
);
