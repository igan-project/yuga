import { defineAddon, type yuga, type Addon } from "yugajs";
import { bounds } from "yugajs/addons/bounds";
import { locales } from "yugajs/addons/locales";
import { intlName, intlTag, weekOf } from "../locales/intl-name.js";
import { weekdayOf } from "../../shared/weekday.js";

// NOTE: The ids of a factory with the addon: its own, and `bounds` that it installs.
type Id = "businessDays" | "bounds" | "locales";

type Instance = yuga.Yuga<Id>;

/**
 * The config of business days, for `yuga.with([businessDays, config])` and for a locale
 * (`locale.businessDays`, which comes first).
 *
 * NOTE: The shape leaves room for opening hours per weekday (dayjs-business-time's, Moment.js's
 * `moment-business-time`), another key beside these.
 *
 * The type parameter is the type of the items of `workingDays`, `number` (any number) by default.
 * `BusinessDaysConfig<yuga.DayOfWeek>` takes `yuga.DayOfWeek`s only (1 to 7), a literal out of
 * range or a wide `number[]` is a type error there. A value out of range is ignored at runtime
 * either way.
 *
 * NOTE: `yuga.with` and `locale.businessDays` take the default, any number, because their types are
 * not generic.
 */
export interface BusinessDaysConfig<W extends number = number, Ids extends string = never> {
  /**
   * The days of the week that are working days (1 is Monday, 7 is Sunday, as `dayOfWeek`). The
   * locale's non-weekend days by default (`Intl.Locale#getWeekInfo()`: Monday to Friday in `en`,
   * Sunday to Thursday in `he-IL`).
   *
   * NOTE: A value that isn't a day of the week (`0`, `8`, `1.5`, `Infinity`, `"x"`) is ignored.
   * Without any working day nothing is a business day: `businessAdd` is invalid (but for 0) and the
   * counts are 0.
   */
  workingDays?:
    | readonly (number extends yuga.Unbranded<W>
        ? number
        : W extends yuga.DayOfWeek
          ? W
          : yuga.DayOfWeek)[]
    | undefined;

  /**
   * The days that are never working days, compared by calendar day in the time zone of the instance
   * asked about.
   *
   * - A list of parsables, sorted once. Each is read the same as `yuga(holiday)`: a date
   *   (`"2024-12-25"`) is that calendar day, a `Date` or a number is its calendar day in the
   *   system's time zone, and a Yuga instance keeps its own time zone. The list is read once per
   *   locale, so the system's time zone is the one of the first use.
   * - A function of an instance, for rules ("the fourth Thursday of November") or a library such as
   *   `date-holidays`. The instance is in the time zone of the one asked about, at its wall clock.
   *   It is called for every day counted, so a span of more than 100,000 days (about 270 years) is
   *   `NaN` (an invalid instance for `businessAdd`).
   */
  holidays?:
    | readonly (yuga.Parsable<Ids> | PlainHoliday)[]
    | ((instance: yuga.Yuga<Ids>) => boolean)
    | undefined;
}

// NOTE: A plain date (`yugajs/addons/plain`) by what only it has, without an import of its types.
interface PlainHoliday {
  readonly $plain?: "date";
  readonly toPlainDateTime: () => { toString(): string };
}

