import type { yuga } from "yugajs";

type Instance = yuga.Yuga;

/**
 * The fiscal units `startOf`, `endOf`, `add`, `subtract`, `diff` and the comparisons read,
 * case-insensitive like the core's.
 */
type FiscalUnit = "fiscalYear" | "fiscalYears" | "fiscalQuarter" | "fiscalQuarters";

/**
 * A fiscal quarter in moment-fquarter's shape, see `Yuga#fquarter`.
 */
export interface FiscalQuarter {
  /**
   * The fiscal quarter, 1 to 4.
   */
  quarter: number;
  /**
   * The calendar year the fiscal year starts in (not by `yearNamedBy`).
   */
  year: number;
  /**
   * The calendar year the fiscal year ends in, `null` when it is the calendar year.
   */
  nextYear: number | null;
  /**
   * The first day of the quarter, `"2024-04-01"`.
   */
  start: string;
  /**
   * The last day of the quarter, `"2024-06-30"`.
   */
  end: string;
  /**
   * `"Q3 2024/25"`, or `"Q3 2024"` for a calendar year.
   */
  toString(): string;
}

/**
 * The config of the extension.
 */
export interface FiscalConfig {
  /**
   * The first month of the fiscal year, an integer from 0 to 11 (0-indexed, the same as `month()`):
   * 0 is January (the default) and 3 is April. A locale's `fiscalStartMonth` comes first. Another
   * value makes every fiscal value `NaN` (an invalid instance for the setters and units).
   */
  startMonth?: number;
  /**
   * The calendar year that names the fiscal year: the one it ends in (the default, the US federal
   * "FY2025" starts in October 2024) or the one it starts in. It makes no difference when the
   * fiscal year starts in January. Any other value is `"end"`.
   */
  yearNamedBy?: "start" | "end";
}

declare module "yugajs" {
  export namespace yuga {
    export interface Locale {
      /**
       * The first month of the fiscal year in the locale, an integer from 0 (January) to 11. It
       * comes before the `startMonth` the `fiscal` extension was given.
       */
      fiscalStartMonth?: number;
    }

    export interface Yuga {
      /**
       * The fiscal year, named after the calendar year it ends in or starts in (`yearNamedBy`). The
       * setter moves by the difference in years, the same as `year(n)`.
       */
      fiscalYear(): number;
      fiscalYear(value: number): yuga.Yuga;

      /**
       * The fiscal quarter, 1 to 4, the first one starts in the first month of the fiscal year. The
       * setter keeps the month within the quarter, the same as `quarter(n)`.
       */
      fiscalQuarter(): number;
      fiscalQuarter(value: number): yuga.Yuga;

      /**
       * The fiscal quarter in the shape of moment-fquarter's `fquarter`, for code moving from it.
       *
       * NOTE: `startMonth` is 0-indexed like every month of yugajs (`month()`, the config's
       * `startMonth`): 0 is January, 3 is April (moment-fquarter's are 1 and 4). A negative one
       * counts from December (-1 is December, -3 is October) and names the year by the one it ends
       * in, the same as moment-fquarter. It is the extension's (or the locale's) start month when
       * omitted, not moment-fquarter's April. Another value (12, 1.5) makes every field `NaN` and
       * `start` and `end` "Invalid Date". `year` is the calendar year the fiscal year starts in,
       * whatever `yearNamedBy` is. `start` and `end` are `format("YYYY-MM-DD")`'s, which writes the
       * years below 1000 and above 9999 its own way (`"+010000-01-01"`, moment-fquarter's is
       * `"10000-01-01"`).
       *
       * @example
       *   yuga("2024-05-15").fquarter(3).toString(); // "Q1 2024/25"
       */
      fquarter(startMonth?: number): FiscalQuarter;

      /**
       * NOTE: Each takes the core's units too, an overload of the fiscal ones alone wouldn't leave
       * the class assignable to the interface.
       *
       * `"fiscalYear"` and `"fiscalQuarter"` (and their plurals) are the start of the fiscal year
       * or quarter, and its last millisecond. In `add`, `subtract` and `diff` they are the
       * calendar's years and quarters, which a fiscal one is as long as. `isSame`, `isBefore`,
       * `isAfter`, `isSameOrBefore` and `isSameOrAfter` take them the same as the core's units.
       */
      startOf(unit: yuga.Unit | "isoWeek" | FiscalUnit): yuga.Yuga;
      endOf(unit: yuga.Unit | "isoWeek" | FiscalUnit): yuga.Yuga;
      add(value: number, unit?: yuga.Unit | FiscalUnit): yuga.Yuga;
      subtract(value: number, unit?: yuga.Unit | FiscalUnit): yuga.Yuga;
      diff(
        that?: yuga.Parsable,
        unit?: yuga.Unit | FiscalUnit,
        options?: boolean | yuga.DiffOptions
      ): number;
      isBefore(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek" | FiscalUnit): boolean;
      isSameOrBefore(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek" | FiscalUnit): boolean;
      isSame(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek" | FiscalUnit): boolean;
      isSameOrAfter(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek" | FiscalUnit): boolean;
      isAfter(that: yuga.Parsable, unit?: yuga.Unit | "isoWeek" | FiscalUnit): boolean;
    }
  }
}

/**
 * The year or quarter of a fiscal unit (`fiscalYear` is a `year`, `fiscalQuarter` a `quarter`),
 * undefined for any other unit.
 *
 * NOTE: perf, the pattern only runs for a unit that starts with an `f`.
 */
const kindOf = (unit?: string): string | undefined =>
  "fF".includes(<string>unit?.[0])
    ? // NOTE: `?.`, not `!.` (a match has the group): Stryker can't mutate a call after a `!.` in
      // an optional chain.
      /^fiscal(year|quarter)s?$/i.exec(unit!)?.[1]?.toLowerCase()
    : undefined;

/**
 * The fiscal quarter of an instance in a fiscal year starting in a month (`NaN` when invalid).
 */
const quarterOf = ({ M }: Instance, month: number): number =>
  Math.floor(((M - month + 12) % 12) / 3) + 1;

/**
 * Fiscal years and quarters: `fiscalYear` and `fiscalQuarter`, moment-fquarter's `fquarter`, the
 * `FY` and `FQ` format tokens, and the units `fiscalYear` and `fiscalQuarter`.
 * `yugajs/extension/fiscal`.
 *
 * NOTE: A `startMonth` that isn't an integer from 0 to 11 (a locale's `fiscalStartMonth` too) makes
 * the fiscal values `NaN`.
 */
export const fiscal: yuga.Extension<FiscalConfig | undefined> = (
  config,
  { prototype },
  factory
) => {
  /**
   * A first month of a fiscal year: an integer from 0 to 11 (`fquarter`'s from -12 to 11), `NaN`
   * otherwise.
   */
  const checked = (value: unknown, min = 0): number => {
    const month = factory.$.number(value);

    return month >= min && month < 12 && !(month % 1) ? month : NaN;
  };
  const byEnd = config?.yearNamedBy !== "start";
  const startMonth = checked(config?.startMonth ?? 0);
  const proto = <Record<string, (...args: unknown[]) => unknown>>(<unknown>prototype);

  // NOTE: The locale's first, then the extension's.
  const monthIn = ({ fiscalStartMonth }: yuga.Locale): number =>
    checked(fiscalStartMonth ?? startMonth);
  // NOTE: Core's `localeOf` falls back to `en`, a locale can be deleted.
  const monthOf = (instance: Instance): number => monthIn(factory.$.localeOf(instance));

  // NOTE: An invalid instance (or start month) reads `NaN` throughout (`month - month` too).
  const yearOf = ({ y, M }: Instance, month: number): number =>
    y - +(M < month) + +(month > 0 && byEnd) + month - month;

  /**
   * The start, or the end (the start of the next unit minus 1 ms), of the fiscal year (12 months)
   * or the fiscal quarter (3) of an instance, for a fiscal year starting in a month.
   *
   * NOTE: The start of the month comes first, then months move: moving by months keeps the date and
   * time, which can be a day the time zone skipped (Manila's December 31st 1844) that lands in the
   * next month, or a skipped midnight (Casablanca on August 1st 1976). The start of the month is
   * looked up again after.
   */
  const bounds = (instance: Instance, size: number, month: number, end?: boolean): Instance => {
    const first = instance.startOf("month");

    return end
      ? bounds(first.add(size, "month"), size, month).add(-1)
      : first.add(-(((instance.M - month + 12) % 12) % size), "month").startOf("month");
  };

  // NOTE: Core doesn't know the units, so its methods are wrapped, no hook in core: both are public
  // methods, and the other units pay a check of their first letter. `startOf` and `endOf` find the
  // bounds. `add`, `subtract` and `diff` only map the units to the same months of a year or a
  // quarter. A comparison is the core's in milliseconds, of the start or the end of the unit (the
  // ones `isSameOrBefore` and `isSameOrAfter` read in core), `isSame` is both. The unit is the
  // first argument of `startOf` and `endOf`, the second of the others.
  for (const [name, at, side] of <const>[
    ["startOf", 0],
    ["endOf", 0],
    ["add", 1],
    ["subtract", 1],
    ["diff", 1],
    ["isBefore", 1, "endOf"],
    ["isSameOrBefore", 1, "startOf"],
    ["isAfter", 1, "startOf"],
    ["isSameOrAfter", 1, "endOf"],
    ["isSame", 1, ""],
  ]) {
    const original = proto[name]!;

    proto[name] = function (this: Instance, ...args: unknown[]) {
      const kind = kindOf(<string>args[at]);

      if (kind) {
        if (!at) return bounds(this, kind < "r" ? 3 : 12, monthOf(this), name === "endOf");
        if (side) return original.call(this[side](<FiscalUnit>args[1]), args[0]);
        if (side === "") {
          const [that, unit] = <[yuga.Parsable, FiscalUnit]>args;

          return this.isSameOrBefore(that, unit) && this.isSameOrAfter(that, unit);
        }

        args[at] = kind;
      }

      return original.apply(this, args);
    };
  }

  for (const [name, token, read, unit] of <const>[
    ["fiscalYear", "FY", yearOf, "year"],
    ["fiscalQuarter", "FQ", quarterOf, "quarter"],
  ]) {
    proto[name] = <never>function (this: Instance, value?: number) {
      const current = read(this, monthOf(this));
      const core = <Record<string, (value?: number) => number>>(<unknown>this);

      // NOTE: Through core's setter, which keeps the offset of a repeated DST hour (`add` doesn't).
      return value === undefined
        ? current
        : core[unit]!(core[unit]!() + factory.$.number(value) - current);
    };
    factory.$.formatToken(token, (instance, locale) => read(instance, monthIn(locale)));
  }

  prototype.fquarter = function (this: Instance, month?: number): FiscalQuarter {
    // NOTE: A negative month counts from the end (-1 is December) and names the year by the one it
    // ends in, moment-fquarter's.
    const at = month == null ? undefined : checked(month, -12);
    const back = +(at! < 0);
    const first = at === undefined ? monthOf(this) : back ? 12 + at : at;
    const year = this.y - +(this.M < first) + back + first - first;
    const nextYear = first || back ? year + 1 : null;
    const quarter = quarterOf(this, first);
    const day = (end?: boolean) => bounds(this, 3, first, end).format("YYYY-MM-DD");

    return {
      quarter,
      year,
      nextYear,
      start: day(),
      end: day(true),
      toString: () =>
        `Q${quarter} ${year}` + (nextYear ? `/${String(nextYear % 100).padStart(2, "0")}` : ""),
    };
  };
};