declare module "yugajs" {
  export namespace yuga {
    /**
     * What the businessDays addon adds to the types of a factory that has it.
     */
    export interface AddonKinds<Ids extends string> {
      businessDays: {
        Requires: Id;
        Locale: {
          /**
           * The working days and holidays of the locale, over the config of the addon (the same as
           * `moment-business-days`'s `updateLocale` config).
           *
           * NOTE: Read on the first use of the locale and kept, a locale's config isn't watched.
           */
          businessDays?: BusinessDaysConfig<number, Ids>;
        };
        Yuga: {
          /**
           * Checks if the instance's calendar day is a working day: its weekday is one of the
           * locale's working days and it isn't a holiday. `false` when invalid.
           */
          isBusinessDay(): boolean;

          /**
           * Checks if the instance's calendar day is a holiday (the config's `holidays`, on a
           * working weekday or not). `false` when invalid.
           */
          isHoliday(): boolean;

          /**
           * Moves by working days, keeping the wall clock: the result is the `n`th working day
           * after (before, when negative) the instance's day, from a non-working day too (the first
           * step goes to the next working day, the same as `moment-business-days`). `0` is the
           * instance, any other count ends on a working day. Fractions are truncated
           * (`moment-business-days` rounds them).
           *
           * Where the clocks skip the wall clock at the end of that day, going forward an hour at
           * midnight, it is moved back by as much instead (Temporal's `"earlier"`), by days and by
           * weeks: 23:30 is 22:30 there.
           *
           * Whole weeks are counted first, then the days left and the holidays (a binary search of
           * the sorted ones), not a day at a time: `businessAdd(250)` takes a few steps. Holidays
           * given as a function are called for every working weekday in the range, there's no other
           * way to count them.
           *
           * Another unit than `"day"` moves by that unit, counting only those that land on a
           * working day (`moment-business-days`'s). Invalid stays invalid. Dates, months, quarters
           * and years are stepped on the calendar date, and the wall clock is put on the last one,
           * moved back as by days where it is skipped at the end of that day.
           *
           * NOTE: Days are counted by weekday arithmetic, a calendar day that a time zone skipped
           * (Apia's 2011-12-30) counts as a day or a week, and a result that would be that day is
           * the next working day (or week) on, the way it moves. Other units step from where `add`
           * lands (Apia's 2011-11-30, 1 month, is 2012-01-31). From a non-working day, a unit that
           * keeps the weekday (`"week"`) never lands on a working day: it goes on to the end of the
           * range, and the result is invalid.
           *
           * @example
           *   yuga("2024-05-17").or(null)?.businessAdd(1); // Friday to Monday, 2024-05-20
           */
          businessAdd<N extends number>(n: yuga.Literal<N>, unit?: yuga.Unit): yuga.Yuga<Ids>;
          businessAdd(n: number, unit?: yuga.Unit): yuga.Yuga.Unchecked<Ids>;
          businessAdd<U extends string>(
            n: number,
            unit: string extends U ? U : never
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * `businessAdd` of `-n`.
           */
          businessSubtract<N extends number>(n: yuga.Literal<N>, unit?: yuga.Unit): yuga.Yuga<Ids>;
          businessSubtract(n: number, unit?: yuga.Unit): yuga.Yuga.Unchecked<Ids>;
          businessSubtract<U extends string>(
            n: number,
            unit: string extends U ? U : never
          ): yuga.Yuga.Unchecked<Ids>;

          /**
           * The next working day, `businessAdd(1)`.
           */
          nextBusinessDay(): yuga.Yuga<Ids>;

          /**
           * The previous working day, `businessAdd(-1)`.
           */
          previousBusinessDay(): yuga.Yuga<Ids>;

          /**
           * The working days between the instance and another one, not counting the end, signed
           * like `diff` (positive when the instance is later). They are counted by calendar day in
           * the instance's time zone: Friday to Monday is 1, whatever the times of day.
           *
           * Counted from whole weeks and the holidays in the range, see `businessAdd`.
           *
           * NOTE: It differs from `moment-business-days`, which compares the times of day too
           * (Friday 12:00 to Monday 18:00 is 2 there).
           *
           * @param float - With the times of day: the time of day counts only on a working day
           *   (Friday 12:00 to Monday 06:00 is 0.75).
           * @returns `NaN` when either is invalid.
           */
          businessDiff(that?: yuga.Parsable<Ids>, float?: boolean): number;

          /**
           * The number of working days of the instance's month up to its day, itself included
           * (`moment-business-days`'s `businessDaysIntoMonth`): a non-working day counts the days
           * up to the one before. `NaN` when invalid.
           */
          readonly businessDaysIntoMonth: number;

          /**
           * The working days of the instance's month, each at the start of its day. Empty when
           * invalid.
           */
          monthBusinessDays(): yuga.Yuga<Ids>[];

          /**
           * The working days of the instance's month by the locale's weeks (its `weekStart`), the
           * days of each week together. A week without working days isn't in it.
           *
           * NOTE: `moment-business-days` always splits at Friday, and counts holidays as days.
           */
          monthBusinessWeeks(): yuga.Yuga<Ids>[][];
        };
      };
    }
  }
}

/**
 * The working weekdays of a locale (a bit mask, bit 0 is Sunday) and how many, and its holidays:
 * sorted days since the epoch, or a function.
 */
interface Resolved {
  mask: number;
  weekdays: number;
  days: number[];
  fn?: (instance: Instance) => boolean;
}

/**
 * How many of the sorted days are before one.
 */
const below = (days: number[], day: number): number => {
  let low = 0;
  let high = days.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (days[middle]! < day) low = middle + 1;
    else high = middle;
  }

  return low;
};

/**
 * The time of day of an instance's wall clock, in milliseconds.
 */
const clock = (i: Instance): number =>
  ((i.hour * 60 + i.minute) * 60 + i.second) * 1e3 + i.millisecond;

/**
 * Adds `isBusinessDay`, `isHoliday`, `businessAdd`, `businessSubtract`, `nextBusinessDay`,
 * `previousBusinessDay`, `businessDiff`, `businessDaysIntoMonth`, `monthBusinessDays` and
 * `monthBusinessWeeks`, the ones of Moment.js's `moment-business-days` with the weekend of the
 * locale. `yugajs/addons/business-days`.
 */
export const businessDays: Addon<BusinessDaysConfig | undefined, Id> = defineAddon<
  BusinessDaysConfig | undefined,
  Id
>({
  id: "businessDays",
  requires: [bounds, locales],
  install({ config, Class, yuga: factory }) {
    const prototype = <yuga.Mutable<Id>>Class.prototype;
    const { $ } = factory;
    const resolved = new WeakMap<yuga.Locale, Resolved>();

    /**
     * The calendar day of an instance, in days since the epoch: its ISO date, the same in every
     * calendar (`yugajs/addons/chronology`).
     */
    const dayOf = (instance: Instance): number => {
      const wall = $.isoWallOf(instance).fill(0, 3);
      // NOTE: 400 years toward the epoch (146,097 days), the midnight of a day at the ends of the
      // range can be out of it.
      const shift = wall[0]! > 0 ? -400 : 400;

      wall[0]! += shift;

      return $.fromWall(wall, "UTC") / 864e5 - (shift / 400) * 146097;
    };

    /**
     * A move from an instance to a day that lands past it, the clocks skipped the wall clock at the
     * end of that day. It goes back by what it is over, Temporal's `"earlier"`. A day that the zone
     * skipped isn't there to go back to, the move stays.
     */
    const onDay = (moved: Instance, day: number, from: Instance): Instance => {
      const at = moved.isValid() ? dayOf(moved) : day;

      if (at === day) return moved;

      const back = moved.add(<0>((day - at) * 864e5 + clock(from) - clock(moved)), "ms");

      return dayOf(back) === day ? back : moved;
    };

    /**
     * The working days and holidays of an instance's locale.
     *
     * NOTE: perf, the weekend (`Intl.Locale` is slow to build) and the sorted holidays are kept per
     * locale.
     */
    const resolve = (instance: Instance): Resolved => {
      const locale = <yuga.Locale<"businessDays">>$.localeOf(instance);
      let result = resolved.get(locale);

      if (!result) {
        const own = locale.businessDays;
        let workingDays = own?.workingDays ?? config?.workingDays;
        const holidays = own?.holidays ?? config?.holidays;

        if (!workingDays) {
          const { weekend } = weekOf(new Intl.Locale(intlName(intlTag(locale))));

          workingDays = [1, 2, 3, 4, 5, 6, 7].filter((day) => !weekend.includes(day));
        }

        // NOTE: Anything but a day of the week (an integer from 1 to 7) is ignored, the mask can be empty.
        const mask = workingDays.reduce(
          (bits: number, day) =>
            bits |
            (Number.isInteger((day = $.number(day))) && day > 0 && day < 8 ? 1 << (day % 7) : 0),
          0
        );
        const fn = typeof holidays === "function" ? holidays : undefined;

        resolved.set(
          locale,
          (result = {
            mask,
            weekdays: mask.toString(2).replaceAll("0", "").length,
            fn,
            days: fn
              ? []
              : [
                  ...new Set(
                    (<readonly yuga.Parsable<Id>[] | undefined>holidays ?? []).map((holiday) =>
                      dayOf(
                        <Instance>factory(
                          // NOTE: A plain date is its instance in UTC.
                          (<{ $u?: Instance } | null | undefined>(<object>holiday))?.$u ?? holiday
                        )
                      )
                    )
                  ),
                ]
                  .filter(isFinite)
                  .toSorted((a, b) => a - b),
          })
        );
      }

      return result;
    };

    const working = ({ mask }: Resolved, day: number): number => (mask >> weekdayOf(day)) & 1;

    /**
     * Whether a day is a holiday, `instance` is the one of day number `now`.
     */
    const held = (result: Resolved, instance: Instance, now: number, day: number): boolean => {
      if (!result.fn) return result.days[below(result.days, day)] === day;

      if (day === now) return result.fn(instance);

      const there = onDay(instance.add(<0>(day - now), "day"), day, instance);

      // NOTE: A day that the zone skipped has no instance to ask about.
      return !(there.isValid() && dayOf(there) !== day) && result.fn(there);
    };

    /**
     * The working days from one day up to another, not including it.
     */
    const count = (
      result: Resolved,
      instance: Instance,
      now: number,
      from: number,
      to: number
    ): number => {
      const weeks = Math.floor((to - from) / 7);
      let total = weeks * result.weekdays;

      // NOTE: The function is called for every day, a longer span is `NaN`.
      if (result.fn && to - from > 1e5) return NaN;

      for (let day = from + weeks * 7; day < to; day++) total += working(result, day);

      if (result.fn) {
        for (let day = from; day < to; day++)
          if (working(result, day) && held(result, instance, now, day)) total--;
      } else {
        for (let at = below(result.days, from), end = below(result.days, to); at < end; at++)
          total -= working(result, result.days[at]!);
      }

      return total;
    };

    const isBusinessDay = (result: Resolved, instance: Instance, now: number, day = now): boolean =>
      !!working(result, day) && !held(result, instance, now, day);

    /**
     * Whether an instance is on a working day, `false` when invalid.
     */
    const isWorking = (instance: Instance): boolean =>
      instance.isValid() && isBusinessDay(resolve(instance), instance, dayOf(instance));

    prototype.isBusinessDay = function (this: Instance): boolean {
      return isWorking(this);
    };

    prototype.isHoliday = function (this: Instance): boolean {
      return this.isValid() && held(resolve(this), this, dayOf(this), dayOf(this));
    };

    // NOTE: The class types one signature, the addon several.
    prototype.businessAdd = <Instance["businessAdd"]>(
      // oxlint-disable-next-line typescript/no-restricted-types -- a cast of a whole method
      (<unknown>function (this: Instance, amount: number, uglyUnit?: yuga.Unit) {
        const n = Math.trunc($.number(amount));

        // NOTE: Invalid, and a count that isn't a number, are `add`'s.
        if (!this.isValid() || !isFinite(n)) return this.add(n, "day");

        const sign = n < 0 ? -1 : 1;
        const wanted = Math.abs(n);
        const result = resolve(this);
        const now = dayOf(this);
        /**
         * Whether the zone skipped a day, its start is on another one. A clock change over midnight
         * moves a late time to the next day, the day is there.
         */
        const skipped = (day: number): boolean =>
          dayOf((<Instance>this.startOf("day")).add(12, "hour").add(<0>(day - now), "day")) !== day;
        // NOTE: An unknown unit is invalid (`add`'s), a missing one is a day.
        const unit = uglyUnit == null ? "d" : $.unit(uglyUnit);

        // NOTE: Without working days no other day is one.
        if (!result.mask && wanted) return this.add(NaN, "day");

        // NOTE: Dates, months, quarters and years are counted on the calendar date, from noon, which no
        // clock change skips. The instance's wall clock is put on the date at the end: from a time
        // that a gap moves to the next day, a month would else start on that day, and on Saturday,
        // count the month after.
        const dates = unit === "M" || unit === "q" || unit === "y";

        if (unit !== "d") {
          // NOTE: A week keeps the weekday, from a non-working one it never lands on a working day.
          // NOTE: `n` steps go at least `n` units away, past the range of dates they're invalid at once.
          let moved =
            (unit === "w" && !working(result, now)) || !this.add(n, uglyUnit).isValid()
              ? this.add(NaN, "day")
              : this;
          let at = now;

          if (dates && moved.isValid()) {
            const noon = this.startOf("day").add(12, "hour");

            // NOTE: Noon of the last day of the range of dates is past it.
            if (noon.isValid()) moved = noon;
          }

          // NOTE: The steps are capped (from a Saturday, `1, "ms"` is 1.7e8 of them), `add(NaN)` is
          // invalid.
          for (let left = wanted, budget = 1e5, weeks = 0; left && moved.isValid();) {
            const step = budget-- > 0 ? sign : NaN;
            let next: Instance;

            // NOTE: Weeks are counted from the instance, so its wall clock is kept after a week where
            // the clocks skipped it.
            if (unit === "w") {
              next = this.add(<0>(weeks += step), uglyUnit);

              // NOTE: A week that ends on a day the zone skipped is a step, as the day is, unless it's
              // a holiday. The week after it keeps the weekday, and is the result when the step was
              // last.
              if (next.isValid() && next.dayOfWeek !== this.dayOfWeek) {
                let end = now + 7 * weeks;

                if (skipped(end)) {
                  if (left > 1 && !held(result, this, now, end)) left--;

                  next = this.add(<0>(weeks += step), uglyUnit);
                  end += 7 * step;
                }

                next = onDay(next, end, this);
              }
            } else {
              next = moved.add(<0>step, uglyUnit);

              // NOTE: The last day of the range of dates has no noon, its start is stepped to.
              if (dates && !next.isValid()) next = moved.startOf("day").add(<0>step, uglyUnit);
            }

            moved = next;

            // NOTE: A holidays function isn't asked about a date past the range of dates.
            if (dates && result.fn && !this.add(dayOf(moved) - now, "day").isValid())
              moved = this.add(<0>NaN, "day");

            if (dates && moved.isValid()) {
              at = dayOf(moved);

              // NOTE: The holidays' function is asked about the instance's wall clock, not noon.
              if (isBusinessDay(result, this, now, at)) left--;
            } else if (isWorking(moved)) left--;
          }

          if (!dates || !moved.isValid()) return moved;

          return at === now ? this : onDay(this.add(<0>(at - now), "day"), at, this);
        }

        let day = now;
        let have = 0;
        // NOTE: The days from the instance's up to the end of the range of dates.
        let limit = 1e8;

        // NOTE: Whole weeks, then the days left to the next working weekdays, then what the holidays in
        // the days just passed took: the result's days are `wanted` working days from the instance's
        // when no more are needed. A holiday it lands on is counted as missing, so it ends on a working
        // day. Each day is counted once, the holidays' function is called once for each (and again when the
        // result would be a skipped day, which counts anew).
        for (let need = wanted; need; need = wanted - have) {
          const before = day;
          const weeks = Math.floor((need - 1) / result.weekdays);

          day += sign * 7 * weeks;

          // NOTE: Past the range of dates, and past the holidays that the first pass found (a function
          // that holds every day after one would go on to the end of the range), it is invalid.
          if (Math.abs(day - now) > limit) return this.add(NaN, "day");

          for (let steps = need - weeks * result.weekdays; steps; steps--)
            do day += sign;
            while (!working(result, day) && day === day);

          limit = Math.min(limit, Math.abs(day - now) + 1e5);
          have +=
            sign > 0
              ? count(result, this, now, before + 1, day + 1)
              : count(result, this, now, day, before);

          // NOTE: A span the holidays' function can't be called for (see `count`) is invalid.
          if (have !== have) return this.add(NaN, "day");
        }

        const moved = this.add(day - now, "day");

        // NOTE: A day that the zone skipped isn't there to end on, it is one more working day on.
        if (!moved.isValid() || dayOf(moved) === day) return moved;

        return skipped(day) ? this.businessAdd(<0>(n + sign)) : onDay(moved, day, this);
      })
    );

    prototype.businessSubtract = function (
      this: Instance,
      n: number,
      unit?: yuga.Unit
    ): yuga.Yuga<Id> {
      return this.businessAdd(<0>-$.number(n), unit);
    };

    prototype.nextBusinessDay = function (this: Instance) {
      return this.businessAdd(1);
    };

    prototype.previousBusinessDay = function (this: Instance) {
      return this.businessAdd(-1);
    };

    prototype.businessDiff = function (this: Instance, that, float) {
      const other = factory(that);

      if (!this.isValid() || !other.isValid()) return NaN;

      const there = Class.create(other.$e, this.$z, this.$l, this.$k, other.$n);
      const result = resolve(this);
      const now = dayOf(this);
      const at = dayOf(there);
      // NOTE: The wall clocks are what is compared, in days.
      const time = (i: Instance) => (clock(i) + i.$n / 1e6) / 864e5;
      // NOTE: The days apart from the times, one number would lose the nanoseconds.
      const sign = now > at || (now === at && time(this) >= time(there)) ? 1 : -1;
      const [from, to, start, end] = sign > 0 ? [there, this, at, now] : [this, there, now, at];
      const total = count(result, from, start, start, end);

      // NOTE: `+ 0` is never `-0`.
      return (
        sign *
          (float
            ? total +
              (isBusinessDay(result, to, end) ? time(to) : 0) -
              (isBusinessDay(result, from, start) ? time(from) : 0)
            : total) +
        0
      );
    };

    Object.defineProperty(prototype, "businessDaysIntoMonth", {
      configurable: true,
      get(this: Instance): number {
        if (!this.isValid()) return NaN;

        const now = dayOf(this);

        return count(resolve(this), this, now, now - this.day + 1, now + 1);
      },
    });

    /**
     * The working days of an instance's month, and their day numbers.
     *
     * NOTE: Each day's number is its own, in a time zone that skipped a day (Apia's 2011-12-30) the
     * days after it aren't `first + at`.
     */
    const monthDays = (instance: Instance): [Instance, number][] => {
      if (!instance.isValid()) return [];

      const result = resolve(instance);
      const start = instance.startOf("month");
      const days: [Instance, number][] = [];

      for (let at = 0, day = start; day.month === start.month; day = start.add(<0>++at, "day")) {
        const number = dayOf(day);

        // NOTE: A day that the zone skipped lands on the next one, which is listed once.
        if (days.at(-1)?.[1] !== number && isBusinessDay(result, day, number))
          days.push([day, number]);
      }

      return days;
    };

    prototype.monthBusinessDays = function (this: Instance): Instance[] {
      return monthDays(this).map(([day]) => day);
    };

    prototype.monthBusinessWeeks = function (this: Instance): Instance[][] {
      const first = $.weekStart($.localeOf(this));
      const weeks: Instance[][] = [];
      let last = NaN;

      for (const [day, number] of monthDays(this)) {
        // NOTE: The week of a day, counted from the first day of a week (1970-01-01 was a Thursday).
        const week = Math.floor((number + 4 - first) / 7);

        if (week !== last) weeks.push([]);

        weeks[weeks.length - 1]!.push(day);
        last = week;
      }

      return weeks;
    };
  },
});
